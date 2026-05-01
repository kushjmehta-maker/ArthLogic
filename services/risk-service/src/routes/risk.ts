import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { createLogger } from '@arthlogic/logger';
import { pool } from '../db/pool.js';
import { redis } from '../db/redis.js';
import { evaluateRisk } from '../engine/evaluator.js';
import { loadUserLimits, loadMarketContext, setGlobalKillSwitch, setUserKillSwitch } from '../engine/limits.js';
import type { OrderIntent } from '../engine/types.js';

const log = createLogger('risk-service');

const EvaluateBody = z.object({
  orderId: z.string().uuid(),
  userId: z.string().uuid(),
  strategyId: z.string().uuid().optional(),
  broker: z.string(),
  exchange: z.string(),
  tradingSymbol: z.string(),
  isin: z.string().optional(),
  side: z.enum(['BUY', 'SELL']),
  product: z.enum(['CNC', 'MIS', 'NRML']),
  orderType: z.enum(['MARKET', 'LIMIT', 'SL', 'SL-M']),
  quantity: z.number().int().positive(),
  price: z.string().optional(),      // paise as string (BigInt serialization)
  triggerPrice: z.string().optional(),
  idempotencyKey: z.string(),
});

const KillSwitchBody = z.object({
  enabled: z.boolean(),
  reason: z.string().min(1),
  confirmedBy: z.string().uuid(), // 4-eyes: second approver
});

const UserKillSwitchBody = z.object({
  userId: z.string().uuid(),
  enabled: z.boolean(),
  reason: z.string().min(1),
});

const SetLimitsBody = z.object({
  userId: z.string().uuid(),
  maxOrderValuePaise: z.string().optional(),
  maxDailyLossPaise: z.string().optional(),
  maxDailyTurnoverPaise: z.string().optional(),
});

export async function riskRoutes(app: FastifyInstance) {

  // POST /risk/evaluate — synchronous risk check
  app.post('/risk/evaluate', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const body = EvaluateBody.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: body.error.message } });
    }

    const order: OrderIntent = {
      ...body.data,
      price: body.data.price ? BigInt(body.data.price) : undefined,
      triggerPrice: body.data.triggerPrice ? BigInt(body.data.triggerPrice) : undefined,
      exchange: body.data.exchange as OrderIntent['exchange'],
      side: body.data.side as OrderIntent['side'],
      product: body.data.product as OrderIntent['product'],
      orderType: body.data.orderType as OrderIntent['orderType'],
    };

    const [limits, ctx] = await Promise.all([
      loadUserLimits(order.userId, pool, redis),
      loadMarketContext(redis),
    ]);

    const evaluation = await evaluateRisk(order, limits, ctx, pool, redis);

    // Log to audit table
    await pool.query(
      `INSERT INTO risk_evaluations (order_id, user_id, outcome, rules_json, duration_ms)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        order.orderId, order.userId, evaluation.outcome,
        JSON.stringify(evaluation.rules), evaluation.durationMs,
      ],
    );

    if (evaluation.durationMs > 50) {
      log.warn({ orderId: order.orderId, durationMs: evaluation.durationMs }, 'Risk evaluation exceeded p99 target of 50ms');
    }

    return reply.code(200).send(evaluation);
  });

  // GET /risk/limits/:userId
  app.get('/risk/limits/:userId', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { userId } = req.params as { userId: string };
    const limits = await loadUserLimits(userId, pool, redis);
    // Serialize BigInt fields
    return reply.code(200).send(JSON.parse(JSON.stringify(limits, (_, v) => (typeof v === 'bigint' ? v.toString() : v))));
  });

  // PUT /risk/limits
  app.put('/risk/limits', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    if (req.auth.role !== 'ADMIN' && req.auth.role !== 'COMPLIANCE') {
      return reply.code(403).send({ error: { code: 'FORBIDDEN', message: 'Admin or Compliance role required' } });
    }
    const body = SetLimitsBody.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: body.error.message } });
    }
    const { userId, ...limits } = body.data;
    await pool.query(
      `INSERT INTO user_risk_limits (user_id, max_order_value_paise, max_daily_loss_paise, max_daily_turnover_paise)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id) DO UPDATE SET
         max_order_value_paise = COALESCE($2, user_risk_limits.max_order_value_paise),
         max_daily_loss_paise = COALESCE($3, user_risk_limits.max_daily_loss_paise),
         max_daily_turnover_paise = COALESCE($4, user_risk_limits.max_daily_turnover_paise)`,
      [userId, limits.maxOrderValuePaise ?? null, limits.maxDailyLossPaise ?? null, limits.maxDailyTurnoverPaise ?? null],
    );
    await redis.del(`risk:limits:${userId}`);
    log.info({ userId, setBy: req.auth.userId }, 'Risk limits updated');
    return reply.code(200).send({ message: 'Limits updated' });
  });

  // POST /risk/kill-switch/global — 4-eyes pattern (requires ADMIN role + confirmedBy)
  app.post('/risk/kill-switch/global', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    if (req.auth.role !== 'ADMIN') {
      return reply.code(403).send({ error: { code: 'FORBIDDEN', message: 'Admin role required' } });
    }
    const body = KillSwitchBody.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: body.error.message } });
    }
    if (body.data.confirmedBy === req.auth.userId) {
      return reply.code(400).send({ error: { code: 'SELF_CONFIRM', message: '4-eyes: confirmedBy must be a different admin' } });
    }

    // Verify confirmedBy is also an ADMIN — in production this would check user-service
    await setGlobalKillSwitch(body.data.enabled, redis);

    await pool.query(
      `INSERT INTO kill_switch_audit (activated_by, confirmed_by, action, reason)
       VALUES ($1, $2, $3, $4)`,
      [
        req.auth.userId, body.data.confirmedBy,
        body.data.enabled ? 'ACTIVATE' : 'DEACTIVATE',
        body.data.reason,
      ],
    );

    log.warn({ activatedBy: req.auth.userId, enabled: body.data.enabled, reason: body.data.reason }, 'Global kill switch changed');
    return reply.code(200).send({ globalKillSwitch: body.data.enabled, message: `Global kill switch ${body.data.enabled ? 'activated' : 'deactivated'}` });
  });

  // POST /risk/kill-switch/user
  app.post('/risk/kill-switch/user', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    if (req.auth.role !== 'ADMIN' && req.auth.role !== 'COMPLIANCE') {
      return reply.code(403).send({ error: { code: 'FORBIDDEN', message: 'Admin or Compliance role required' } });
    }
    const body = UserKillSwitchBody.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: body.error.message } });
    }
    await setUserKillSwitch(body.data.userId, body.data.enabled, pool, redis);
    log.warn({ userId: body.data.userId, enabled: body.data.enabled, setBy: req.auth.userId, reason: body.data.reason }, 'User kill switch changed');
    return reply.code(200).send({ message: `User kill switch ${body.data.enabled ? 'activated' : 'deactivated'}` });
  });

  // GET /risk/dashboard — aggregate risk metrics
  app.get('/risk/dashboard', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    if (req.auth.role !== 'ADMIN' && req.auth.role !== 'COMPLIANCE') {
      return reply.code(403).send({ error: { code: 'FORBIDDEN', message: 'Admin or Compliance role required' } });
    }
    const today = new Date().toISOString().slice(0, 10);
    const [evalStats, globalKs] = await Promise.all([
      pool.query(`
        SELECT outcome, COUNT(*) as count, AVG(duration_ms) as avg_duration_ms
        FROM risk_evaluations
        WHERE DATE(created_at) = $1
        GROUP BY outcome`, [today]),
      redis.get('risk:global:kill_switch'),
    ]);

    return reply.code(200).send({
      date: today,
      globalKillSwitch: globalKs === '1',
      evaluations: evalStats.rows,
    });
  });
}
