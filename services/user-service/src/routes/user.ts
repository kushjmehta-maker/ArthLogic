import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { createLogger } from '@arthlogic/logger';
import { pool } from '../db/pool.js';

const log = createLogger('user-service');

// ─── Zod schemas ──────────────────────────────────────────────────────────────

const UpdateProfileBody = z.object({
  fullName: z.string().min(1).max(200).optional(),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY']).optional(),
  addressLine1: z.string().max(200).optional(),
  addressLine2: z.string().max(200).optional(),
  city: z.string().max(100).optional(),
  state: z.string().max(100).optional(),
  pincode: z.string().regex(/^\d{6}$/).optional(),
  occupation: z.string().max(100).optional(),
  annualIncomeRupees: z.number().int().nonnegative().optional(),
});

// Risk questionnaire — 10 questions, each scored 1-4
const RiskProfileBody = z.object({
  q1InvestmentHorizon: z.enum(['LESS_1Y', '1_3Y', '3_5Y', 'MORE_5Y']),
  q2LossReaction: z.enum(['SELL_ALL', 'SELL_SOME', 'HOLD', 'BUY_MORE']),
  q3PortfolioDropTolerance: z.enum(['LESS_5PCT', '5_10PCT', '10_20PCT', 'MORE_20PCT']),
  q4PrimaryGoal: z.enum(['CAPITAL_PRESERVATION', 'INCOME', 'BALANCED', 'GROWTH']),
  q5ExperienceLevel: z.enum(['NONE', 'BEGINNER', 'INTERMEDIATE', 'EXPERT']),
  q6LiquidityNeed: z.enum(['IMMEDIATE', 'WITHIN_1Y', '1_3Y', 'NOT_NEEDED_SOON']),
  q7IncomeStability: z.enum(['VERY_UNSTABLE', 'SOMEWHAT_UNSTABLE', 'STABLE', 'VERY_STABLE']),
  q8DebtSituation: z.enum(['HIGH_DEBT', 'MODERATE_DEBT', 'LOW_DEBT', 'DEBT_FREE']),
  q9TaxBracket: z.enum(['NIL', 'BELOW_10L', '10_50L', 'ABOVE_50L']),
  q10InvestmentSize: z.enum(['BELOW_1L', '1_10L', '10_50L', 'ABOVE_50L']),
});

type RiskAnswer = keyof typeof RiskProfileBody.shape;

const KycBody = z.object({
  docType: z.enum(['PAN', 'AADHAAR', 'PASSPORT', 'VOTER_ID', 'DRIVING_LICENSE']),
  s3Key: z.string().optional(),
});

const AddBrokerAccountBody = z.object({
  broker: z.enum(['ZERODHA', 'UPSTOX', 'ANGEL', 'FYERS', 'KOTAK', 'ICICI']),
  clientId: z.string().min(1),
  displayName: z.string().optional(),
});

// ─── Risk scoring helper ──────────────────────────────────────────────────────

function computeRiskScore(answers: z.infer<typeof RiskProfileBody>): { score: number; band: string } {
  const scoringMap: Record<string, number> = {
    LESS_1Y: 1, '1_3Y': 2, '3_5Y': 3, MORE_5Y: 4,
    SELL_ALL: 1, SELL_SOME: 2, HOLD: 3, BUY_MORE: 4,
    LESS_5PCT: 1, '5_10PCT': 2, '10_20PCT': 3, MORE_20PCT: 4,
    CAPITAL_PRESERVATION: 1, INCOME: 2, BALANCED: 3, GROWTH: 4,
    NONE: 1, BEGINNER: 2, INTERMEDIATE: 3, EXPERT: 4,
    IMMEDIATE: 1, WITHIN_1Y: 2, '1_3YY': 3, NOT_NEEDED_SOON: 4,
    VERY_UNSTABLE: 1, SOMEWHAT_UNSTABLE: 2, STABLE: 3, VERY_STABLE: 4,
    HIGH_DEBT: 1, MODERATE_DEBT: 2, LOW_DEBT: 3, DEBT_FREE: 4,
    NIL: 1, BELOW_10L: 2, '10_50L': 3, ABOVE_50L: 4,
    BELOW_1L: 1, '1_10L': 2, '10_50LL': 3, ABOVE_50L: 4,
  };

  let total = 0;
  for (const val of Object.values(answers)) {
    total += scoringMap[val as string] ?? 2;
  }
  const score = Math.round((total / 40) * 100);

  let band: string;
  if (score < 35) band = 'CONSERVATIVE';
  else if (score < 55) band = 'MODERATE';
  else if (score < 75) band = 'AGGRESSIVE';
  else band = 'SPECULATIVE';

  return { score, band };
}

// ─── Routes ───────────────────────────────────────────────────────────────────

export async function userRoutes(app: FastifyInstance) {
  // GET /users/me
  app.get('/users/me', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { userId } = req.auth;

    const profile = await pool.query(
      `SELECT p.*, b.broker, b.client_id, b.status as broker_status
       FROM user_profiles p
       LEFT JOIN broker_accounts b ON b.user_id = p.user_id AND b.revoked_at IS NULL
       WHERE p.user_id = $1`,
      [userId],
    );

    const riskProfile = await pool.query(
      `SELECT risk_band, score, assessed_at FROM risk_profiles WHERE user_id = $1`,
      [userId],
    );

    const kyc = await pool.query(
      `SELECT doc_type, status, verified_at FROM kyc_documents WHERE user_id = $1`,
      [userId],
    );

    return reply.code(200).send({
      profile: profile.rows[0] ?? null,
      riskProfile: riskProfile.rows[0] ?? null,
      kyc: kyc.rows,
    });
  });

  // PATCH /users/me
  app.patch('/users/me', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const body = UpdateProfileBody.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: body.error.message } });
    }
    const { userId } = req.auth;
    const d = body.data;

    // Upsert profile
    await pool.query(
      `INSERT INTO user_profiles (user_id, full_name, date_of_birth, gender,
         address_line1, address_line2, city, state, pincode, occupation, annual_income_paise)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       ON CONFLICT (user_id) DO UPDATE SET
         full_name = COALESCE(EXCLUDED.full_name, user_profiles.full_name),
         date_of_birth = COALESCE(EXCLUDED.date_of_birth, user_profiles.date_of_birth),
         gender = COALESCE(EXCLUDED.gender, user_profiles.gender),
         address_line1 = COALESCE(EXCLUDED.address_line1, user_profiles.address_line1),
         address_line2 = COALESCE(EXCLUDED.address_line2, user_profiles.address_line2),
         city = COALESCE(EXCLUDED.city, user_profiles.city),
         state = COALESCE(EXCLUDED.state, user_profiles.state),
         pincode = COALESCE(EXCLUDED.pincode, user_profiles.pincode),
         occupation = COALESCE(EXCLUDED.occupation, user_profiles.occupation),
         annual_income_paise = COALESCE(EXCLUDED.annual_income_paise, user_profiles.annual_income_paise),
         updated_at = NOW()`,
      [
        userId, d.fullName ?? null, d.dateOfBirth ?? null, d.gender ?? null,
        d.addressLine1 ?? null, d.addressLine2 ?? null, d.city ?? null,
        d.state ?? null, d.pincode ?? null, d.occupation ?? null,
        d.annualIncomeRupees ? BigInt(d.annualIncomeRupees) * 100n : null,
      ],
    );

    log.info({ userId }, 'Profile updated');
    return reply.code(200).send({ message: 'Profile updated' });
  });

  // PUT /users/me/risk-profile
  app.put('/users/me/risk-profile', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const body = RiskProfileBody.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: body.error.message } });
    }
    const { userId } = req.auth;
    const { score, band } = computeRiskScore(body.data);
    const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000); // 1 year

    await pool.query(
      `INSERT INTO risk_profiles (user_id, risk_band, score, questionnaire, assessed_at, expires_at)
       VALUES ($1, $2, $3, $4, NOW(), $5)
       ON CONFLICT (user_id) DO UPDATE SET
         risk_band = EXCLUDED.risk_band,
         score = EXCLUDED.score,
         questionnaire = EXCLUDED.questionnaire,
         assessed_at = NOW(),
         expires_at = EXCLUDED.expires_at`,
      [userId, band, score, JSON.stringify(body.data), expiresAt],
    );

    log.info({ userId, riskBand: band, score }, 'Risk profile assessed');
    return reply.code(200).send({ riskBand: band, score, assessedAt: new Date().toISOString() });
  });

  // POST /users/me/kyc
  app.post('/users/me/kyc', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const body = KycBody.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: body.error.message } });
    }
    const { userId } = req.auth;
    const { docType, s3Key } = body.data;

    await pool.query(
      `INSERT INTO kyc_documents (user_id, doc_type, s3_key, status)
       VALUES ($1, $2, $3, 'PENDING')
       ON CONFLICT DO NOTHING`,
      [userId, docType, s3Key ?? null],
    );

    log.info({ userId, docType }, 'KYC document submitted');
    return reply.code(202).send({ message: 'KYC document submitted for verification' });
  });

  // GET /users/me/broker-accounts
  app.get('/users/me/broker-accounts', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { userId } = req.auth;
    const rows = await pool.query(
      `SELECT id, broker, client_id, display_name, status, linked_at
       FROM broker_accounts WHERE user_id = $1 AND revoked_at IS NULL`,
      [userId],
    );
    return reply.code(200).send({ brokerAccounts: rows.rows });
  });

  // POST /users/me/broker-accounts
  app.post('/users/me/broker-accounts', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const body = AddBrokerAccountBody.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: body.error.message } });
    }
    const { userId } = req.auth;
    const { broker, clientId, displayName } = body.data;

    const result = await pool.query(
      `INSERT INTO broker_accounts (user_id, broker, client_id, display_name)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, broker, client_id) DO UPDATE
         SET status = 'ACTIVE', revoked_at = NULL
       RETURNING id`,
      [userId, broker, clientId, displayName ?? null],
    );

    log.info({ userId, broker }, 'Broker account linked');
    return reply.code(201).send({ id: result.rows[0].id });
  });

  // DELETE /users/me/broker-accounts/:id
  app.delete('/users/me/broker-accounts/:id', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { userId } = req.auth;
    const { id } = req.params as { id: string };

    const result = await pool.query(
      `UPDATE broker_accounts SET status = 'REVOKED', revoked_at = NOW()
       WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL`,
      [id, userId],
    );

    if (!result.rowCount) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Broker account not found' } });
    }

    log.info({ userId, brokerAccountId: id }, 'Broker account revoked');
    return reply.code(200).send({ message: 'Broker account removed' });
  });
}
