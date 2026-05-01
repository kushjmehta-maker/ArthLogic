import Fastify from 'fastify';
import { register } from 'prom-client';
import { createLogger, fastifyTracePlugin } from '@arthlogic/logger';
import { fastifyAuthPlugin } from '@arthlogic/auth-middleware';
import { config } from './config.js';
import { pool, checkDb } from './db/pool.js';
import { userRoutes } from './routes/user.js';

const log = createLogger('user-service');

export async function buildApp() {
  const app = Fastify({ logger: false, trustProxy: true });

  await app.register(fastifyTracePlugin);
  await app.register(fastifyAuthPlugin, { publicKey: config.JWT_PUBLIC_KEY });

  // ─── Health endpoints ──────────────────────────────────────────────────
  app.get('/healthz', async (_req, reply) =>
    reply.code(200).send({
      status: 'ok', service: 'user-service',
      version: config.BUILD_SHA, uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    }),
  );

  app.get('/readyz', async (_req, reply) => {
    try {
      await checkDb();
      return reply.code(200).send({ status: 'ok', service: 'user-service', checks: { db: 'ok' } });
    } catch {
      return reply.code(503).send({ status: 'error', service: 'user-service' });
    }
  });

  app.get('/metrics', async (_req, reply) => {
    reply.header('Content-Type', register.contentType);
    return reply.send(await register.metrics());
  });

  await app.register(userRoutes);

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
  await checkDb();
  log.info('Postgres connected');
}

export async function closeConnections(): Promise<void> {
  await pool.end();
}
