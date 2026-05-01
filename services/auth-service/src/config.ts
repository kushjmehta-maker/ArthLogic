import { z } from 'zod';
import {
  loadConfig,
  HttpServerConfigSchema,
  PostgresConfigSchema,
  RedisConfigSchema,
  KafkaConfigSchema,
} from '@arthlogic/config';

const AuthSchema = HttpServerConfigSchema
  .merge(PostgresConfigSchema)
  .merge(RedisConfigSchema)
  .merge(KafkaConfigSchema)
  .merge(
    z.object({
      // EdDSA PEM keys for JWT signing/verification
      JWT_PRIVATE_KEY: z.string().min(1),
      JWT_PUBLIC_KEY: z.string().min(1),
      JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(600),   // 10 min
      JWT_REFRESH_TTL_SECONDS: z.coerce.number().int().positive().default(604800), // 7 days
      // OTP TTLs
      EMAIL_OTP_TTL_SECONDS: z.coerce.number().int().positive().default(600),   // 10 min
      PHONE_OTP_TTL_SECONDS: z.coerce.number().int().positive().default(300),   // 5 min
      PASSWORD_RESET_TTL_SECONDS: z.coerce.number().int().positive().default(1800), // 30 min
      // Kafka client id override
      KAFKA_CLIENT_ID: z.string().default('auth-service'),
    }),
  );

export const config = loadConfig(AuthSchema);
export type Config = z.infer<typeof AuthSchema>;
