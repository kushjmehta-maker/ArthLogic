import { randomUUID } from 'crypto';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';

import { traceStorage } from './trace-context.js';
import type { TraceContext } from './trace-context.js';

declare module 'fastify' {
  interface FastifyRequest {
    traceContext: TraceContext;
  }
}

/**
 * Fastify plugin that extracts or generates a trace ID per request,
 * stores it in AsyncLocalStorage, and exposes it on the request object.
 * Also adds `x-trace-id` to response headers.
 */
const tracePlugin: FastifyPluginAsync = async (fastify) => {
  fastify.addHook('onRequest', async (request: FastifyRequest, _reply) => {
    const traceId =
      (request.headers['x-trace-id'] as string | undefined) ??
      (request.headers['traceparent'] as string | undefined)?.split('-')[1] ??
      randomUUID();

    const requestId = (request.headers['x-request-id'] as string | undefined) ?? randomUUID();

    const ctx: TraceContext = { traceId, requestId };
    request.traceContext = ctx;

    // Run the rest of the request in the trace context
    // NOTE: Fastify's async hooks do not have a natural "run" wrapper,
    // so we store and rely on pino mixin to pick it up via the ALS.
    traceStorage.enterWith(ctx);
  });

  fastify.addHook('onSend', async (request, reply) => {
    const ctx = request.traceContext;
    if (ctx?.traceId) {
      void reply.header('x-trace-id', ctx.traceId);
    }
  });
};

// NOTE: fp (fastify-plugin) is needed to allow the plugin to access the
// same scope as the parent; otherwise Fastify encapsulates it.
export const fastifyTracePlugin = fp(tracePlugin, {
  name: 'arthlogic-trace',
  fastify: '>=4.0.0',
});
