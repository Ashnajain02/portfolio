import { Router, type Request, type Response } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { z } from 'zod';
import { runAgent } from '../agent/agent.js';
import { createSession, getSession } from '../agent/memory.js';
import { createLogger } from '../utils/logger.js';
import { getErrorMessage } from '../utils/errors.js';
import { isValidTimeZone } from '../utils/time.js';
import type { ChatSession, StreamEvent } from '../types/index.js';

const log = createLogger('chat');

export const chatRouter = Router();

const chatRequestSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  sessionId: z.string().max(100).optional(),
  // An unknown zone isn't worth refusing the question over; fall back to UTC.
  timezone: z
    .string()
    .max(100)
    .optional()
    .transform((tz) => (tz && isValidTimeZone(tz) ? tz : undefined)),
});

/**
 * The visitor's address. Behind Fly, every request reaches Express from Fly's
 * proxy, which puts the real address in Fly-Client-IP and overwrites any value
 * the visitor sent. Elsewhere that header could be forged, so it's ignored.
 */
export function clientKey(req: Request): string {
  const flyIp = process.env.FLY_APP_NAME ? req.get('fly-client-ip') : undefined;
  return ipKeyGenerator(flyIp ?? req.ip ?? 'unknown');
}

// 20 messages per minute per visitor. The limiter exists to cap
// accidental/malicious OpenAI cost, not for fairness.
const chatLimiter = rateLimit({
  windowMs: 60_000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: clientKey,
  message: { error: 'Too many requests. Slow down.' },
});

/**
 * POST /api/chat — accepts a user message, runs the agent loop, streams
 * events back via Server-Sent Events.
 */
chatRouter.post('/', chatLimiter, async (req: Request, res: Response) => {
  const parsed = chatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request', details: z.flattenError(parsed.error) });
    return;
  }
  const { message, sessionId: requestedSessionId, timezone } = parsed.data;

  // Plumbed through to every upstream call so we don't keep generating (and
  // burning tokens) after the client hangs up.
  const ac = new AbortController();
  res.on('close', () => ac.abort());

  // Express 4 doesn't catch rejected async handlers: anything thrown outside a
  // try block here would take the whole process down.
  let session: ChatSession;
  try {
    const existing = requestedSessionId ? await getSession(requestedSessionId) : undefined;
    session = existing ?? (await createSession());
  } catch (err) {
    log.error('Session store unavailable', { error: getErrorMessage(err) });
    res.status(503).json({ error: 'The chat is temporarily unavailable. Please try again.' });
    return;
  }
  if (ac.signal.aborted) return;

  // SSE headers via setHeader (not writeHead) so CORS middleware's headers stay attached.
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Session-Id', session.id);
  res.flushHeaders();

  const send = (event: StreamEvent) => {
    if (ac.signal.aborted) return;
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  send({ type: 'session', data: session.id });

  try {
    await runAgent({
      sessionId: session.id,
      history: session.messages,
      userMessage: message,
      onStream: send,
      timezone,
      signal: ac.signal,
    });
  } catch (err) {
    if (ac.signal.aborted) return;

    // Full error logged server-side; only a generic message reaches the
    // client. Never leak internal details (DB errors, OpenAI key fragments,
    // stack traces) through the SSE stream.
    log.error('Agent error', { sessionId: session.id, error: getErrorMessage(err) });
    send({ type: 'error', data: 'Something went wrong on the server. Please try again.' });
  } finally {
    res.end();
  }
});
