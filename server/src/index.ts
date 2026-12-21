import { createApp } from './app.js';
import { env } from './config/env.js';
import { closePool } from './db/pool.js';
import { registerAllTools } from './tools/index.js';
import { initVectorStore } from './rag/vectorStore.js';
import { initSessionStore } from './agent/memory.js';
import { createLogger } from './utils/logger.js';
import { getErrorMessage } from './utils/errors.js';

const log = createLogger('server');

/** How long in-flight replies get to finish. Must stay below fly.toml's kill_timeout. */
const SHUTDOWN_GRACE_MS = 20_000;

async function start() {
  log.info('Initializing database schema');
  await Promise.all([initVectorStore(), initSessionStore()]);

  log.info('Registering tools');
  registerAllTools();

  const server = createApp().listen(env.PORT, () => {
    log.info('Server listening', { port: env.PORT, corsOrigin: env.FRONTEND_URL });
  });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    log.info('Shutdown signal received', { signal });

    // Let active SSE replies finish before the pool they write to goes away.
    const deadline = setTimeout(() => server.closeAllConnections(), SHUTDOWN_GRACE_MS);
    await new Promise<void>((resolve) => server.close(() => resolve()));
    clearTimeout(deadline);
    log.info('HTTP server closed');

    try {
      await closePool();
      log.info('Database pool closed');
    } catch (err) {
      log.warn('Database pool did not close cleanly', { error: getErrorMessage(err) });
    }
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

start().catch((err) => {
  log.error('Fatal error during startup', { error: getErrorMessage(err) });
  process.exit(1);
});
