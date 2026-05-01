import { z } from 'zod';
import { loadConfig, HttpServerConfigSchema, PostgresConfigSchema } from '@arthlogic/config';

const schema = HttpServerConfigSchema.merge(PostgresConfigSchema).extend({
  JWT_PUBLIC_KEY: z.string().min(1),
  // downstream service URLs for proxying
  AUTH_SERVICE_URL:      z.string().url().default('http://auth-service:3001'),
  USER_SERVICE_URL:      z.string().url().default('http://user-service:3002'),
  ORDER_SERVICE_URL:     z.string().url().default('http://order-service:3004'),
  RISK_SERVICE_URL:      z.string().url().default('http://risk-service:3005'),
  BILLING_SERVICE_URL:   z.string().url().default('http://billing-service:3008'),
});

export const config = loadConfig(schema);
export type Config = z.infer<typeof schema>;
