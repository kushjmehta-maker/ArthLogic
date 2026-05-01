import Fastify from 'fastify';
import { register } from 'prom-client';

import { createLogger, fastifyTracePlugin } from '@arthlogic/logger';

import { config } from './config.js';

const log = createLogger('strategy-service');

export async function buildApp() {
  const app = Fastify({
    logger: false, // We use our own structured logger
    trustProxy: true,
  });

  // Inject trace context per request
  await app.register(fastifyTracePlugin);

  // ─── Health endpoints ────────────────────────────────────────────────
  app.get('/healthz', async (_req, reply) => {
    return reply.code(200).send({
      status: 'ok',
      service: 'strategy-service',
      version: config.BUILD_SHA,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/readyz', async (_req, reply) => {
    // Phase 1: basic readiness — extended in later phases with DB/Redis checks
    return reply.code(200).send({
      status: 'ok',
      service: 'strategy-service',
      version: config.BUILD_SHA,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  });

  // ─── Metrics (Prometheus) ─────────────────────────────────────────────
  app.get('/metrics', async (_req, reply) => {
    reply.header('Content-Type', register.contentType);
    return reply.send(await register.metrics());
  });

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
