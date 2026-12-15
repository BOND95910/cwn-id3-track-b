/**
 * /results (B08) — every item the user may see on ONE page, no paging (≥ 300 rows), newest first.
 * G12: staff -> own unit only (unit from the session) · reviewer -> all units + override-open
 *      admin / not logged in -> redirected (components/page-auth).
 * Rows: data-testid="result-row" with data-item · data-unit · data-urgent · data-status ·
 *       data-original-status · data-seq · data-attempts · data-upstream · data-request-id (DESIGN 4.4).
 * Same query and field names as GET /api/results (B07), which the table polls while work is pending.
 */
import ResultsTable, { type ResultItem } from '../../components/ResultsTable';
import { requirePage } from '../../components/page-auth';
import { unitScope } from '../../lib/auth';
import { query } from '../../lib/db';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Row = Omit<ResultItem, 'created_at'> & { created_at: Date | string | null };

export default async function ResultsPage() {
  const user = await requirePage('results', '/results');
  const rows = await query<Row>(
    `SELECT i.id, i.file_name, i.unit, i.urgent, i.status, i.original_status,
            i.dispatch_seq::int AS seq, i.attempts, i.x_upstream AS upstream, i.request_id,
            i.total::float8 AS total, i.n_items, i.sum_items::float8 AS sum_items, i.conf_pct,
            i.error_message, i.created_at, o.reason AS override_reason, ou.username AS overridden_by
       FROM items i
       LEFT JOIN LATERAL (
              SELECT reason, overridden_by FROM item_overrides
               WHERE item_id = i.id ORDER BY created_at DESC, id DESC LIMIT 1) o ON true
       LEFT JOIN users ou ON ou.id = o.overridden_by
      WHERE ($1::text IS NULL OR i.unit = $1)
      ORDER BY i.enqueue_order DESC`,
    [unitScope(user)],
  );
  const items: ResultItem[] = rows.map((r) => ({
    ...r,
    created_at: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  }));
  const canOverride = user.role === 'reviewer';

  return (
    <section className="card wide">
      <h1>ผลการอ่านใบเสร็จ {user.unit ? `· หน่วยงาน ${user.unit}` : '· ทุกหน่วยงาน'}</h1>
      <ResultsTable initial={items} canOverride={canOverride} />
    </section>
  );
}
