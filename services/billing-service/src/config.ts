import { z } from 'zod';
import { loadConfig, HttpServerConfigSchema, PostgresConfigSchema, KafkaConfigSchema } from '@arthlogic/config';
const schema = HttpServerConfigSchema.merge(PostgresConfigSchema).merge(KafkaConfigSchema)
  .extend({ JWT_PUBLIC_KEY: z.string().min(1), KAFKA_CLIENT_ID: z.string().default('billing-service'), RAZORPAY_KEY_ID: z.string().min(1), RAZORPAY_KEY_SECRET: z.string().min(1), RAZORPAY_WEBHOOK_SECRET: z.string().min(1), GST_NUMBER: z.string().default(''), COMPANY_NAME: z.string().default('Arthlogic Technologies Pvt Ltd') });
export const config = loadConfig(schema);
export type Config = z.infer<typeof schema>;
