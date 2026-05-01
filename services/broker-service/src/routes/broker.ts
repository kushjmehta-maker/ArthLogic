import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { createLogger } from '@arthlogic/logger';
import { ZerodhaAdapter } from '@arthlogic/broker-adapter';
import type { BrokerAdapter } from '@arthlogic/broker-adapter';
import { pool } from '../db/pool.js';
import { encryptToken, decryptToken } from '../token-crypto.js';
import { config } from '../config.js';

const log = createLogger('broker-service');

const PlaceOrderBody = z.object({
  arthlogicOrderId: z.string().uuid(),
  userId: z.string().uuid(),
  broker: z.string(),
  exchange: z.string(),
  tradingSymbol: z.string(),
  side: z.enum(['BUY', 'SELL']),
  product: z.enum(['CNC', 'MIS', 'NRML']),
  orderType: z.enum(['MARKET', 'LIMIT', 'SL', 'SL-M']),
  quantity: z.number().int().positive(),
  price: z.string().optional(),
  triggerPrice: z.string().optional(),
  tag: z.string().optional(),
});

function getAdapter(broker: string): BrokerAdapter {
  if (broker.toUpperCase() === 'ZERODHA') {
    return new ZerodhaAdapter({ apiKey: config.ZERODHA_API_KEY, apiSecret: config.ZERODHA_API_SECRET });
  }
  throw new Error(`Unsupported broker: ${broker}`);
}

async function getToken(userId: string, broker: string): Promise<string> {
  const row = await pool.query<{ access_token_encrypted: string }>(
    `SELECT access_token_encrypted FROM broker_tokens
     WHERE user_id = $1 AND broker = $2 AND expires_at > NOW() AND revoked_at IS NULL
     ORDER BY created_at DESC LIMIT 1`,
    [userId, broker.toUpperCase()],
  );
  if (!row.rowCount) throw new Error(`No valid token for user ${userId} broker ${broker}`);
  return decryptToken(row.rows[0].access_token_encrypted, config.TOKEN_ENCRYPTION_KEY);
}

export async function brokerRoutes(app: FastifyInstance) {

  // GET /broker/oauth/:broker/login — initiate OAuth
  app.get('/broker/oauth/:broker/login', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { broker } = req.params as { broker: string };
    if (broker.toUpperCase() === 'ZERODHA') {
      const loginUrl = `https://kite.trade/connect/login?api_key=${config.ZERODHA_API_KEY}&v=3`;
      return reply.redirect(loginUrl);
    }
    return reply.code(400).send({ error: { code: 'UNSUPPORTED_BROKER', message: `Broker ${broker} not supported` } });
  });

  // GET /broker/oauth/:broker/callback — exchange request_token for access_token
  app.get('/broker/oauth/:broker/callback', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { broker } = req.params as { broker: string };
    const { request_token: requestToken } = req.query as { request_token?: string };
    if (!requestToken) {
      return reply.code(400).send({ error: { code: 'MISSING_TOKEN', message: 'request_token required' } });
    }
    const { userId } = req.auth;

    const adapter = getAdapter(broker);
    const token = await adapter.getSessionToken(requestToken);
    const encryptedToken = encryptToken(token.accessToken, config.TOKEN_ENCRYPTION_KEY);

    await pool.query(
      `INSERT INTO broker_tokens (user_id, broker, access_token_encrypted, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [userId, broker.toUpperCase(), encryptedToken, token.expiresAt],
    );

    log.info({ userId, broker }, 'Broker token obtained');
    return reply.code(200).send({ message: 'Broker connected', broker: broker.toUpperCase() });
  });

  // POST /broker/orders — called from order-service
  app.post('/broker/orders', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const body = PlaceOrderBody.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: body.error.message } });
    }
    const d = body.data;

    let accessToken: string;
    try {
      accessToken = await getToken(d.userId, d.broker);
    } catch (err) {
      log.error({ err, userId: d.userId, broker: d.broker }, 'No broker token available');
      return reply.code(424).send({ error: { code: 'NO_BROKER_TOKEN', message: 'No active broker session. Please re-connect.' } });
    }

    const adapter = getAdapter(d.broker);
    const result = await adapter.placeOrder(
      {
        arthlogicOrderId: d.arthlogicOrderId,
        userId: d.userId,
        exchange: d.exchange,
        tradingSymbol: d.tradingSymbol,
        side: d.side,
        product: d.product,
        orderType: d.orderType,
        quantity: d.quantity,
        price: d.price ? Number(BigInt(d.price)) / 100 : undefined,
        triggerPrice: d.triggerPrice ? Number(BigInt(d.triggerPrice)) / 100 : undefined,
        tag: d.tag,
      },
      accessToken,
    );

    return reply.code(200).send(result);
  });

  // DELETE /broker/orders/:brokerId
  app.delete('/broker/orders/:brokerId', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { brokerId } = req.params as { brokerId: string };
    const { broker } = req.query as { broker?: string };
    if (!broker) return reply.code(400).send({ error: { code: 'MISSING_BROKER', message: 'broker query param required' } });

    const { userId } = req.auth;
    const accessToken = await getToken(userId, broker);
    const adapter = getAdapter(broker);
    await adapter.cancelOrder(brokerId, accessToken);
    return reply.code(200).send({ message: 'Order cancelled' });
  });

  // GET /broker/margins
  app.get('/broker/margins', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { broker } = req.query as { broker?: string };
    if (!broker) return reply.code(400).send({ error: { code: 'MISSING_BROKER', message: 'broker query param required' } });
    const { userId } = req.auth;
    const accessToken = await getToken(userId, broker);
    const adapter = getAdapter(broker);
    const margins = await adapter.getMargin(accessToken);
    return reply.code(200).send(margins);
  });

  // GET /broker/positions
  app.get('/broker/positions', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { broker } = req.query as { broker?: string };
    if (!broker) return reply.code(400).send({ error: { code: 'MISSING_BROKER', message: 'broker query param required' } });
    const { userId } = req.auth;
    const accessToken = await getToken(userId, broker);
    const adapter = getAdapter(broker);
    const positions = await adapter.getPositions(accessToken);
    return reply.code(200).send({ positions });
  });

  // GET /broker/holdings
  app.get('/broker/holdings', {
    preHandler: [app.requireAuth],
  }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { broker } = req.query as { broker?: string };
    if (!broker) return reply.code(400).send({ error: { code: 'MISSING_BROKER', message: 'broker query param required' } });
    const { userId } = req.auth;
    const accessToken = await getToken(userId, broker);
    const adapter = getAdapter(broker);
    const holdings = await adapter.getHoldings(accessToken);
    return reply.code(200).send({ holdings });
  });
}
