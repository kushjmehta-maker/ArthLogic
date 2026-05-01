import { z } from 'zod';
import {
  loadConfig, HttpServerConfigSchema, PostgresConfigSchema,
  RedisConfigSchema, KafkaConfigSchema,
} from '@arthlogic/config';

const schema = HttpServerConfigSchema
  .merge(PostgresConfigSchema)
  .merge(RedisConfigSchema)
  .merge(KafkaConfigSchema)
  .extend({
    JWT_PUBLIC_KEY: z.string().min(1),
    KAFKA_CLIENT_ID: z.string().default('order-service'),
    KAFKA_CONSUMER_GROUP: z.string().default('order-service-cg'),
    RISK_SERVICE_URL: z.string().url().default('http://localhost:3004'),
    BROKER_SERVICE_URL: z.string().url().default('http://localhost:3006'),
    RECONCILIATION_INTERVAL_MS: z.coerce.number().int().positive().default(60000),
  });

export const config = loadConfig(schema);
export type Config = z.infer<typeof schema>;
