import { v4 as uuid } from 'uuid';
import { getPool } from '../db/pool.js';
import { MAX_CONTEXT_MESSAGES, MAX_TOKEN_ESTIMATE_CHARS } from '../config/constants.js';
import { createLogger } from '../utils/logger.js';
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
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function createSession(): Promise<ChatSession> {
  // Opportunistic cleanup so DB doesn't accumulate stale rows. Cheap —
  // hits the last_active_at index.
  await deleteStaleSessions();

  const id = uuid();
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

export async function addMessage(sessionId: string, message: ChatMessage): Promise<void> {
  const db = getPool();
  // Atomic append — no read-modify-write race.
  await db.query(
    `UPDATE chat_sessions
     SET messages = messages || $2::jsonb,
         last_active_at = NOW()
     WHERE id = $1`,
    [sessionId, JSON.stringify([message])],
  );
}

/**
 * Returns the context-window-safe message history for the LLM. Keeps
 * the most recent messages that fit within MAX_TOKEN_ESTIMATE_CHARS,
 * with a floor of MAX_CONTEXT_MESSAGES regardless of size.
 */
export async function getContextMessages(sessionId: string): Promise<ChatMessage[]> {
  const db = getPool();
  const result = await db.query<{ messages: ChatMessage[] }>(
    'SELECT messages FROM chat_sessions WHERE id = $1',
    [sessionId],
  );
  const messages = result.rows[0]?.messages ?? [];

  if (messages.length <= MAX_CONTEXT_MESSAGES) return messages;

  // Walk backwards keeping messages until we'd exceed the char budget.
  // Always keep at least the last 2 messages (current user + prior reply).
  const kept: ChatMessage[] = [];
  let charCount = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    const msgChars = messages[i].content.length;
    if (charCount + msgChars > MAX_TOKEN_ESTIMATE_CHARS && kept.length > 2) break;
    kept.push(messages[i]);
    charCount += msgChars;
  }
  return kept.reverse();
}
