/**
 * GET /api/results — every item the user may see, newest first, no paging (FR-08 · G12).
 * staff: own unit only (unit from session) · reviewer: all units · admin -> 403.
 * Optional ?batch=<uuid> filter. Field names map 1:1 to result-row data-* (DESIGN 4 part 4).
 */
import { requireUser, unitScope } from '../../../lib/auth';
import { query } from '../../../lib/db';
import { badRequest, handle, isUuid, json } from '../../../lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = handle(async (req: Request) => {
  const user = await requireUser(req, 'results');
  const batch = new URL(req.url).searchParams.get('batch');
  if (batch !== null && !isUuid(batch)) throw badRequest('batch ไม่ถูกต้อง');
  const items = await query(
    `SELECT i.id, i.batch_id, i.item_index, i.file_name, i.unit, i.urgent, i.status, i.original_status,
            i.dispatch_seq::int AS seq, i.attempts, i.x_upstream AS upstream, i.request_id,
            i.total::float8 AS total, i.n_items, i.sum_items::float8 AS sum_items, i.conf_pct,
            i.error_message, i.created_at, i.completed_at, to_char(i.submit_date, 'YYYY-MM-DD') AS submit_date,
            o.reason AS override_reason, o.created_at AS overridden_at, ou.username AS overridden_by
       FROM items i
       LEFT JOIN LATERAL (
              SELECT reason, created_at, overridden_by FROM item_overrides
               WHERE item_id = i.id ORDER BY created_at DESC, id DESC LIMIT 1) o ON true
       LEFT JOIN users ou ON ou.id = o.overridden_by
      WHERE ($1::text IS NULL OR i.unit = $1)
        AND ($2::uuid IS NULL OR i.batch_id = $2)
      ORDER BY i.enqueue_order DESC`,
    [unitScope(user), batch],
  );
  return json({ items, can_override: user.role === 'reviewer' });
});
