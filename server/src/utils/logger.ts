/**
 * Minimal leveled logger. Replaces the ad-hoc `console.log('[server]', ...)`
 * pattern that was scattered across the codebase. Single-line, prefixed,
 * structured-fields friendly.
 *
 * Levels (suppress below LOG_LEVEL env, default 'info'):
 *   debug < info < warn < error
 *
 * Output goes to stderr for warn/error and stdout for info/debug, so
 * `node ... 2>/var/log/errors` does the right thing in production.
 */

import { env } from '../config/env.js';

type Level = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_ORDER: Record<Level, number> = { debug: 0, info: 1, warn: 2, error: 3 };

function activeLevel(): Level {
  const raw = (process.env.LOG_LEVEL ?? 'info').toLowerCase() as Level;
  if (raw in LEVEL_ORDER) return raw;
  return 'info';
}

const threshold = LEVEL_ORDER[activeLevel()];

function format(
  level: Level,
  scope: string,
  message: string,
  fields?: Record<string, unknown>,
): string {
  const ts = new Date().toISOString();
  const tags = fields
    ? ' ' +
      Object.entries(fields)
        .map(([k, v]) => `${k}=${typeof v === 'string' ? v : JSON.stringify(v)}`)
        .join(' ')
    : '';
  return `${ts} ${level.toUpperCase().padEnd(5)} [${scope}] ${message}${tags}`;
}

function emit(
  level: Level,
  scope: string,
  message: string,
  fields?: Record<string, unknown>,
): void {
  if (LEVEL_ORDER[level] < threshold) return;
  const line = format(level, scope, message, fields);
  if (level === 'warn' || level === 'error') {
    process.stderr.write(line + '\n');
  } else {
    process.stdout.write(line + '\n');
  }
}

export interface Logger {
  debug: (msg: string, fields?: Record<string, unknown>) => void;
  info: (msg: string, fields?: Record<string, unknown>) => void;
  warn: (msg: string, fields?: Record<string, unknown>) => void;
  error: (msg: string, fields?: Record<string, unknown>) => void;
}

/** Create a logger scoped to a module ("server", "agent", "chat", etc.). */
export function createLogger(scope: string): Logger {
  return {
    debug: (msg, fields) => emit('debug', scope, msg, fields),
    info: (msg, fields) => emit('info', scope, msg, fields),
    warn: (msg, fields) => emit('warn', scope, msg, fields),
    error: (msg, fields) => emit('error', scope, msg, fields),
  };
}

// Touch `env` so logger import order guarantees env validation has run.
void env;
