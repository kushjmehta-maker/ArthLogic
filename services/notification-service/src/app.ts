import Fastify from 'fastify';
import { register } from 'prom-client';

import { createLogger, fastifyTracePlugin } from '@arthlogic/logger';
import { fastifyAuthPlugin } from '@arthlogic/auth-middleware';

import { config } from './config.js';
import { pool } from './db/pool.js';
import { notificationRoutes } from './routes/notifications.js';

const log = createLogger('notification-service');

export async function initConnections(): Promise<void> {
  await pool.query('SELECT 1');
  log.info('DB connected');
}

export async function closeConnections(): Promise<void> {
  await pool.end();
}

export async function buildApp() {
  const app = Fastify({
    logger: false,
    trustProxy: true,
  });

  await app.register(fastifyTracePlugin);
  await app.register(fastifyAuthPlugin, { publicKey: config.JWT_PUBLIC_KEY });

  app.get('/healthz', async () => ({
    status: 'ok',
    service: 'notification-service',
    version: config.BUILD_SHA,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  }));

  app.get('/readyz', async () => {
    await pool.query('SELECT 1');
    return { status: 'ready' };
  });

  app.get('/metrics', async (_req, reply) => {
    reply.header('Content-Type', register.contentType);
    return reply.send(await register.metrics());
  });

  await app.register(notificationRoutes);

  app.setErrorHandler((error, request, reply) => {
    log.error({ err: error, url: request.url, method: request.method }, 'Unhandled error');
    const statusCode = error.statusCode ?? 500;
    return reply.code(statusCode).send({
      error: {
        code: error.code ?? 'INTERNAL_ERROR',
        message: statusCode >= 500 ? 'Internal server error' : error.message,
      },
    });
  });

  return app;
}
