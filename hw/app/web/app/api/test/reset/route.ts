/**
 * POST /api/test/reset — DESIGN 4 part 3. Needs ENABLE_TEST_API=1 and X-Test-Key = TEST_KEY, else 403.
 * 1. pause picking (dispatcher_paused = true under advisory lock 8001)
 * 2. wait until requests already sent are finished (no PROCESSING row; at most RESET_WAIT_MS)
 * 3. db/seed resetData(): delete overrides, items, batches, upstream_stats · keep users ·
 *    dispatcher_paused = false · urgent_streak = 0 · last_dispatch_seq = 0 (next data-seq = 1)
 * 4. delete uploaded files
 */
import { readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { requireTestKey } from '../../../../lib/auth';
import { ensureReady } from '../../../../lib/bootstrap';
import { pool, query, withTransaction } from '../../../../lib/db';
import { handle, json } from '../../../../lib/http';
import { uploadDir } from '../../../../lib/uploads';
import { resetData } from '../../../../db/seed';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const RESET_WAIT_MS = Number(process.env.RESET_WAIT_MS ?? 65_000);

export const POST = handle(async (req: Request) => {
  requireTestKey(req);
  await ensureReady();

  await withTransaction(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock(8001)');
    await c.query(`UPDATE system_state SET value = 'true' WHERE key = 'dispatcher_paused'`);
  });

  const end = Date.now() + RESET_WAIT_MS;
  let inFlight = 0;
  for (;;) {
    inFlight = (await query<{ n: number }>(`SELECT count(*)::int AS n FROM items WHERE status = 'PROCESSING'`))[0].n;
    if (inFlight === 0 || Date.now() > end) break;
    await new Promise((r) => setTimeout(r, 100));
  }

  await resetData(pool());

  const dir = uploadDir();
  const entries = await readdir(dir).catch(() => [] as string[]);
  await Promise.all(entries.map((e) => rm(path.join(dir, e), { recursive: true, force: true }).catch(() => undefined)));

  return json({ ok: true, waited_for_in_flight: inFlight === 0, next_seq: 1 });
});
