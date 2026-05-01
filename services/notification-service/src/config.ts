import { z } from 'zod';
import { loadConfig, HttpServerConfigSchema, PostgresConfigSchema, KafkaConfigSchema } from '@arthlogic/config';
const schema = HttpServerConfigSchema.merge(PostgresConfigSchema).merge(KafkaConfigSchema)
  .extend({ JWT_PUBLIC_KEY: z.string().min(1), KAFKA_CLIENT_ID: z.string().default('notification-service'), KAFKA_CONSUMER_GROUP: z.string().default('notification-service-cg'), SMTP_HOST: z.string().default('localhost'), SMTP_PORT: z.coerce.number().default(1025), SMTP_USER: z.string().default(''), SMTP_PASS: z.string().default(''), SMTP_FROM: z.string().default('noreply@arthlogic.in') });
export const config = loadConfig(schema);
export type Config = z.infer<typeof schema>;
