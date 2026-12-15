/**
 * POST /api/items/[id]/override — reviewer1 only (G8 · G12). Body: {status, reason}
 *   status: OK | WARN | ALERT | INVALID | ERROR · reason: >= 10 code points after trim (lib/rules)
 *   item must already have a final status (QUEUED / PROCESSING -> 409)
 *   -> items.status = new status · original_status untouched (DB trigger) · item_overrides row
 *      with prev_status, reason, overridden_by, created_at.
 * GET  /api/items/[id]/override — override history (reviewer only).
 * staff / admin -> 403 · reason too short / bad status -> 422 (override-error), nothing changes.
 */
import { requireUser } from '../../../../../lib/auth';
import { query, withTransaction } from '../../../../../lib/db';
import { ApiError, handle, isUuid, json, notFound, readBody, unprocessable } from '../../../../../lib/http';
import { checkOverrideReason } from '../../../../../lib/rules';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FINAL = ['OK', 'WARN', 'ALERT', 'INVALID', 'ERROR'] as const;
type Ctx = { params: Promise<{ id: string }> };

export const POST = handle<Ctx>(async (req, ctx) => {
  const user = await requireUser(req, 'override');
  const { id } = await ctx.params;
  if (!isUuid(id)) throw notFound();
  const body = await readBody(req);
  const status = typeof body.status === 'string' ? body.status.trim().toUpperCase() : '';
  if (!(FINAL as readonly string[]).includes(status)) throw unprocessable('สถานะต้องเป็น OK, WARN, ALERT, INVALID หรือ ERROR');
  const reasonRaw = typeof body.reason === 'string' ? body.reason : '';
  const g8 = checkOverrideReason(reasonRaw);
  if (!g8.ok) throw unprocessable(g8.error);
  const reason = reasonRaw.trim();

  const result = await withTransaction(async (c) => {
    const { rows } = await c.query<{ status: string; original_status: string | null }>(
      'SELECT status, original_status FROM items WHERE id = $1 FOR UPDATE',
      [id],
    );
    const item = rows[0];
    if (!item) throw notFound();
    if (!(FINAL as readonly string[]).includes(item.status)) {
      throw new ApiError(409, 'รายการนี้ยังประมวลผลไม่เสร็จ แก้ผลไม่ได้');
    }
    const ins = await c.query<{ id: string; created_at: Date }>(
      `INSERT INTO item_overrides (item_id, prev_status, new_status, reason, overridden_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, created_at`,
      [id, item.status, status, reason, user.id],
    );
    const upd = await c.query<{ status: string; original_status: string }>(
      `UPDATE items SET status = $2, original_status = COALESCE(original_status, $3)
        WHERE id = $1 RETURNING status, original_status`,
      [id, status, item.status],
    );
    return { override: ins.rows[0], item: upd.rows[0], prev_status: item.status };
  });

  return json({
    id,
    status: result.item.status,
    original_status: result.item.original_status,
    prev_status: result.prev_status,
    reason,
    overridden_by: user.username,
    overridden_at: result.override.created_at,
  });
});

export const GET = handle<Ctx>(async (req, ctx) => {
  await requireUser(req, 'override');
  const { id } = await ctx.params;
  if (!isUuid(id)) throw notFound();
  const history = await query(
    `SELECT o.id, o.prev_status, o.new_status, o.reason, u.username AS overridden_by, o.created_at
       FROM item_overrides o JOIN users u ON u.id = o.overridden_by
      WHERE o.item_id = $1 ORDER BY o.created_at, o.id`,
    [id],
  );
  return json({ history });
});
