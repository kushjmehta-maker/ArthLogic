import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import { createLogger } from '@arthlogic/logger';
import { OrderState } from '@arthlogic/common-types';
import { pool } from '../db/pool.js';
import { assertTransition, isTerminal } from '../oms/state-machine.js';
import { publishOrderEvent, publishTradeEvent } from '../kafka/producer.js';
import { config } from '../config.js';

const log = createLogger('order-service');

const PlaceOrderBody = z.object({
  exchange: z.enum(['NSE', 'BSE', 'NFO', 'BFO', 'MCX', 'CDS']),
  tradingSymbol: z.string().min(1),
  isin: z.string().optional(),
  side: z.enum(['BUY', 'SELL']),
  product: z.enum(['CNC', 'MIS', 'NRML']),
  orderType: z.enum(['MARKET', 'LIMIT', 'SL', 'SL-M']),
  quantity: z.number().int().positive(),
  price: z.string().optional(),          // paise as string
  triggerPrice: z.string().optional(),
  broker: z.string().min(1),
  strategyId: z.string().uuid().optional(),
  idempotencyKey: z.string().min(1).max(128),
  tag: z.string().max(100).optional(),
});

const CancelBody = z.object({
  reason: z.string().optional(),
});

export async function orderRoutes(app: FastifyInstance) {

  // POST /orders — place new order
  app.post('/orders', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const body = PlaceOrderBody.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: body.error.message } });
    }
    const { userId } = req.auth;
    const d = body.data;

    // Idempotency check
    const existing = await pool.query<{ id: string; state: string }>(
      `SELECT id, state FROM orders WHERE idempotency_key = $1 AND user_id = $2`,
      [d.idempotencyKey, userId],
    );
    if (existing.rowCount) {
      return reply.code(200).send({ orderId: existing.rows[0].id, state: existing.rows[0].state, idempotent: true });
    }

    const orderId = randomUUID();
    const pricePaise = d.price ? BigInt(d.price) : null;
    const triggerPricePaise = d.triggerPrice ? BigInt(d.triggerPrice) : null;

    // ── Step 1: Risk evaluation ────────────────────────────────────────────
    let riskOutcome = 'PASS';
    try {
      const riskRes = await fetch(`${config.RISK_SERVICE_URL}/risk/evaluate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: req.headers.authorization ?? '',
        },
        body: JSON.stringify({
          orderId,
          userId,
          strategyId: d.strategyId,
          broker: d.broker,
          exchange: d.exchange,
          tradingSymbol: d.tradingSymbol,
          isin: d.isin,
          side: d.side,
          product: d.product,
          orderType: d.orderType,
          quantity: d.quantity,
          price: d.price,
          triggerPrice: d.triggerPrice,
          idempotencyKey: d.idempotencyKey,
        }),
      });
      const riskData = await riskRes.json() as { outcome?: string };
      riskOutcome = riskData.outcome ?? 'PASS';
    } catch (err) {
      // Risk service unreachable — FAIL CLOSED
      log.error({ err, orderId }, 'Risk service unreachable — blocking order');
      riskOutcome = 'BLOCK';
    }

    if (riskOutcome === 'BLOCK') {
      // Persist rejected order for audit
      await pool.query(
        `INSERT INTO orders (id, user_id, strategy_id, broker, exchange, trading_symbol,
          side, product, order_type, quantity, price_paise, trigger_price_paise,
          state, idempotency_key, tag, risk_outcome)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'REJECTED',$13,$14,'BLOCK')`,
        [orderId, userId, d.strategyId??null, d.broker, d.exchange, d.tradingSymbol,
         d.side, d.product, d.orderType, d.quantity, pricePaise, triggerPricePaise,
         d.idempotencyKey, d.tag??null],
      );
      await publishOrderEvent({ orderId, userId, state: 'REJECTED', riskOutcome: 'BLOCK', timestamp: new Date().toISOString() });
      return reply.code(422).send({ error: { code: 'RISK_BLOCKED', message: 'Order blocked by risk engine' } });
    }

    // ── Step 2: Persist with PENDING state ────────────────────────────────
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO orders (id, user_id, strategy_id, broker, exchange, trading_symbol,
          side, product, order_type, quantity, price_paise, trigger_price_paise,
          state, idempotency_key, tag, risk_outcome)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'PENDING',$13,$14,$15)`,
        [orderId, userId, d.strategyId??null, d.broker, d.exchange, d.tradingSymbol,
         d.side, d.product, d.orderType, d.quantity, pricePaise, triggerPricePaise,
         d.idempotencyKey, d.tag??null, riskOutcome],
      );
      await client.query(
        `INSERT INTO order_state_log (order_id, from_state, to_state, reason)
         VALUES ($1, NULL, 'PENDING', 'Order created')`,
        [orderId],
      );
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    // ── Step 3: Submit to broker-service async (fire and forget) ──────────
    void submitToBroker(orderId, userId, d, req.headers.authorization ?? '');

    await publishOrderEvent({ orderId, userId, state: 'PENDING', timestamp: new Date().toISOString() });

    log.info({ orderId, userId, exchange: d.exchange, tradingSymbol: d.tradingSymbol }, 'Order placed');
    return reply.code(202).send({ orderId, state: OrderState.PENDING });
  });

  // GET /orders
  app.get('/orders', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { userId } = req.auth;
    const query = req.query as { state?: string; limit?: string; offset?: string };
    const limit = Math.min(parseInt(query.limit ?? '50', 10), 200);
    const offset = parseInt(query.offset ?? '0', 10);

    let whereClause = 'WHERE user_id = $1';
    const params: (string | number)[] = [userId];
    if (query.state) {
      params.push(query.state);
      whereClause += ` AND state = $${params.length}`;
    }

    const rows = await pool.query(
      `SELECT id, exchange, trading_symbol, side, product, order_type, quantity,
              price_paise, trigger_price_paise, state, broker_order_id,
              filled_quantity, average_price_paise, created_at, updated_at
       FROM orders ${whereClause}
       ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset],
    );
    return reply.code(200).send({ orders: rows.rows });
  });

  // GET /orders/:id
  app.get('/orders/:id', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { userId } = req.auth;
    const { id } = req.params as { id: string };
    const row = await pool.query(
      `SELECT o.*, osl.from_state, osl.to_state, osl.reason, osl.created_at as log_at
       FROM orders o
       LEFT JOIN order_state_log osl ON osl.order_id = o.id
       WHERE o.id = $1 AND o.user_id = $2
       ORDER BY osl.created_at DESC`,
      [id, userId],
    );
    if (!row.rowCount) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
    }
    return reply.code(200).send({ order: row.rows[0] });
  });

  // POST /orders/:id/cancel
  app.post('/orders/:id/cancel', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { userId } = req.auth;
    const { id: orderId } = req.params as { id: string };
    const body = CancelBody.safeParse(req.body);
    const reason = body.data?.reason ?? 'User requested cancellation';

    const row = await pool.query<{ state: string; broker_order_id: string | null }>(
      `SELECT state, broker_order_id FROM orders WHERE id = $1 AND user_id = $2`,
      [orderId, userId],
    );
    if (!row.rowCount) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
    }

    const { state, broker_order_id } = row.rows[0];
    const currentState = state as OrderState;

    if (isTerminal(currentState)) {
      return reply.code(400).send({ error: { code: 'TERMINAL_STATE', message: `Order is in terminal state: ${state}` } });
    }

    try {
      assertTransition(currentState, OrderState.CANCELLED);
    } catch {
      return reply.code(400).send({ error: { code: 'INVALID_TRANSITION', message: `Cannot cancel order in state: ${state}` } });
    }

    await transitionOrder(orderId, currentState, OrderState.CANCELLED, reason);

    // Fire cancel at broker if order was submitted
    if (broker_order_id) {
      log.info({ orderId, brokerOrderId: broker_order_id }, 'Cancelling at broker');
      // broker cancellation is async
    }

    await publishOrderEvent({ orderId, userId, state: 'CANCELLED', reason, timestamp: new Date().toISOString() });
    return reply.code(200).send({ orderId, state: OrderState.CANCELLED });
  });

  // POST /orders/webhook — inbound from broker (no auth, verified by signature in prod)
  app.post('/orders/webhook', async (req: FastifyRequest, reply: FastifyReply) => {
    // In production: verify X-Broker-Signature header
    const body = req.body as {
      brokerOrderId?: string;
      arthlogicOrderId?: string;
      status?: string;
      filledQuantity?: number;
      averagePrice?: number;
      message?: string;
    };

    if (!body.arthlogicOrderId) {
      return reply.code(400).send({ error: { code: 'MISSING_ORDER_ID', message: 'arthlogicOrderId required' } });
    }

    const row = await pool.query<{ id: string; state: string; user_id: string; quantity: number }>(
      `SELECT id, state, user_id, quantity FROM orders WHERE id = $1`,
      [body.arthlogicOrderId],
    );
    if (!row.rowCount) {
      return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
    }

    const order = row.rows[0];
    const newState = mapBrokerStatus(body.status ?? '');

    if (newState && canApplyBrokerUpdate(order.state as OrderState, newState)) {
      await transitionOrder(order.id, order.state as OrderState, newState, body.message ?? 'Broker update');
      if (body.brokerOrderId) {
        await pool.query(`UPDATE orders SET broker_order_id = $1 WHERE id = $2`, [body.brokerOrderId, order.id]);
      }
      if (body.filledQuantity !== undefined) {
        const avgPricePaise = body.averagePrice ? BigInt(Math.round(body.averagePrice * 100)) : null;
        await pool.query(
          `UPDATE orders SET filled_quantity = $1, average_price_paise = $2 WHERE id = $3`,
          [body.filledQuantity, avgPricePaise, order.id],
        );
      }

      await publishOrderEvent({
        orderId: order.id, userId: order.user_id, state: newState,
        brokerOrderId: body.brokerOrderId, timestamp: new Date().toISOString(),
      });

      if (newState === OrderState.FILLED || newState === OrderState.PARTIAL_FILL) {
        await publishTradeEvent({
          orderId: order.id, userId: order.user_id,
          filledQuantity: body.filledQuantity, averagePricePaise: body.averagePrice ? Math.round(body.averagePrice * 100) : null,
          timestamp: new Date().toISOString(),
        });
      }
    }

    return reply.code(200).send({ ok: true });
  });
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function transitionOrder(
  orderId: string, from: OrderState, to: OrderState, reason: string,
): Promise<void> {
  assertTransition(from, to);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`UPDATE orders SET state = $1 WHERE id = $2`, [to, orderId]);
    await client.query(
      `INSERT INTO order_state_log (order_id, from_state, to_state, reason) VALUES ($1, $2, $3, $4)`,
      [orderId, from, to, reason],
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

function mapBrokerStatus(status: string): OrderState | null {
  const map: Record<string, OrderState> = {
    'OPEN': OrderState.OPEN,
    'COMPLETE': OrderState.FILLED,
    'CANCELLED': OrderState.CANCELLED,
    'REJECTED': OrderState.REJECTED,
    'TRIGGER PENDING': OrderState.TRIGGER_PENDING,
  };
  return map[status.toUpperCase()] ?? null;
}

function canApplyBrokerUpdate(current: OrderState, target: OrderState): boolean {
  if (isTerminal(current)) return false;
  try { assertTransition(current, target); return true; } catch { return false; }
}

import { canTransition } from '../oms/state-machine.js';

async function submitToBroker(
  orderId: string,
  userId: string,
  d: z.infer<typeof PlaceOrderBody>,
  authHeader: string,
): Promise<void> {
  await transitionOrder(orderId, OrderState.PENDING, OrderState.VALIDATION, 'Starting validation');
  await transitionOrder(orderId, OrderState.VALIDATION, OrderState.VALIDATED, 'Validated');
  await transitionOrder(orderId, OrderState.VALIDATED, OrderState.SUBMITTED, 'Submitting to broker');

  try {
    const res = await fetch(`${config.BROKER_SERVICE_URL}/broker/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: authHeader },
      body: JSON.stringify({ arthlogicOrderId: orderId, userId, ...d }),
    });
    if (!res.ok) {
      await transitionOrder(orderId, OrderState.SUBMITTED, OrderState.REJECTED, `Broker rejected: ${res.status}`);
    } else {
      const data = await res.json() as { brokerOrderId?: string };
      if (data.brokerOrderId) {
        await pool.query(`UPDATE orders SET broker_order_id = $1 WHERE id = $2`, [data.brokerOrderId, orderId]);
      }
      await transitionOrder(orderId, OrderState.SUBMITTED, OrderState.OPEN, 'Accepted by broker');
    }
  } catch (err) {
    log.error({ err, orderId }, 'Broker submission failed');
    await transitionOrder(orderId, OrderState.SUBMITTED, OrderState.UNKNOWN_AT_BROKER, 'Broker submission error');
  }
}
