import pg from 'pg';
import { env } from '../config/env.js';
import { createLogger } from '../utils/logger.js';

const { Pool } = pg;
const log = createLogger('db');

let pool: pg.Pool | null = null;

/** TLS with certificate verification, except for a database on this machine. */
function sslConfig(connectionString: string): pg.PoolConfig['ssl'] {
  const isLocal = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(connectionString);
  return isLocal ? false : { rejectUnauthorized: true };
}

/**
 * Shared Postgres connection pool. Lazily created on first call so import
 * order isn't load-bearing. One pool per process, shared by the vector
 * store and the session store.
 */
export function getPool(): pg.Pool {
  if (!pool) {
    pool = new Pool({
      connectionString: env.DATABASE_URL,
      // An `sslmode` in DATABASE_URL takes precedence over this.
      ssl: sslConfig(env.DATABASE_URL),
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
    // Idle connections drop when Neon scales to zero or Fly suspends the
    // machine. Without a listener that 'error' event kills the process; the
    // pool replaces the connection by itself.
    pool.on('error', (err) => log.warn('Idle database connection lost', { error: err.message }));
  }
  return pool;
}

export async function closePool(): Promise<void> {
  if (pool) {
    const closing = pool;
    pool = null;
    await closing.end();
  }
}
