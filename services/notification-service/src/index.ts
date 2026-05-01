import { buildApp, initConnections, closeConnections } from './app.js';
import { config } from './config.js';
import { createLogger } from '@arthlogic/logger';

const log = createLogger('notification-service');

async function main() {
  await initConnections();
  const app = await buildApp();

  const shutdown = async (signal: string) => {
    log.info({ signal }, 'Shutdown signal received');
    await app.close();
    await closeConnections();
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));

  await app.listen({ port: config.PORT, host: config.HOST });
  log.info({ port: config.PORT, env: config.NODE_ENV }, 'notification-service started');
}

main().catch((err: unknown) => {
  // eslint-disable-next-line no-console
  console.error('Fatal error during startup', err);
  process.exit(1);
});
