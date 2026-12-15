/**
 * Seed test accounts (DESIGN 4 part 2). Idempotent: upserts users by username.
 * Password for all: Hw-test-pass. Run: `tsx db/seed.ts`
 * resetData() clears runtime data (POST /api/test/reset) but keeps users.
 */
import { randomBytes, scryptSync } from 'node:crypto';
import type { Pool } from 'pg';
import { applySchema } from './migrate';

export const TEST_PASSWORD = 'Hw-test-pass';
export const UNITS = [
  { code: 'U1', name: 'แผนกขาย' },
  { code: 'U2', name: 'แผนกที่ปรึกษา' },
] as const;
export const SEED_USERS = [
  { username: 'staff1', role: 'staff', unit: 'U1' },
  { username: 'staff2', role: 'staff', unit: 'U2' },
  { username: 'reviewer1', role: 'reviewer', unit: null },
  { username: 'admin1', role: 'admin', unit: null },
] as const;

/** Format: scrypt$<salt hex>$<hash hex> (verify with verifyPassword). */
export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString('hex')}$${scryptSync(pw, salt, 32).toString('hex')}`;
}
export function verifyPassword(pw: string, stored: string): boolean {
  const [alg, salt, hash] = stored.split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const h = scryptSync(pw, Buffer.from(salt, 'hex'), 32).toString('hex');
  return h === hash;
}

export async function seedUsers(db: Pool): Promise<void> {
  for (const u of SEED_USERS) {
    await db.query(
      `INSERT INTO users (username, password_hash, role, unit) VALUES ($1,$2,$3,$4)
       ON CONFLICT (username) DO UPDATE SET role = EXCLUDED.role, unit = EXCLUDED.unit,
         password_hash = EXCLUDED.password_hash`,
      [u.username, hashPassword(TEST_PASSWORD), u.role, u.unit],
    );
  }
}

/** Wipe batches/items/overrides/stats, reset state; keep users (and sessions). */
export async function resetData(db: Pool): Promise<void> {
  const c = await db.connect();
  try {
    await c.query('BEGIN');
    await c.query('SELECT pg_advisory_xact_lock(8001)');
    await c.query('ALTER TABLE item_overrides DISABLE TRIGGER item_overrides_no_change');
    await c.query('DELETE FROM item_overrides');
    await c.query('ALTER TABLE item_overrides ENABLE TRIGGER item_overrides_no_change');
    await c.query('DELETE FROM items');
    await c.query('DELETE FROM batches');
    await c.query('DELETE FROM upstream_stats');
    await c.query('ALTER SEQUENCE items_enqueue_order_seq RESTART WITH 1');
    await c.query(
      `INSERT INTO system_state (key, value) VALUES
         ('dispatcher_paused','false'),('urgent_streak','0'),('last_dispatch_seq','0')
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    );
    await c.query('COMMIT');
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function resetAndSeed(db: Pool): Promise<void> {
  await applySchema(db);
  await resetData(db);
  await seedUsers(db);
}

if (require.main === module) {
  (async () => {
    const { pool, waitForDb } = await import('../lib/db');
    await waitForDb();
    await applySchema(pool());
    await seedUsers(pool());
    console.log('[seed] users ready:', SEED_USERS.map((u) => u.username).join(', '));
    await pool().end();
  })().catch((e) => { console.error(e); process.exit(1); });
}
