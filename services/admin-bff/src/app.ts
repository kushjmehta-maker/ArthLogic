import Fastify from 'fastify';
import { register } from 'prom-client';
import { createLogger, fastifyTracePlugin } from '@arthlogic/logger';
import { fastifyAuthPlugin } from '@arthlogic/auth-middleware';
import { config } from './config.js';
import { pool } from './db/pool.js';
import { adminRoutes } from './routes/admin.js';

const log = createLogger('admin-bff');

export async function initConnections(): Promise<void> {
  await pool.query('SELECT 1');
  log.info('DB connected');
}

export async function closeConnections(): Promise<void> {
  await pool.end();
}

export async function buildApp() {
  const app = Fastify({ logger: false, trustProxy: true });

  await app.register(fastifyTracePlugin);
  await app.register(fastifyAuthPlugin, { publicKey: config.JWT_PUBLIC_KEY });

  app.get('/healthz', async () => ({ status: 'ok', service: 'admin-bff' }));
  app.get('/readyz', async () => { await pool.query('SELECT 1'); return { status: 'ready' }; });
  app.get('/metrics', async (_req, reply) => {
    reply.header('Content-Type', register.contentType);
    return reply.send(await register.metrics());
  });

  await app.register(adminRoutes);

  app.setErrorHandler((error, request, reply) => {
    log.error({ err: error, url: request.url }, 'Unhandled error');
    const statusCode = error.statusCode ?? 500;
    return reply.code(statusCode).send({
      error: { code: error.code ?? 'INTERNAL_ERROR', message: statusCode >= 500 ? 'Internal server error' : error.message },
    });
  });

  return app;
}
