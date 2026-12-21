import { expect, it } from 'vitest';
import { closePool, getPool } from './pool.js';

it('survives an idle connection dropping', async () => {
  const pool = getPool();
  // Without a listener, emit('error') throws, which would end the process.
  expect(() => pool.emit('error', new Error('terminated'), {} as never)).not.toThrow();
  await closePool();
});
