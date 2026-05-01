import { z } from 'zod';
import {
  loadConfig,
  HttpServerConfigSchema,
  PostgresConfigSchema,
  RedisConfigSchema,
  KafkaConfigSchema,
} from '@arthlogic/config';

const schema = HttpServerConfigSchema
  .merge(PostgresConfigSchema)
  .merge(RedisConfigSchema)
  .merge(KafkaConfigSchema)
  .extend({
    JWT_PUBLIC_KEY: z.string().min(1),
    KAFKA_CLIENT_ID: z.string().default('risk-service'),
    KAFKA_CONSUMER_GROUP: z.string().default('risk-service-cg'),
    COMPLIANCE_POSTURE: z.enum(['tech_only', 'ra', 'ria']).default('tech_only'),
  });

export const config = loadConfig(schema);
export type Config = z.infer<typeof schema>;
