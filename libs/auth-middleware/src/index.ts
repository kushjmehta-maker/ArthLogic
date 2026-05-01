export { fastifyAuthPlugin } from './plugin.js';
export type { AuthPluginOptions } from './plugin.js';
export type { AuthContext } from './types.js';
export { verifyAccessToken } from './verify.js';
export type { AccessTokenPayload } from './verify.js';
// Side-effect: extend Fastify typings
import './types.js';
