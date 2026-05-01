import { z } from 'zod';
import { loadConfig, HttpServerConfigSchema, PostgresConfigSchema, RedisConfigSchema, KafkaConfigSchema } from '@arthlogic/config';

const schema = HttpServerConfigSchema
  .merge(PostgresConfigSchema).merge(RedisConfigSchema).merge(KafkaConfigSchema)
  .extend({
    JWT_PUBLIC_KEY: z.string().min(1),
    KAFKA_CLIENT_ID: z.string().default('broker-service'),
    TOKEN_ENCRYPTION_KEY: z.string().min(32),  // 32-byte hex key for AES-256
    ZERODHA_API_KEY: z.string().default(''),
    ZERODHA_API_SECRET: z.string().default(''),
  });

export const config = loadConfig(schema);
export type Config = z.infer<typeof schema>;
