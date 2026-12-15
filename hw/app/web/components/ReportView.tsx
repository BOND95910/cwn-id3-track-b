'use client';

import { useEffect, useRef, useState } from 'react';
import type { ReportRow } from '../lib/report';

const UNIT_NAME: Record<string, string> = { U1: 'แผนกขาย', U2: 'แผนกที่ปรึกษา' };

export default function ReportView({ initialDate, initialRows }: { initialDate: string; initialRows: ReportRow[] }) {
  const [date, setDate] = useState(initialDate);
  const [rows, setRows] = useState<ReportRow[]>(initialRows);
  const [error, setError] = useState<string | null>(null);
  const reqId = useRef(0);

  async function load(d: string) {
    const id = ++reqId.current;
    try {
      const res = await fetch(`/api/report?date=${encodeURIComponent(d)}`, { cache: 'no-store', credentials: 'same-origin' });
      const body = (await res.json().catch(() => null)) as { rows?: ReportRow[]; error?: string } | null;
      if (id !== reqId.current) return;
      if (res.status === 401 || res.status === 403) {
        window.location.assign('/login');
        return;
      }
      if (!res.ok || !body?.rows) {
        setError(body?.error || `โหลดรายงานไม่สำเร็จ (HTTP ${res.status})`);
        return;
      }
      setError(null);
      setRows(body.rows);
    } catch {
      if (id === reqId.current) setError('เชื่อมต่อระบบไม่ได้');
    }
  }

  function onDate(d: string) {
    setDate(d);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
    window.history.replaceState(null, '', `/report?date=${d}`);
    void load(d);
  }

  // keep numbers current (items finish / get overridden while the page is open)
  useEffect(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const t = setInterval(() => void load(date), 5000);
    return () => clearInterval(t);
  }, [date]);

  const csvHref = `/api/report/csv?date=${encodeURIComponent(date)}`;

  return (
    <>
      <div className="row">
        <label className="inline">
          <span>วันที่</span>
          <input data-testid="report-date" type="date" value={date} onChange={(e) => onDate(e.target.value)} />
        </label>
        <a className="button secondary" data-testid="report-export-csv" href={csvHref} download={`receiptrush-report-${date}.csv`}>
          ส่งออก CSV
        </a>
      </div>
      {error && (
        <p className="notice error" role="alert" data-testid="report-error">
          {error}
        </p>
      )}
      <div className="table-wrap">
        <table className="report" data-date={date}>
          <thead>
            <tr>
              <th>หน่วยงาน</th>
              <th className="num">total</th>
              <th className="num">OK</th>
              <th className="num">WARN</th>
              <th className="num">ALERT</th>
              <th className="num">INVALID</th>
              <th className="num">ERROR</th>
              <th className="num">อัตราปกติ (%)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.unit}
                data-testid="report-row"
                data-unit={r.unit}
                data-ok-rate={r.ok_rate}
                data-alert={r.alert_flag}
                data-total={String(r.total)}
                data-n-ok={String(r.ok)}
                data-n-warn={String(r.warn)}
                data-n-alert={String(r.alert)}
                data-n-invalid={String(r.invalid)}
                data-n-error={String(r.error)}
                className={r.alert_flag === 'red' ? 'alert-red' : undefined}
              >
                <td>
                  {r.unit} <span className="muted small">{UNIT_NAME[r.unit] ?? ''}</span>
                </td>
                <td className="num">{r.total}</td>
                <td className="num">{r.ok}</td>
                <td className="num">{r.warn}</td>
                <td className="num">{r.alert}</td>
                <td className="num">{r.invalid}</td>
                <td className="num">{r.error}</td>
                <td className="num">
                  <span className={r.alert_flag === 'red' ? 'st st-ALERT' : 'st st-OK'}>{r.ok_rate}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
