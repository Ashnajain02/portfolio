import { randomUUID } from 'node:crypto';
import { getPool } from '../db/pool.js';
import { MAX_CONTEXT_MESSAGES, MAX_TOKEN_ESTIMATE_CHARS } from '../config/constants.js';
import { createLogger } from '../utils/logger.js';
import { getErrorMessage } from '../utils/errors.js';
import type { ChatMessage, ChatSession } from '../types/index.js';

const log = createLogger('memory');

/**
 * Postgres-backed chat session store.
 *
 * Why Postgres: with horizontal scaling (Fly machines, Vercel functions,
 * any restart), a process-local Map silently loses sessions. We already
 * have a Postgres pool for pgvector, so we reuse it.
 *
 * Schema: one row per session, messages stored as JSONB. Appends are
 * atomic via `messages = messages || $::jsonb` so concurrent writes
 * can't lose data (not strictly needed for this single-user app, but
 * costs nothing and is correct).
 *
 * Stale sessions (no activity for >1 hour) are filtered out at read
 * time and lazily DELETEd on createSession.
 */
const SESSION_TTL = '1 hour';

export async function initSessionStore(): Promise<void> {
  const db = getPool();
  await db.query(`
    CREATE TABLE IF NOT EXISTS chat_sessions (
      id TEXT PRIMARY KEY,
      messages JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await db.query(`
    CREATE INDEX IF NOT EXISTS chat_sessions_last_active_idx
    ON chat_sessions (last_active_at)
  `);
  log.info('Session store schema ready');
}

async function deleteStaleSessions(): Promise<void> {
  try {
    const db = getPool();
    const result = await db.query(
      `DELETE FROM chat_sessions WHERE last_active_at < NOW() - INTERVAL '${SESSION_TTL}'`,
    );
    if (result.rowCount && result.rowCount > 0) {
      log.info('Cleaned up stale sessions', { removed: result.rowCount });
    }
  } catch (err) {
    // Best-effort — a failure here shouldn't prevent the new session.
    log.warn('Stale-session cleanup failed', {
      error: getErrorMessage(err),
    });
  }
}

export async function createSession(): Promise<ChatSession> {
  // Opportunistic cleanup so DB doesn't accumulate stale rows. Cheap —
  // hits the last_active_at index.
  await deleteStaleSessions();

  const id = randomUUID();
  const db = getPool();
  await db.query('INSERT INTO chat_sessions (id) VALUES ($1)', [id]);

  const now = Date.now();
  return { id, messages: [], createdAt: now, lastActiveAt: now };
}

interface SessionRow {
  id: string;
  messages: ChatMessage[];
  created_at: Date;
  last_active_at: Date;
}

export async function getSession(id: string): Promise<ChatSession | undefined> {
  const db = getPool();
  const result = await db.query<SessionRow>(
    `SELECT id, messages, created_at, last_active_at
     FROM chat_sessions
     WHERE id = $1
       AND last_active_at > NOW() - INTERVAL '${SESSION_TTL}'`,
    [id],
  );
  const row = result.rows[0];
  if (!row) return undefined;

  return {
    id: row.id,
    messages: row.messages,
    createdAt: row.created_at.getTime(),
    lastActiveAt: row.last_active_at.getTime(),
  };
}

/**
 * Appends one or more messages. A question and its answer are stored together
 * once the reply is complete, so a failed turn never leaves a question
 * without an answer in the history.
 */
export async function addMessages(sessionId: string, messages: ChatMessage[]): Promise<void> {
  const db = getPool();
  // Atomic append — no read-modify-write race.
  await db.query(
    `UPDATE chat_sessions
     SET messages = messages || $2::jsonb,
         last_active_at = NOW()
     WHERE id = $1`,
    [sessionId, JSON.stringify(messages)],
  );
}

/**
 * The most recent messages that fit the LLM's context budget: at most
 * MAX_CONTEXT_MESSAGES of them and MAX_TOKEN_ESTIMATE_CHARS in total, but
 * always the last exchange (question + answer) whatever its size.
 */
export function selectContextMessages(messages: ChatMessage[]): ChatMessage[] {
  const kept: ChatMessage[] = [];
  let charCount = 0;
  for (const message of messages.slice(-MAX_CONTEXT_MESSAGES).reverse()) {
    charCount += message.content.length;
    if (charCount > MAX_TOKEN_ESTIMATE_CHARS && kept.length >= 2) break;
    kept.push(message);
  }
  return kept.reverse();
}
