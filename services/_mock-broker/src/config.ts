import { z } from 'zod';
import { loadConfig, HttpServerConfigSchema } from '@arthlogic/config';

const schema = HttpServerConfigSchema.extend({
  ORDER_FILL_DELAY_MS: z.coerce.number().int().nonnegative().default(300),
  ORDER_REJECT_RATE: z.coerce.number().min(0).max(1).default(0),
});

export const config = loadConfig(schema);
export type Config = z.infer<typeof schema>;
