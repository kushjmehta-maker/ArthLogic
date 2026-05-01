import Fastify from 'fastify';
import { register } from 'prom-client';
import { createLogger, fastifyTracePlugin } from '@arthlogic/logger';
import { fastifyAuthPlugin } from '@arthlogic/auth-middleware';
import { config } from './config.js';
import { pool, checkDb } from './db/pool.js';
import { connectRedis, redis, checkRedis } from './db/redis.js';
import { riskRoutes } from './routes/risk.js';

const log = createLogger('risk-service');

export async function buildApp() {
  const app = Fastify({ logger: false, trustProxy: true });

  await app.register(fastifyTracePlugin);
  await app.register(fastifyAuthPlugin, { publicKey: config.JWT_PUBLIC_KEY });

  app.get('/healthz', async (_req, reply) =>
    reply.code(200).send({
      status: 'ok', service: 'risk-service',
      version: config.BUILD_SHA, uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    }),
  );

  app.get('/readyz', async (_req, reply) => {
    try {
      await Promise.all([checkDb(), checkRedis()]);
      return reply.code(200).send({ status: 'ok', service: 'risk-service', checks: { db: 'ok', redis: 'ok' } });
    } catch {
      return reply.code(503).send({ status: 'error', service: 'risk-service' });
    }
  });

  app.get('/metrics', async (_req, reply) => {
    reply.header('Content-Type', register.contentType);
    return reply.send(await register.metrics());
  });

  await app.register(riskRoutes);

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
  await checkDb();
  log.info('Postgres connected');
}

export async function closeConnections(): Promise<void> {
  await Promise.allSettled([pool.end(), redis.quit()]);
}
