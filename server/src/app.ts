import express, { type Express } from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { chatRouter } from './routes/chat.js';

/** Builds the HTTP app without starting it, so tests can mount it directly. */
export function createApp(): Express {
  const app = express();

  app.use(cors({ origin: env.FRONTEND_URL, exposedHeaders: ['X-Session-Id'] }));
  app.use(express.json({ limit: '32kb' }));

  app.use('/api/chat', chatRouter);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', env: env.NODE_ENV });
  });

  return app;
}
