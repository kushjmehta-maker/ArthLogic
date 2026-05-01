import { randomUUID } from 'crypto';
import Fastify from 'fastify';
import { register } from 'prom-client';

import { createLogger, fastifyTracePlugin } from '@arthlogic/logger';

import { config } from './config.js';

const log = createLogger('mock-broker');

// In-memory order store for the mock
const orders = new Map<string, Record<string, unknown>>();

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function buildApp() {
  const app = Fastify({ logger: false, trustProxy: true });

  await app.register(fastifyTracePlugin);

  // ─── Kite Connect compatible endpoints ────────────────────────────────

  // Place order
  app.post('/orders/regular', async (request, reply) => {
    await delay(config.ORDER_FILL_DELAY_MS);

    // Configurable rejection rate via header or config
    const shouldReject = Math.random() < config.ORDER_REJECT_RATE;
    if (shouldReject) {
      return reply.code(400).send({
        status: 'error',
        error_type: 'InputException',
        message: 'Simulated rejection: insufficient margin',
      });
    }

    const orderId = `MOCK${Date.now()}`;
    const body = request.body as Record<string, unknown>;
    const order = {
      order_id: orderId,
      status: 'COMPLETE',
      tradingsymbol: body['tradingsymbol'],
      quantity: body['quantity'],
      filled_quantity: body['quantity'],
      average_price: body['price'] ?? 100.0,
      placed_at: new Date().toISOString(),
    };

    orders.set(orderId, order);
    log.info({ orderId, tradingsymbol: body['tradingsymbol'] }, 'mock order placed');

    return reply.code(200).send({ status: 'success', data: { order_id: orderId } });
  });

  // Get order
  app.get('/orders/:orderId', async (request, reply) => {
    const { orderId } = request.params as { orderId: string };
    const order = orders.get(orderId);
    if (!order) {
      return reply.code(404).send({ status: 'error', message: 'Order not found' });
    }
    return reply.send({ status: 'success', data: order });
  });

  // Get margins
  app.get('/user/margins', async (_req, reply) => {
    return reply.send({
      status: 'success',
      data: {
        equity: {
          enabled: true,
          net: 1000000,
          available: { live_balance: 1000000, opening_balance: 1000000 },
          utilised: { debits: 0 },
        },
      },
    });
  });

  // Get positions
  app.get('/portfolio/positions', async (_req, reply) => {
    return reply.send({ status: 'success', data: { day: [], net: [] } });
  });

  // Get holdings
  app.get('/portfolio/holdings', async (_req, reply) => {
    return reply.send({ status: 'success', data: [] });
  });

  // OAuth session token (mock)
  app.post('/session/token', async (_req, reply) => {
    return reply.send({
      status: 'success',
      data: {
        access_token: `mock_access_${randomUUID()}`,
        user_id: 'MOCK001',
        user_name: 'Mock User',
        email: 'mock@test.com',
        login_time: new Date().toISOString(),
      },
    });
  });

  // ─── Health ─────────────────────────────────────────────────────────
  app.get('/healthz', async (_req, reply) => {
    return reply.code(200).send({
      status: 'ok',
      service: 'mock-broker',
      version: config.BUILD_SHA,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/readyz', async (_req, reply) => {
    return reply.code(200).send({
      status: 'ok',
      service: 'mock-broker',
      version: config.BUILD_SHA,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/metrics', async (_req, reply) => {
    reply.header('Content-Type', register.contentType);
    return reply.send(await register.metrics());
  });

  app.setErrorHandler((error, request, reply) => {
    log.error({ err: error, url: request.url }, 'error');
    return reply.code(error.statusCode ?? 500).send({
      error: { code: 'ERROR', message: error.message },
    });
  });

  return app;
}
