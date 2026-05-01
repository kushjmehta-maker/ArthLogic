import { z } from 'zod';
import { loadConfig, HttpServerConfigSchema, PostgresConfigSchema } from '@arthlogic/config';

const schema = HttpServerConfigSchema
  .merge(PostgresConfigSchema)
  .merge(z.object({
    JWT_PUBLIC_KEY: z.string().min(1),
  }));

export const config = loadConfig(schema);
export type Config = z.infer<typeof schema>;
