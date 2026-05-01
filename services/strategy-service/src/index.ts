import { buildApp } from './app.js';
import { config } from './config.js';
import { createLogger } from '@arthlogic/logger';

const log = createLogger('strategy-service');

async function main() {
  const app = await buildApp();

  const address = await app.listen({ port: config.PORT, host: config.HOST });
  log.info({ address, port: config.PORT }, 'strategy-service ready');

  const shutdown = async (signal: string) => {
    log.info({ signal }, 'shutting down gracefully');
    await app.close();
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((err: unknown) => {
  // eslint-disable-next-line no-console
  console.error('Fatal error during startup', err);
  process.exit(1);
});
