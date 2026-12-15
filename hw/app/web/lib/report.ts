/**
 * Daily report per unit (G9 · G10 · G11). Day of an item = submit date in Asia/Bangkok
 * (items.submit_date). Uses the status after overrides (items.status).
 * total = OK + WARN + ALERT + INVALID + ERROR (final statuses only).
 */
import { alertFlag, formatOkRate } from './rules';
import { query } from './db';

export const REPORT_UNITS = ['U1', 'U2'] as const;
export const CSV_COLUMNS = ['date', 'unit', 'total', 'ok', 'warn', 'alert', 'invalid', 'error', 'ok_rate'] as const;

export interface ReportRow {
  date: string;
  unit: string;
  total: number;
  ok: number;
  warn: number;
  alert: number;
  invalid: number;
  error: number;
  ok_rate: string; // "80.0" or "NA"
  alert_flag: 'red' | 'none';
}

export async function dailyReport(date: string): Promise<ReportRow[]> {
  const rows = await query<{ unit: string; ok: number; warn: number; alert: number; invalid: number; error: number }>(
    `SELECT unit,
            count(*) FILTER (WHERE status = 'OK')::int      AS ok,
            count(*) FILTER (WHERE status = 'WARN')::int    AS warn,
            count(*) FILTER (WHERE status = 'ALERT')::int   AS alert,
            count(*) FILTER (WHERE status = 'INVALID')::int AS invalid,
            count(*) FILTER (WHERE status = 'ERROR')::int   AS error
       FROM items
      WHERE submit_date = $1::date
        AND status IN ('OK', 'WARN', 'ALERT', 'INVALID', 'ERROR')
      GROUP BY unit`,
    [date],
  );
  const byUnit = new Map(rows.map((r) => [r.unit, r]));
  return REPORT_UNITS.map((unit) => {
    const r = byUnit.get(unit) ?? { ok: 0, warn: 0, alert: 0, invalid: 0, error: 0 };
    return {
      date,
      unit,
      total: r.ok + r.warn + r.alert + r.invalid + r.error,
      ok: r.ok,
      warn: r.warn,
      alert: r.alert,
      invalid: r.invalid,
      error: r.error,
      ok_rate: formatOkRate(r.ok, r.warn, r.alert),
      alert_flag: alertFlag(r.ok, r.warn, r.alert),
    };
  });
}

/** G11: header + one line per unit, same numbers as report-row. */
export function reportCsv(rows: ReportRow[]): string {
  const lines = [CSV_COLUMNS.join(',')];
  for (const r of rows) lines.push(CSV_COLUMNS.map((c) => String(r[c])).join(','));
  return lines.join('\r\n') + '\r\n';
}
