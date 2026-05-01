import { z } from 'zod';

// ─── Shared sub-schemas used by multiple services ────────────────────────────

export const PostgresConfigSchema = z.object({
  POSTGRES_HOST: z.string().min(1),
  POSTGRES_PORT: z.coerce.number().int().positive().default(5432),
  POSTGRES_DB: z.string().min(1),
  POSTGRES_USER: z.string().min(1),
  POSTGRES_PASSWORD: z.string().min(1),
  POSTGRES_SSL: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  POSTGRES_POOL_MIN: z.coerce.number().int().nonnegative().default(2),
  POSTGRES_POOL_MAX: z.coerce.number().int().positive().default(10),
});

export type PostgresConfig = z.infer<typeof PostgresConfigSchema>;

export const RedisConfigSchema = z.object({
  REDIS_URL: z.string().url().default('redis://localhost:6379'),
  REDIS_PASSWORD: z.string().optional(),
  REDIS_TLS: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
});

export type RedisConfig = z.infer<typeof RedisConfigSchema>;

export const KafkaConfigSchema = z.object({
  KAFKA_BROKERS: z
    .string()
    .min(1)
    .transform((v) => v.split(',').map((b) => b.trim()))
    .default('localhost:9092'),
  KAFKA_CLIENT_ID: z.string().min(1),
  KAFKA_SSL: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  KAFKA_SASL_MECHANISM: z.enum(['plain', 'scram-sha-256', 'scram-sha-512']).optional(),
  KAFKA_SASL_USERNAME: z.string().optional(),
  KAFKA_SASL_PASSWORD: z.string().optional(),
});

export type KafkaConfig = z.infer<typeof KafkaConfigSchema>;

export const HttpServerConfigSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  HOST: z.string().default('0.0.0.0'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
  BUILD_SHA: z.string().default('local'),
});

export type HttpServerConfig = z.infer<typeof HttpServerConfigSchema>;

export const ObservabilityConfigSchema = z.object({
  OTEL_SERVICE_NAME: z.string().min(1),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().url().optional(),
  METRICS_ENABLED: z
    .string()
    .transform((v) => v !== 'false')
    .default('true'),
});

export type ObservabilityConfig = z.infer<typeof ObservabilityConfigSchema>;

export const JwtConfigSchema = z.object({
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(600), // 10 min
  JWT_REFRESH_TTL_SECONDS: z.coerce.number().int().positive().default(604800), // 7 days
});

export type JwtConfig = z.infer<typeof JwtConfigSchema>;
