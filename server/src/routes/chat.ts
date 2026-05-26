import { Router, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { runAgent } from '../agent/agent.js';
import { createSession, getSession } from '../agent/memory.js';
import { createLogger } from '../utils/logger.js';
import type { StreamEvent } from '../types/index.js';

const log = createLogger('chat');

export const chatRouter = Router();

const chatRequestSchema = z.object({
  message: z.string().min(1).max(2000),
  sessionId: z.string().optional(),
  timezone: z.string().optional(),
});

// 20 messages per minute per IP. This is single-user-facing UX; the limiter
// exists to cap accidental/malicious OpenAI cost, not for fairness.
const chatLimiter = rateLimit({
  windowMs: 60_000,
  max: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests. Slow down.' },
});

/**
 * POST /api/chat — accepts a user message, runs the agent loop, streams
 * events back via Server-Sent Events.
 */
chatRouter.post('/', chatLimiter, async (req: Request, res: Response) => {
  const parsed = chatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request', details: parsed.error.flatten() });
    return;
  }
  const { message, sessionId: requestedSessionId, timezone } = parsed.data;

  const existing = requestedSessionId ? await getSession(requestedSessionId) : undefined;
  const session = existing ?? (await createSession());

  // SSE headers via setHeader (not writeHead) so CORS middleware's headers stay attached.
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Session-Id', session.id);
  res.flushHeaders();

  // AbortController plumbed through to OpenAI so we don't keep generating
  // (and burning tokens) after the client hangs up.
  const ac = new AbortController();
  let clientDisconnected = false;
  res.on('close', () => {
    clientDisconnected = true;
    ac.abort();
  });

  const send = (event: StreamEvent) => {
    if (clientDisconnected) return;
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  send({ type: 'session', data: session.id });

  try {
    await runAgent({
      sessionId: session.id,
      userMessage: message,
      onStream: send,
      timezone,
      signal: ac.signal,
    });
  } catch (err) {
    if (clientDisconnected || ac.signal.aborted) return;

    // Full error logged server-side; only a generic message reaches the
    // client. Never leak internal details (DB errors, OpenAI key fragments,
    // stack traces) through the SSE stream.
    log.error('Agent error', {
      sessionId: session.id,
      error: err instanceof Error ? err.message : String(err),
    });
    send({ type: 'error', data: 'Something went wrong on the server. Please try again.' });
  } finally {
    res.end();
  }
});
