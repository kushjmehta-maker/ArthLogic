import { z } from 'zod';

/**
 * Loads and validates environment variables against a Zod schema.
 *
 * Exits the process with a clear error message on the first failure.
 * This is intentional: a service with invalid config must not start.
 *
 * Usage:
 *   const config = loadConfig(MyServiceEnvSchema);
 */
export function loadConfig<T extends z.ZodTypeAny>(
  schema: T,
  env: NodeJS.ProcessEnv = process.env,
): z.infer<T> {
  const result = schema.safeParse(env);

  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  [${i.path.join('.')}] ${i.message}`)
      .join('\n');

    // eslint-disable-next-line no-console
    console.error(`\n❌ Config validation failed:\n${issues}\n`);
    process.exit(1);
  }

  return result.data as z.infer<T>;
}
