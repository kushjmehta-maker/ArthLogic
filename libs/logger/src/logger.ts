import pino from 'pino';

import { maskObjectPII } from './pii-masker.js';
import { getTraceContext } from './trace-context.js';

export interface LoggerOptions {
  /** Service name, e.g. "auth-service" */
  service: string;
  /** Minimum log level; defaults to info in production, debug in dev */
  level?: string;
  /** Disable pretty printing in production (pass false). Defaults to true in dev. */
  pretty?: boolean;
}

export type Logger = pino.Logger;

/**
 * Creates a structured JSON logger for an Arthlogic service.
 *
 * Usage:
 *   const log = createLogger('auth-service');
 *   log.info({ userId }, 'user signed in');
 */
export function createLogger(serviceOrOptions: string | LoggerOptions): Logger {
  const opts: LoggerOptions =
    typeof serviceOrOptions === 'string'
      ? { service: serviceOrOptions }
      : serviceOrOptions;

  const isDev = process.env.NODE_ENV !== 'production';
  const level = opts.level ?? process.env.LOG_LEVEL ?? (isDev ? 'debug' : 'info');
  const pretty = opts.pretty ?? isDev;

  const transport =
    pretty
      ? {
          target: 'pino-pretty',
          options: { colorize: true, translateTime: 'SYS:standard', ignore: 'pid,hostname' },
        }
      : undefined;

  const base = {
    service: opts.service,
    env: process.env.NODE_ENV ?? 'development',
    version: process.env.BUILD_SHA ?? 'local',
  };

  const logger = pino(
    {
      level,
      base,
      transport,
      serializers: {
        // Mask PII in the `err` field
        err: pino.stdSerializers.err,
        req: pino.stdSerializers.req,
        res: pino.stdSerializers.res,
      },
      // Inject trace context from AsyncLocalStorage on every log call
      mixin() {
        const ctx = getTraceContext();
        return maskObjectPII(ctx) as Record<string, unknown>;
      },
      // Redact known high-risk fields at the pino level as an extra safety net
      redact: {
        paths: [
          'password',
          'passwordHash',
          'accessToken',
          'refreshToken',
          'mfaSecret',
          'panHash',
          '*.password',
          '*.accessToken',
          '*.refreshToken',
        ],
        censor: '[REDACTED]',
      },
    },
  );

  return logger;
}

export { maskPII, maskObjectPII } from './pii-masker.js';
export { getTraceContext, runWithTrace, traceStorage } from './trace-context.js';
export type { TraceContext } from './trace-context.js';
