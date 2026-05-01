import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import { createLogger } from '@arthlogic/logger';
import { pool } from '../db/pool.js';
import { redis } from '../db/redis.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../lib/token.js';
import {
  generateNumericOtp,
  generateTotpSecret,
  getTotpUri,
  verifyTotp,
  generateBackupCodes,
} from '../lib/otp.js';
import { checkRateLimit } from '../lib/rate-limit.js';
import { config } from '../config.js';

const log = createLogger('auth-service');

// ─── Zod schemas ──────────────────────────────────────────────────────────────

const SignupBody = z.object({
  email: z.string().email(),
  phone: z.string().regex(/^\+91[6-9]\d{9}$/, 'Must be E.164 Indian mobile'),
  password: z.string().min(8).max(128),
  consentVersion: z.string().default('1.0'),
});

const VerifyEmailBody = z.object({
  email: z.string().email(),
  code: z.string().length(6),
});

const VerifyPhoneBody = z.object({
  phone: z.string(),
  code: z.string().length(6),
});

const LoginBody = z.object({
  email: z.string().email(),
  password: z.string(),
  mfaCode: z.string().optional(),
});

const RefreshBody = z.object({
  refreshToken: z.string().optional(),
});

const ForgotPasswordBody = z.object({
  email: z.string().email(),
});

const ResetPasswordBody = z.object({
  token: z.string().uuid(),
  password: z.string().min(8).max(128),
});

const MfaVerifyBody = z.object({
  totpCode: z.string().length(6),
});

const MfaDisableBody = z.object({
  password: z.string(),
  totpCode: z.string().optional(),
  backupCode: z.string().optional(),
});

// ─── Helper types ─────────────────────────────────────────────────────────────

interface UserRow {
  id: string;
  email: string;
  phone: string;
  password_hash: string;
  status: string;
  role: string;
  mfa_enabled: boolean;
  mfa_secret: string | null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function refreshCookieOptions(ttl: number) {
  return {
    httpOnly: true,
    secure: config.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path: '/auth/refresh',
    maxAge: ttl,
  };
}

async function issueTokenPair(user: UserRow, sessionId: string) {
  const accessToken = signAccessToken(
    { sub: user.id, email: user.email, role: user.role, sessionId },
    config.JWT_PRIVATE_KEY,
    config.JWT_ACCESS_TTL_SECONDS,
  );
  const refreshToken = signRefreshToken(
    { sub: user.id, sessionId },
    config.JWT_PRIVATE_KEY,
    config.JWT_REFRESH_TTL_SECONDS,
  );
  return { accessToken, refreshToken };
}

async function createSession(
  userId: string,
  userAgent: string | undefined,
  ip: string | undefined,
): Promise<string> {
  const sessionId = randomUUID();
  const expiresAt = new Date(Date.now() + config.JWT_REFRESH_TTL_SECONDS * 1000);
  await pool.query(
    `INSERT INTO user_sessions (id, user_id, user_agent, ip_address, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [sessionId, userId, userAgent ?? null, ip ?? null, expiresAt],
  );
  return sessionId;
}

async function sendEmailOtp(email: string, userId: string): Promise<void> {
  const code = generateNumericOtp();
  const hash = await hashPassword(code);
  const expiresAt = new Date(Date.now() + config.EMAIL_OTP_TTL_SECONDS * 1000);
  await pool.query(
    `INSERT INTO email_verifications (user_id, email, code_hash, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [userId, email, hash, expiresAt],
  );
  // In production: publish to notification-service via Kafka.
  // Dev: log the code (PII-safe context: only log in debug)
  log.debug({ userId }, `[DEV] Email OTP: ${code}`);
}

async function sendPhoneOtp(phone: string, userId: string): Promise<void> {
  const code = generateNumericOtp();
  const hash = await hashPassword(code);
  const expiresAt = new Date(Date.now() + config.PHONE_OTP_TTL_SECONDS * 1000);
  await pool.query(
    `INSERT INTO phone_verifications (user_id, phone, code_hash, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [userId, phone, hash, expiresAt],
  );
  log.debug({ userId }, `[DEV] Phone OTP: ${code}`);
}

// ─── Route plugin ─────────────────────────────────────────────────────────────

export async function authRoutes(app: FastifyInstance) {
  // POST /auth/signup
  app.post('/auth/signup', async (req: FastifyRequest, reply: FastifyReply) => {
    const body = SignupBody.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: body.error.message } });
    }
    const { email, phone, password, consentVersion } = body.data;

    // Check existing user
    const existing = await pool.query(
      'SELECT id FROM users WHERE email = $1 OR phone = $2',
      [email, phone],
    );
    if (existing.rowCount && existing.rowCount > 0) {
      return reply.code(409).send({ error: { code: 'CONFLICT', message: 'Email or phone already registered' } });
    }

    const userId = randomUUID();
    const passwordHash = await hashPassword(password);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO users (id, email, phone, password_hash, status, role)
         VALUES ($1, $2, $3, $4, 'PENDING_VERIFICATION', 'USER')`,
        [userId, email, phone, passwordHash],
      );
      // Record consent
      await client.query(
        `INSERT INTO user_consents (user_id, consent_type, version, ip, consent_version)
         VALUES ($1, 'PLATFORM_TOS', $2, $3, $2)`,
        [userId, consentVersion, req.ip],
      );
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    // Send verification OTPs
    await Promise.all([sendEmailOtp(email, userId), sendPhoneOtp(phone, userId)]);

    log.info({ userId }, 'User signed up');
    return reply.code(202).send({ userId, message: 'Verification OTPs sent to email and phone' });
  });

  // POST /auth/verify-email
  app.post('/auth/verify-email', async (req: FastifyRequest, reply: FastifyReply) => {
    const body = VerifyEmailBody.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: body.error.message } });
    }
    const { email, code } = body.data;

    const row = await pool.query<{ id: string; code_hash: string; expires_at: Date; used_at: Date | null; user_id: string }>(
      `SELECT id, code_hash, expires_at, used_at, user_id
       FROM email_verifications
       WHERE email = $1 AND used_at IS NULL
       ORDER BY created_at DESC LIMIT 1`,
      [email],
    );
    if (!row.rowCount) {
      return reply.code(400).send({ error: { code: 'INVALID_OTP', message: 'No pending verification' } });
    }
    const ev = row.rows[0];
    if (new Date() > ev.expires_at) {
      return reply.code(400).send({ error: { code: 'EXPIRED_OTP', message: 'OTP expired' } });
    }
    const valid = await verifyPassword(ev.code_hash, code);
    if (!valid) {
      return reply.code(400).send({ error: { code: 'INVALID_OTP', message: 'Incorrect code' } });
    }

    await pool.query(`UPDATE email_verifications SET used_at = NOW() WHERE id = $1`, [ev.id]);
    await pool.query(
      `UPDATE users SET email_verified = true,
        status = CASE WHEN phone_verified THEN 'ACTIVE' ELSE status END
       WHERE id = $1`,
      [ev.user_id],
    );

    return reply.code(200).send({ message: 'Email verified' });
  });

  // POST /auth/verify-phone
  app.post('/auth/verify-phone', async (req: FastifyRequest, reply: FastifyReply) => {
    const body = VerifyPhoneBody.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: body.error.message } });
    }
    const { phone, code } = body.data;

    const row = await pool.query<{ id: string; code_hash: string; expires_at: Date; used_at: Date | null; user_id: string }>(
      `SELECT id, code_hash, expires_at, used_at, user_id
       FROM phone_verifications
       WHERE phone = $1 AND used_at IS NULL
       ORDER BY created_at DESC LIMIT 1`,
      [phone],
    );
    if (!row.rowCount) {
      return reply.code(400).send({ error: { code: 'INVALID_OTP', message: 'No pending verification' } });
    }
    const pv = row.rows[0];
    if (new Date() > pv.expires_at) {
      return reply.code(400).send({ error: { code: 'EXPIRED_OTP', message: 'OTP expired' } });
    }
    const valid = await verifyPassword(pv.code_hash, code);
    if (!valid) {
      return reply.code(400).send({ error: { code: 'INVALID_OTP', message: 'Incorrect code' } });
    }

    await pool.query(`UPDATE phone_verifications SET used_at = NOW() WHERE id = $1`, [pv.id]);
    await pool.query(
      `UPDATE users SET phone_verified = true,
        status = CASE WHEN email_verified THEN 'ACTIVE' ELSE status END
       WHERE id = $1`,
      [pv.user_id],
    );

    return reply.code(200).send({ message: 'Phone verified' });
  });

  // POST /auth/login
  app.post('/auth/login', async (req: FastifyRequest, reply: FastifyReply) => {
    const body = LoginBody.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: body.error.message } });
    }
    const { email, password, mfaCode } = body.data;

    // Rate limit: 5 attempts per 15 min per email, 20 per 15 min per IP
    const emailKey = `rl:login:email:${email}`;
    const ipKey = `rl:login:ip:${req.ip}`;
    const [emailRL, ipRL] = await Promise.all([
      checkRateLimit(redis, emailKey, 5, 900),
      checkRateLimit(redis, ipKey, 20, 900),
    ]);
    if (!emailRL.allowed || !ipRL.allowed) {
      return reply.code(429).send({
        error: { code: 'RATE_LIMITED', message: 'Too many login attempts. Try again later.' },
      });
    }

    const row = await pool.query<UserRow>(
      `SELECT id, email, phone, password_hash, status, role, mfa_enabled, mfa_secret
       FROM users WHERE email = $1 AND deleted_at IS NULL`,
      [email],
    );
    if (!row.rowCount) {
      // Constant-time: still do a hash compare to avoid timing attacks
      await verifyPassword('$argon2id$v=19$m=65536,t=3,p=4$dummy', password);
      return reply.code(401).send({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } });
    }

    const user = row.rows[0];
    const pwValid = await verifyPassword(user.password_hash, password);
    if (!pwValid) {
      await pool.query(
        `INSERT INTO login_attempts (user_id, ip_address, success) VALUES ($1, $2, false)`,
        [user.id, req.ip],
      );
      return reply.code(401).send({ error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } });
    }

    if (user.status !== 'ACTIVE') {
      return reply.code(403).send({ error: { code: 'ACCOUNT_NOT_ACTIVE', message: `Account status: ${user.status}` } });
    }

    // MFA check
    if (user.mfa_enabled) {
      if (!mfaCode) {
        return reply.code(200).send({ requiresMfa: true });
      }
      const mfaValid = verifyTotp(mfaCode, user.mfa_secret!);
      if (!mfaValid) {
        // Check backup codes
        const backupRow = await pool.query(
          `SELECT id FROM mfa_backup_codes WHERE user_id = $1 AND code_hash = crypt($2, code_hash) AND used_at IS NULL`,
          [user.id, mfaCode],
        );
        if (!backupRow.rowCount) {
          return reply.code(401).send({ error: { code: 'INVALID_MFA_CODE', message: 'Invalid MFA code' } });
        }
        await pool.query(`UPDATE mfa_backup_codes SET used_at = NOW() WHERE id = $1`, [backupRow.rows[0].id]);
      }
    }

    const sessionId = await createSession(user.id, req.headers['user-agent'], req.ip);
    const { accessToken, refreshToken } = await issueTokenPair(user, sessionId);

    await pool.query(
      `INSERT INTO login_attempts (user_id, ip_address, success) VALUES ($1, $2, true)`,
      [user.id, req.ip],
    );

    log.info({ userId: user.id, sessionId }, 'User logged in');
    return reply
      .setCookie('refresh_token', refreshToken, refreshCookieOptions(config.JWT_REFRESH_TTL_SECONDS))
      .code(200)
      .send({ accessToken, expiresIn: config.JWT_ACCESS_TTL_SECONDS });
  });

  // POST /auth/refresh
  app.post('/auth/refresh', async (req: FastifyRequest, reply: FastifyReply) => {
    const cookieToken = (req.cookies as Record<string, string>)?.refresh_token;
    const bodyParsed = RefreshBody.safeParse(req.body);
    const token = cookieToken || bodyParsed.data?.refreshToken;

    if (!token) {
      return reply.code(401).send({ error: { code: 'NO_REFRESH_TOKEN', message: 'Refresh token required' } });
    }

    let payload;
    try {
      payload = verifyRefreshToken(token, config.JWT_PUBLIC_KEY);
    } catch {
      return reply.code(401).send({ error: { code: 'INVALID_TOKEN', message: 'Invalid or expired refresh token' } });
    }

    // Check session is still active
    const sess = await pool.query<UserRow & { session_id: string }>(
      `SELECT u.id, u.email, u.role, u.status, u.mfa_enabled, u.mfa_secret,
              u.password_hash, u.phone, s.id as session_id
       FROM user_sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.id = $1 AND s.revoked_at IS NULL AND s.expires_at > NOW() AND u.deleted_at IS NULL`,
      [payload.sessionId],
    );
    if (!sess.rowCount) {
      return reply.code(401).send({ error: { code: 'SESSION_EXPIRED', message: 'Session not found or expired' } });
    }

    const user = sess.rows[0];
    // Rotate session (update last active)
    await pool.query(`UPDATE user_sessions SET updated_at = NOW() WHERE id = $1`, [payload.sessionId]);

    const { accessToken, refreshToken: newRefresh } = await issueTokenPair(user, payload.sessionId);

    return reply
      .setCookie('refresh_token', newRefresh, refreshCookieOptions(config.JWT_REFRESH_TTL_SECONDS))
      .code(200)
      .send({ accessToken, expiresIn: config.JWT_ACCESS_TTL_SECONDS });
  });

  // POST /auth/logout
  app.post('/auth/logout', async (req: FastifyRequest, reply: FastifyReply) => {
    const cookieToken = (req.cookies as Record<string, string>)?.refresh_token;
    if (cookieToken) {
      try {
        const payload = verifyRefreshToken(cookieToken, config.JWT_PUBLIC_KEY);
        await pool.query(`UPDATE user_sessions SET revoked_at = NOW() WHERE id = $1`, [payload.sessionId]);
      } catch {
        // Token invalid — still clear cookie
      }
    }
    return reply
      .clearCookie('refresh_token', { path: '/auth/refresh' })
      .code(200)
      .send({ message: 'Logged out' });
  });

  // POST /auth/logout-all — requires valid access token
  app.post('/auth/logout-all', {
    preHandler: requireAuth,
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const userId = (req as AuthenticatedRequest).userId;
    await pool.query(`UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`, [userId]);
    log.info({ userId }, 'All sessions revoked');
    return reply
      .clearCookie('refresh_token', { path: '/auth/refresh' })
      .code(200)
      .send({ message: 'All sessions revoked' });
  });

  // POST /auth/forgot-password
  app.post('/auth/forgot-password', async (req: FastifyRequest, reply: FastifyReply) => {
    const body = ForgotPasswordBody.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: body.error.message } });
    }
    const { email } = body.data;

    // Rate limit 3 per hour per email
    const rl = await checkRateLimit(redis, `rl:forgot:${email}`, 3, 3600);
    if (!rl.allowed) {
      return reply.code(429).send({ error: { code: 'RATE_LIMITED', message: 'Too many requests' } });
    }

    const row = await pool.query<{ id: string }>('SELECT id FROM users WHERE email = $1 AND deleted_at IS NULL', [email]);
    // Always return 202 to avoid user enumeration
    if (row.rowCount) {
      const userId = row.rows[0].id;
      const tokenId = randomUUID();
      const expiresAt = new Date(Date.now() + config.PASSWORD_RESET_TTL_SECONDS * 1000);
      await pool.query(
        `INSERT INTO password_resets (id, user_id, expires_at) VALUES ($1, $2, $3)`,
        [tokenId, userId, expiresAt],
      );
      log.debug({ userId }, `[DEV] Password reset token: ${tokenId}`);
    }

    return reply.code(202).send({ message: 'If that email exists, a reset link has been sent' });
  });

  // POST /auth/reset-password
  app.post('/auth/reset-password', async (req: FastifyRequest, reply: FastifyReply) => {
    const body = ResetPasswordBody.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: body.error.message } });
    }
    const { token, password } = body.data;

    const row = await pool.query<{ id: string; user_id: string; used_at: Date | null; expires_at: Date }>(
      `SELECT id, user_id, used_at, expires_at FROM password_resets WHERE id = $1`,
      [token],
    );
    if (!row.rowCount || row.rows[0].used_at || new Date() > row.rows[0].expires_at) {
      return reply.code(400).send({ error: { code: 'INVALID_TOKEN', message: 'Token invalid or expired' } });
    }

    const { user_id: userId, id: resetId } = row.rows[0];
    const newHash = await hashPassword(password);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [newHash, userId]);
      await client.query(`UPDATE password_resets SET used_at = NOW() WHERE id = $1`, [resetId]);
      // Revoke all sessions
      await client.query(`UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`, [userId]);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    log.info({ userId }, 'Password reset');
    return reply.code(200).send({ message: 'Password updated. Please log in again.' });
  });

  // POST /auth/mfa/setup
  app.post('/auth/mfa/setup', {
    preHandler: requireAuth,
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { userId, userEmail } = req as AuthenticatedRequest;
    const secret = generateTotpSecret();
    const otpUri = getTotpUri(secret, userEmail);
    const backupCodes = generateBackupCodes(10);
    const backupHashes = await Promise.all(backupCodes.map((c) => hashPassword(c)));

    // Store pending MFA secret (not activated until verified)
    await pool.query(`UPDATE users SET mfa_pending_secret = $1 WHERE id = $2`, [secret, userId]);
    // Store backup codes (pre-generated, marked as pending MFA activation)
    await pool.query(`DELETE FROM mfa_backup_codes WHERE user_id = $1 AND is_pending = true`, [userId]);
    for (const h of backupHashes) {
      await pool.query(
        `INSERT INTO mfa_backup_codes (user_id, code_hash, is_pending) VALUES ($1, crypt($2, gen_salt('bf')), true)`,
        [userId, h],
      );
    }

    return reply.code(200).send({ otpUri, backupCodes });
  });

  // POST /auth/mfa/verify
  app.post('/auth/mfa/verify', {
    preHandler: requireAuth,
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const body = MfaVerifyBody.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: body.error.message } });
    }
    const { userId } = req as AuthenticatedRequest;
    const { totpCode } = body.data;

    const row = await pool.query<{ mfa_pending_secret: string | null }>(
      `SELECT mfa_pending_secret FROM users WHERE id = $1`,
      [userId],
    );
    const secret = row.rows[0]?.mfa_pending_secret;
    if (!secret) {
      return reply.code(400).send({ error: { code: 'NO_PENDING_MFA', message: 'No pending MFA setup' } });
    }
    if (!verifyTotp(totpCode, secret)) {
      return reply.code(400).send({ error: { code: 'INVALID_TOTP', message: 'Invalid TOTP code' } });
    }

    await pool.query(
      `UPDATE users SET mfa_enabled = true, mfa_secret = mfa_pending_secret, mfa_pending_secret = NULL WHERE id = $1`,
      [userId],
    );
    await pool.query(`UPDATE mfa_backup_codes SET is_pending = false WHERE user_id = $1`, [userId]);

    log.info({ userId }, 'MFA enabled');
    return reply.code(200).send({ message: 'MFA activated' });
  });

  // POST /auth/mfa/disable
  app.post('/auth/mfa/disable', {
    preHandler: requireAuth,
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const body = MfaDisableBody.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: body.error.message } });
    }
    const { userId } = req as AuthenticatedRequest;
    const { password, totpCode, backupCode } = body.data;

    const row = await pool.query<UserRow>(`SELECT password_hash, mfa_enabled, mfa_secret FROM users WHERE id = $1`, [userId]);
    const user = row.rows[0];
    if (!user?.mfa_enabled) {
      return reply.code(400).send({ error: { code: 'MFA_NOT_ENABLED', message: 'MFA is not enabled' } });
    }
    if (!await verifyPassword(user.password_hash, password)) {
      return reply.code(401).send({ error: { code: 'INVALID_CREDENTIALS', message: 'Wrong password' } });
    }

    let secondFactorOk = false;
    if (totpCode) {
      secondFactorOk = verifyTotp(totpCode, user.mfa_secret!);
    }
    if (!secondFactorOk && backupCode) {
      const bc = await pool.query(
        `SELECT id FROM mfa_backup_codes WHERE user_id = $1 AND code_hash = crypt($2, code_hash) AND used_at IS NULL`,
        [userId, backupCode],
      );
      if (bc.rowCount) {
        secondFactorOk = true;
        await pool.query(`UPDATE mfa_backup_codes SET used_at = NOW() WHERE id = $1`, [bc.rows[0].id]);
      }
    }
    if (!secondFactorOk) {
      return reply.code(401).send({ error: { code: 'INVALID_SECOND_FACTOR', message: 'Invalid TOTP or backup code' } });
    }

    await pool.query(
      `UPDATE users SET mfa_enabled = false, mfa_secret = NULL WHERE id = $1`,
      [userId],
    );
    await pool.query(`DELETE FROM mfa_backup_codes WHERE user_id = $1`, [userId]);

    log.info({ userId }, 'MFA disabled');
    return reply.code(200).send({ message: 'MFA disabled' });
  });

  // GET /auth/sessions
  app.get('/auth/sessions', {
    preHandler: requireAuth,
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { userId } = req as AuthenticatedRequest;
    const rows = await pool.query(
      `SELECT id, user_agent, ip_address, created_at, updated_at, expires_at
       FROM user_sessions
       WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > NOW()
       ORDER BY created_at DESC`,
      [userId],
    );
    return reply.code(200).send({ sessions: rows.rows });
  });

  // DELETE /auth/sessions/:id
  app.delete('/auth/sessions/:id', {
    preHandler: requireAuth,
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { userId } = req as AuthenticatedRequest;
    const { id } = req.params as { id: string };
    const result = await pool.query(
      `UPDATE user_sessions SET revoked_at = NOW() WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL`,
      [id, userId],
    );
    if (!result.rowCount) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Session not found' } });
    }
    return reply.code(200).send({ message: 'Session revoked' });
  });

  // GET /auth/me
  app.get('/auth/me', {
    preHandler: requireAuth,
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { userId } = req as AuthenticatedRequest;
    const row = await pool.query(
      `SELECT id, email, phone, status, role, email_verified, phone_verified, mfa_enabled, created_at
       FROM users WHERE id = $1 AND deleted_at IS NULL`,
      [userId],
    );
    if (!row.rowCount) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'User not found' } });
    }
    return reply.code(200).send({ user: row.rows[0] });
  });
}

// ─── Auth middleware ───────────────────────────────────────────────────────────

interface AuthenticatedRequest extends FastifyRequest {
  userId: string;
  userEmail: string;
  userRole: string;
  sessionId: string;
}

import { verifyAccessToken } from '../lib/token.js';

async function requireAuth(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) {
    await reply.code(401).send({ error: { code: 'UNAUTHORIZED', message: 'Bearer token required' } });
    return;
  }
  const token = auth.slice(7);
  try {
    const payload = verifyAccessToken(token, config.JWT_PUBLIC_KEY);
    (req as AuthenticatedRequest).userId = payload.sub;
    (req as AuthenticatedRequest).userEmail = payload.email;
    (req as AuthenticatedRequest).userRole = payload.role;
    (req as AuthenticatedRequest).sessionId = payload.sessionId;
  } catch {
    await reply.code(401).send({ error: { code: 'INVALID_TOKEN', message: 'Invalid or expired token' } });
  }
}
