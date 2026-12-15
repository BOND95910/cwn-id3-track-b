/** GET /api/report/csv?date=YYYY-MM-DD — G11 CSV: date,unit,total,ok,warn,alert,invalid,error,ok_rate (reviewer only). */
import { requireUser } from '../../../../lib/auth';
import { bangkokToday, badRequest, handle, parseIsoDate } from '../../../../lib/http';
import { dailyReport, reportCsv } from '../../../../lib/report';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = handle(async (req: Request) => {
  await requireUser(req, 'report');
  const raw = new URL(req.url).searchParams.get('date');
  const date = raw ? parseIsoDate(raw) : bangkokToday();
  if (!date) throw badRequest('วันที่ต้องเป็นรูปแบบ YYYY-MM-DD');
  return new Response(reportCsv(await dailyReport(date)), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="receiptrush-report-${date}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
});
