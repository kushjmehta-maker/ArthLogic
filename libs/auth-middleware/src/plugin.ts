import fp from 'fastify-plugin';
import type { FastifyPluginAsync, FastifyRequest, FastifyReply } from 'fastify';
import { verifyAccessToken } from './verify.js';

export interface AuthPluginOptions {
  publicKey: string;
  /** Roles that are allowed; if empty, any authenticated user passes */
  allowedRoles?: string[];
}

const authPlugin: FastifyPluginAsync<AuthPluginOptions> = async (app, opts) => {
  // Decorate request with auth context placeholder
  app.decorateRequest('auth', null);

  // requireAuth preHandler — attach to individual routes
  app.decorate(
    'requireAuth',
    async (req: FastifyRequest, reply: FastifyReply): Promise<void> => {
      const header = req.headers.authorization;
      // Also accept x-forwarded-access-token header (set by api-gateway after verification)
      const forwardedToken = req.headers['x-access-token'] as string | undefined;
      const rawToken = header?.startsWith('Bearer ') ? header.slice(7) : forwardedToken;

      if (!rawToken) {
        await reply.code(401).send({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } });
        return;
      }

      try {
        const payload = verifyAccessToken(rawToken, opts.publicKey);
        req.auth = {
          userId: payload.sub,
          email: payload.email,
          role: payload.role,
          sessionId: payload.sessionId,
        };

        if (opts.allowedRoles?.length && !opts.allowedRoles.includes(payload.role)) {
          await reply.code(403).send({ error: { code: 'FORBIDDEN', message: 'Insufficient permissions' } });
          return;
        }
      } catch {
        await reply.code(401).send({ error: { code: 'INVALID_TOKEN', message: 'Invalid or expired token' } });
      }
    },
  );
};

export const fastifyAuthPlugin = fp(authPlugin, {
  name: 'arthlogic-auth',
  fastify: '4.x',
});
