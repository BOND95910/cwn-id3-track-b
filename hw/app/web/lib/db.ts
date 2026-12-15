/** PostgreSQL pool (DATABASE_URL). One pool per process, shared across Next.js bundles. */
import { Pool, type PoolClient, type QueryResultRow } from 'pg';

const KEY = Symbol.for('receiptrush.db.pool');
const g = globalThis as unknown as Record<symbol, Pool | undefined>;

export function pool(): Pool {
  if (!g[KEY]) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set');
    const p = new Pool({
      connectionString: url,
      max: Number(process.env.DB_POOL_MAX ?? 10),
      application_name: 'receiptrush-web',
    });
    p.on('error', (err) => console.error('[db] idle client error:', err.message));
    g[KEY] = p;
  }
  return g[KEY]!;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  return (await pool().query<T>(text, params)).rows;
}

/** BEGIN … COMMIT (ROLLBACK on error). */
export async function withTransaction<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool().connect();
  try {
    await c.query('BEGIN');
    const out = await fn(c);
    await c.query('COMMIT');
    return out;
  } catch (e) {
    try { await c.query('ROLLBACK'); } catch { /* connection broken */ }
    throw e;
  } finally {
    c.release();
  }
}

/** Wait until PostgreSQL accepts connections (compose start-up race). */
export async function waitForDb(timeoutMs = 120_000): Promise<void> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    try {
      await pool().query('SELECT 1');
      return;
    } catch (e) {
      if (Date.now() > end) throw e;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}
