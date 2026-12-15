/**
 * GET /api/report?date=YYYY-MM-DD[&format=csv] — reviewer1 only (G9 · G10 · G11 · G12).
 * Default date = today in Asia/Bangkok. One row per unit (U1, U2), status after overrides.
 * Row fields map to report-row: data-total · data-n-ok … · data-ok-rate (ok_rate) · data-alert (alert_flag).
 */
import { requireUser } from '../../../lib/auth';
import { bangkokToday, badRequest, handle, json, parseIsoDate } from '../../../lib/http';
import { dailyReport, reportCsv } from '../../../lib/report';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = handle(async (req: Request) => {
  await requireUser(req, 'report');
  const params = new URL(req.url).searchParams;
  const raw = params.get('date');
  const date = raw ? parseIsoDate(raw) : bangkokToday();
  if (!date) throw badRequest('วันที่ต้องเป็นรูปแบบ YYYY-MM-DD');
  const rows = await dailyReport(date);
  if (params.get('format') === 'csv') {
    return new Response(reportCsv(rows), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="receiptrush-report-${date}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  }
  return json({ date, timezone: 'Asia/Bangkok', rows });
});
