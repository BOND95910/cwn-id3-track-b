/** Apply db/schema.sql (idempotent; never drops data). Run: `tsx db/migrate.ts` */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { Pool, PoolClient } from 'pg';

export function schemaPath(): string {
  return process.env.SCHEMA_SQL_PATH || path.join(process.cwd(), 'db', 'schema.sql');
}

export async function applySchema(db: Pool | PoolClient): Promise<void> {
  const sql = await fs.readFile(schemaPath(), 'utf8');
  // advisory lock: concurrent starters (web + CLI) must not race on CREATE
  const c = 'connect' in db ? await db.connect() : db;
  try {
    await c.query('SELECT pg_advisory_lock(8002)');
    try {
      await c.query(sql);
    } finally {
      await c.query('SELECT pg_advisory_unlock(8002)');
    }
  } finally {
    if ('release' in c) (c as PoolClient).release();
  }
}

if (require.main === module) {
  (async () => {
    const { pool, waitForDb } = await import('../lib/db');
    await waitForDb();
    await applySchema(pool());
    console.log('[migrate] schema applied');
    await pool().end();
  })().catch((e) => { console.error(e); process.exit(1); });
}
