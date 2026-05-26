import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { closePool } from './db/pool.js';
import { chatRouter } from './routes/chat.js';
import { registerAllTools } from './tools/index.js';
import { initVectorStore } from './rag/vectorStore.js';
import { initSessionStore } from './agent/memory.js';
import { createLogger } from './utils/logger.js';

const log = createLogger('server');

async function start() {
  const app = express();

  app.use(
    cors({
      origin: env.FRONTEND_URL,
      credentials: true,
      exposedHeaders: ['X-Session-Id'],
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  log.info('Initializing database schema');
  await Promise.all([initVectorStore(), initSessionStore()]);

  log.info('Registering tools');
  registerAllTools();

  app.use('/api/chat', chatRouter);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', env: env.NODE_ENV });
  });

  const server = app.listen(env.PORT, () => {
    log.info('Server listening', { port: env.PORT, corsOrigin: env.FRONTEND_URL });
  });

  const shutdown = async (signal: string) => {
    log.info('Shutdown signal received', { signal });
    server.close(() => log.info('HTTP server closed'));
    await closePool();
    log.info('Database pool closed');
    process.exit(0);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch((err) => {
  log.error('Fatal error during startup', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
