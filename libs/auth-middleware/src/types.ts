export interface AuthContext {
  userId: string;
  email: string;
  role: string;
  sessionId: string;
}

// Extend Fastify request type
declare module 'fastify' {
  interface FastifyRequest {
    auth: AuthContext;
  }
}
