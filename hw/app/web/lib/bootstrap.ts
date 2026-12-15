/**
 * One-time start-up per process: wait for PostgreSQL, apply db/schema.sql, seed test accounts.
 * Called by /api/health and /api/auth/login (idempotent, memoized; retried after a failure).
 * compose does not mount schema.sql, so the web process creates its own tables (board B01).
 */
import { pool, waitForDb } from './db';
import { applySchema } from '../db/migrate';
import { seedUsers } from '../db/seed';

const KEY = Symbol.for('receiptrush.bootstrap');
const g = globalThis as unknown as Record<symbol, Promise<void> | undefined>;

export function ensureReady(): Promise<void> {
  if (!g[KEY]) {
    g[KEY] = (async () => {
      await waitForDb(60_000);
      await applySchema(pool());
      if (process.env.SEED_TEST_USERS !== '0') await seedUsers(pool());
    })().catch((e) => {
      g[KEY] = undefined; // next call retries
      throw e;
    });
  }
  return g[KEY]!;
}
