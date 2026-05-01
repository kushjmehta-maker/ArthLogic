import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import { register } from 'prom-client';
import { createLogger, fastifyTracePlugin } from '@arthlogic/logger';
import { config } from './config.js';
import { pool, checkDb } from './db/pool.js';
import { connectRedis, redis, checkRedis } from './db/redis.js';
import { authRoutes } from './routes/auth.js';

const log = createLogger('auth-service');

export async function buildApp() {
  const app = Fastify({
    logger: false,
    trustProxy: true,
  });

  // Trace context per request
  await app.register(fastifyTracePlugin);

  // Cookie support (for HttpOnly refresh token)
  await app.register(cookie, { secret: 'arthlogic-cookie-secret', parseOptions: {} });

  // ─── Health endpoints ────────────────────────────────────────────────
  app.get('/healthz', async (_req, reply) => {
    return reply.code(200).send({
      status: 'ok',
      service: 'auth-service',
      version: config.BUILD_SHA,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/readyz', async (_req, reply) => {
    try {
      await Promise.all([checkDb(), checkRedis()]);
      return reply.code(200).send({
        status: 'ok',
        service: 'auth-service',
        version: config.BUILD_SHA,
        checks: { db: 'ok', redis: 'ok' },
      });
    } catch (err) {
      log.error({ err }, 'Readiness check failed');
      return reply.code(503).send({ status: 'error', service: 'auth-service' });
    }
  });

  // ─── Metrics (Prometheus) ─────────────────────────────────────────────
  app.get('/metrics', async (_req, reply) => {
    reply.header('Content-Type', register.contentType);
    return reply.send(await register.metrics());
  });

  // ─── Auth routes ──────────────────────────────────────────────────────
  await app.register(authRoutes);

  // ─── Error handler ────────────────────────────────────────────────────
  app.setErrorHandler((error, request, reply) => {
    log.error({ err: error, url: request.url, method: request.method }, 'Unhandled error');
    const statusCode = error.statusCode ?? 500;
    return reply.code(statusCode).send({
      error: {
        code: error.code ?? 'INTERNAL_ERROR',
        message: statusCode >= 500 ? 'Internal server error' : error.message,
        traceId: request.traceContext?.traceId,
      },
    });
  });

  return app;
}

export async function initConnections(): Promise<void> {
  await connectRedis();
  log.info('Redis connected');
  // Pool connects lazily; verify on first query
  await checkDb();
  log.info('Postgres connected');
}

export async function closeConnections(): Promise<void> {
  await Promise.allSettled([pool.end(), redis.quit()]);
}
