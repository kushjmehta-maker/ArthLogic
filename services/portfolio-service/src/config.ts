import { z } from 'zod';
import { loadConfig, HttpServerConfigSchema, PostgresConfigSchema, RedisConfigSchema, KafkaConfigSchema } from '@arthlogic/config';
const schema = HttpServerConfigSchema.merge(PostgresConfigSchema).merge(RedisConfigSchema).merge(KafkaConfigSchema)
  .extend({ JWT_PUBLIC_KEY: z.string().min(1), KAFKA_CLIENT_ID: z.string().default('portfolio-service'), KAFKA_CONSUMER_GROUP: z.string().default('portfolio-service-cg') });
export const config = loadConfig(schema);
export type Config = z.infer<typeof schema>;
