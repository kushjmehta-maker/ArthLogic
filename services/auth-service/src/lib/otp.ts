import { authenticator } from 'otplib';
import { randomBytes } from 'crypto';

// ─── TOTP (for MFA) ───────────────────────────────────────────────────────────

export function generateTotpSecret(): string {
  return authenticator.generateSecret(32);
}

export function getTotpUri(secret: string, email: string, issuer = 'Arthlogic'): string {
  return authenticator.keyuri(email, issuer, secret);
}

export function verifyTotp(token: string, secret: string): boolean {
  try {
    return authenticator.verify({ token, secret });
  } catch {
    return false;
  }
}

// ─── Numeric OTP (email / SMS verification) ──────────────────────────────────

const OTP_BYTES = 3; // 6 decimal digits

export function generateNumericOtp(): string {
  const buf = randomBytes(OTP_BYTES);
  // derive a 6-digit number 100000-999999
  const n = (buf.readUIntBE(0, 3) % 900000) + 100000;
  return n.toString();
}

// ─── Backup codes ─────────────────────────────────────────────────────────────

export function generateBackupCodes(count = 10): string[] {
  return Array.from({ length: count }, () =>
    randomBytes(5).toString('hex').toUpperCase(),
  );
}
