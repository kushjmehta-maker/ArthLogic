import Fastify from 'fastify';
import httpProxy from '@fastify/http-proxy';
import rateLimit from '@fastify/rate-limit';
import { register } from 'prom-client';

import { createLogger, fastifyTracePlugin } from '@arthlogic/logger';
import { fastifyAuthPlugin, verifyAccessToken } from '@arthlogic/auth-middleware';
import { config } from './config.js';

const log = createLogger('api-gateway');

// Routes that do NOT require a valid access token
const PUBLIC_PREFIXES = [
  '/auth/signup',
  '/auth/verify-email',
  '/auth/verify-phone',
  '/auth/login',
  '/auth/refresh',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/healthz',
  '/readyz',
  '/metrics',
];

function isPublicPath(path: string): boolean {
  return PUBLIC_PREFIXES.some((p) => path === p || path.startsWith(p + '/') || path.startsWith(p + '?'));
}

export async function buildApp() {
  const app = Fastify({ logger: false, trustProxy: true });

  await app.register(fastifyTracePlugin);
  await app.register(fastifyAuthPlugin, { publicKey: config.JWT_PUBLIC_KEY });

  // ─── Global rate limit ─────────────────────────────────────────────────
  await app.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
    errorResponseBuilder: (_req, context) => ({
      error: { code: 'RATE_LIMITED', message: `Rate limit exceeded. Retry after ${context.after}` },
    }),
  });

  // ─── JWT enforcement hook (all routes except public paths) ────────────
  app.addHook('onRequest', async (request, reply) => {
    if (isPublicPath(request.url)) return;

    const auth = request.headers.authorization;
    if (!auth?.startsWith('Bearer ')) {
      await reply.code(401).send({ error: { code: 'UNAUTHORIZED', message: 'Bearer token required' } });
      return;
    }

    try {
      const payload = verifyAccessToken(auth.slice(7), config.JWT_PUBLIC_KEY);
      // Forward user context to upstream services
      request.headers['x-user-id'] = payload.sub;
      request.headers['x-user-email'] = payload.email;
      request.headers['x-user-role'] = payload.role;
      request.headers['x-session-id'] = payload.sessionId;
    } catch {
      await reply.code(401).send({ error: { code: 'INVALID_TOKEN', message: 'Invalid or expired token' } });
    }
  });

  // ─── Service proxies ──────────────────────────────────────────────────
  const routes: Array<{ prefix: string; upstream: string }> = [
    { prefix: '/auth', upstream: config.AUTH_SERVICE_URL },
    { prefix: '/users', upstream: config.USER_SERVICE_URL },
    { prefix: '/strategies', upstream: config.STRATEGY_SERVICE_URL },
    { prefix: '/risk', upstream: config.RISK_SERVICE_URL },
    { prefix: '/orders', upstream: config.ORDER_SERVICE_URL },
    { prefix: '/broker', upstream: config.BROKER_SERVICE_URL },
    { prefix: '/portfolio', upstream: config.PORTFOLIO_SERVICE_URL },
    { prefix: '/notifications', upstream: config.NOTIFICATION_SERVICE_URL },
    { prefix: '/billing', upstream: config.BILLING_SERVICE_URL },
  ];

  for (const route of routes) {
    await app.register(httpProxy, {
      upstream: route.upstream,
      prefix: route.prefix,
      rewritePrefix: route.prefix,
      http2: false,
    });
    log.info({ prefix: route.prefix, upstream: route.upstream }, 'Proxy route registered');
  }

  // ─── Health + Metrics ─────────────────────────────────────────────────
  app.get('/healthz', async (_req, reply) =>
    reply.code(200).send({
      status: 'ok', service: 'api-gateway',
      version: config.BUILD_SHA, uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    }),
  );

  app.get('/readyz', async (_req, reply) =>
    reply.code(200).send({
      status: 'ok', service: 'api-gateway',
      version: config.BUILD_SHA, uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    }),
  );

  app.get('/metrics', async (_req, reply) => {
    reply.header('Content-Type', register.contentType);
    return reply.send(await register.metrics());
  });

  // ─── Error handler ─────────────────────────────────────────────────────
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
