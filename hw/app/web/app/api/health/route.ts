/** GET /api/health — 200 {"status":"ok"} once PostgreSQL is reachable and the schema + test users exist. */
import { ensureReady } from '../../../lib/bootstrap';
import { query } from '../../../lib/db';
import { json } from '../../../lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  try {
    await ensureReady();
    await query('SELECT 1');
    return json({ status: 'ok' });
  } catch (e) {
    console.error('[health]', e instanceof Error ? e.message : e);
    return json({ status: 'starting' }, 503);
  }
}
