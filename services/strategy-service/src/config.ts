import { z } from 'zod';
import { loadConfig, HttpServerConfigSchema, PostgresConfigSchema, KafkaConfigSchema } from '@arthlogic/config';

const schema = HttpServerConfigSchema.merge(PostgresConfigSchema).merge(KafkaConfigSchema);

export const config = loadConfig(schema);
export type Config = z.infer<typeof schema>;
