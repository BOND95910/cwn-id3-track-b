/**
 * POST /api/test/dispatcher {"paused": true|false} — pause / resume picking (DESIGN 4 part 3).
 * Needs ENABLE_TEST_API=1 and X-Test-Key = TEST_KEY, else 403.
 * Takes pg_advisory_xact_lock(8001), the same lock the dispatcher holds while picking a row.
 */
import { requireTestKey } from '../../../../lib/auth';
import { withTransaction } from '../../../../lib/db';
import { handle, json, readBody, unprocessable } from '../../../../lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = handle(async (req: Request) => {
  requireTestKey(req);
  const body = await readBody(req);
  if (typeof body.paused !== 'boolean') throw unprocessable('ต้องส่ง {"paused": true} หรือ {"paused": false}');
  const paused = body.paused;
  await withTransaction(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock(8001)');
    await c.query(
      `INSERT INTO system_state (key, value) VALUES ('dispatcher_paused', $1)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [String(paused)],
    );
  });
  return json({ paused });
});
