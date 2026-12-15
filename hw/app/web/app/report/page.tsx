/**
 * /report (B08) — reviewer only (G12). Opens on today in Asia/Bangkok (or ?date=YYYY-MM-DD).
 * report-date · report-row (1 per unit: data-unit · data-ok-rate · data-alert · data-total · data-n-*) · report-export-csv
 * Numbers come from lib/report dailyReport() — the same function as /api/report and the CSV (G11).
 */
import ReportView from '../../components/ReportView';
import { requirePage } from '../../components/page-auth';
import { bangkokToday, parseIsoDate } from '../../lib/http';
import { dailyReport } from '../../lib/report';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function ReportPage({ searchParams }: Props) {
  await requirePage('report', '/report');
  const sp = await searchParams;
  const date = (typeof sp.date === 'string' && parseIsoDate(sp.date)) || bangkokToday();
  const rows = await dailyReport(date);
  return (
    <section className="card wide">
      <h1>รายงานรายวัน</h1>
      <p className="muted">
        วันที่ตามเวลา Asia/Bangkok · total = ใบที่ได้สถานะสุดท้ายแล้ว · อัตราปกติ = OK ÷ (OK + WARN + ALERT) ไม่นับ INVALID และ ERROR ·
        สีแดงเมื่อต่ำกว่า 80.0
      </p>
      <ReportView initialDate={date} initialRows={rows} />
    </section>
  );
}
