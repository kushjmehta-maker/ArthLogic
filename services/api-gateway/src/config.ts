import { z } from 'zod';
import { loadConfig, HttpServerConfigSchema, RedisConfigSchema } from '@arthlogic/config';

const schema = HttpServerConfigSchema.merge(RedisConfigSchema).extend({
  JWT_PUBLIC_KEY: z.string().min(1),
  AUTH_SERVICE_URL: z.string().url().default('http://localhost:3001'),
  USER_SERVICE_URL: z.string().url().default('http://localhost:3002'),
  STRATEGY_SERVICE_URL: z.string().url().default('http://localhost:3003'),
  RISK_SERVICE_URL: z.string().url().default('http://localhost:3004'),
  ORDER_SERVICE_URL: z.string().url().default('http://localhost:3005'),
  BROKER_SERVICE_URL: z.string().url().default('http://localhost:3006'),
  PORTFOLIO_SERVICE_URL: z.string().url().default('http://localhost:3007'),
  NOTIFICATION_SERVICE_URL: z.string().url().default('http://localhost:3008'),
  BILLING_SERVICE_URL: z.string().url().default('http://localhost:3009'),
});

export const config = loadConfig(schema);
export type Config = z.infer<typeof schema>;
