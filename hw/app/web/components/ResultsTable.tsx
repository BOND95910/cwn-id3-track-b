'use client';

/**
 * Results table + override dialog (B08 · DESIGN 4.4).
 * - One <tr data-testid="result-row"> per receipt, all rows on one page (no paging), newest first.
 * - Polls GET /api/results (1.5 s while anything is QUEUED/PROCESSING, else 5 s) so statuses update live.
 * - Reviewer only: override-open in each row -> dialog with override-status · override-reason ·
 *   override-submit · override-error. The server (G8) decides; the dialog shows its error verbatim.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';

export type ResultItem = {
  id: string;
  file_name: string;
  unit: string;
  urgent: boolean;
  status: string;
  original_status: string | null;
  seq: number | null;
  attempts: number;
  upstream: string | null;
  request_id: string | null;
  total: number | null;
  n_items: number | null;
  sum_items: number | null;
  conf_pct: number | null;
  error_message: string | null;
  created_at: string | null;
  override_reason?: string | null;
  overridden_by?: string | null;
};

const FINAL = ['OK', 'WARN', 'ALERT', 'INVALID', 'ERROR'] as const;
const isFinal = (s: string) => (FINAL as readonly string[]).includes(s);

const STATUS_LABEL: Record<string, string> = {
  QUEUED: 'รอคิว',
  PROCESSING: 'กำลังอ่าน',
  OK: 'ปกติ',
  WARN: 'เตือน',
  ALERT: 'ผิดปกติ',
  INVALID: 'อ่านไม่ได้',
  ERROR: 'ขัดข้อง',
};

function money(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  return v.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

function bangkokTime(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-GB', { timeZone: 'Asia/Bangkok', hour12: false });
}

export default function ResultsTable({ initial, canOverride }: { initial: ResultItem[]; canOverride: boolean }) {
  const [items, setItems] = useState<ResultItem[]>(initial);
  const [openId, setOpenId] = useState<string | null>(null);
  const writeGen = useRef(0); // bumped by every override: older poll answers are dropped

  const pending = items.some((i) => !isFinal(i.status));

  const refresh = useCallback(async () => {
    const gen = writeGen.current;
    try {
      const res = await fetch('/api/results', { cache: 'no-store', credentials: 'same-origin' });
      if (res.status === 401 || res.status === 403) {
        window.location.assign('/login');
        return;
      }
      if (!res.ok) return;
      const body = (await res.json()) as { items: ResultItem[] };
      if (gen === writeGen.current && Array.isArray(body.items)) setItems(body.items);
    } catch {
      /* keep the last rows on a network blip */
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(refresh, pending ? 1500 : 5000);
    return () => clearTimeout(t);
  }, [items, pending, refresh]);

  const counts = items.reduce<Record<string, number>>((acc, i) => {
    acc[i.status] = (acc[i.status] ?? 0) + 1;
    return acc;
  }, {});
  const openItem = openId ? items.find((i) => i.id === openId) ?? null : null;

  return (
    <>
      <p className="muted" data-testid="results-count" data-count={items.length}>
        ทั้งหมด {items.length} ใบ
        {Object.keys(STATUS_LABEL)
          .filter((s) => counts[s])
          .map((s) => (
            <span key={s} className={`st st-${s} gap`}>
              {s} {counts[s]}
            </span>
          ))}
        {pending && <span className="muted gap">· กำลังอัปเดตอัตโนมัติ</span>}
      </p>
      <div className="table-wrap">
        <table className="results">
          <thead>
            <tr>
              <th>ภาพ</th>
              <th>ไฟล์</th>
              <th>หน่วยงาน</th>
              <th>ด่วน</th>
              <th>สถานะ</th>
              <th className="num">ยอดรวม</th>
              <th className="num">จำนวนรายการ</th>
              <th className="num">ผลรวมรายการ</th>
              <th className="num">conf_pct</th>
              <th className="num">seq</th>
              <th className="num">ครั้ง</th>
              <th>upstream · request_id</th>
              {canOverride && <th>แก้ผล</th>}
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && (
              <tr>
                <td colSpan={canOverride ? 13 : 12} className="muted center" data-testid="results-empty">
                  ยังไม่มีรายการ
                </td>
              </tr>
            )}
            {items.map((i) => {
              const original = i.original_status ?? (isFinal(i.status) ? i.status : '');
              const overridden = isFinal(i.status) && original !== '' && original !== i.status;
              return (
                <tr
                  key={i.id}
                  data-testid="result-row"
                  data-id={i.id}
                  data-item={i.file_name}
                  data-unit={i.unit}
                  data-urgent={i.urgent ? 'true' : 'false'}
                  data-status={i.status}
                  data-original-status={original}
                  data-seq={i.seq === null || i.seq === undefined ? '' : String(i.seq)}
                  data-attempts={String(i.attempts ?? 0)}
                  data-upstream={i.upstream ?? ''}
                  data-request-id={i.request_id ?? ''}
                >
                  <td>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      className="thumb"
                      src={`/api/items/${i.id}/image`}
                      alt={i.file_name}
                      loading="lazy"
                      decoding="async"
                      width={48}
                      height={72}
                    />
                  </td>
                  <td className="file">
                    <div>{i.file_name}</div>
                    <div className="muted small">{bangkokTime(i.created_at)}</div>
                  </td>
                  <td>{i.unit}</td>
                  <td>{i.urgent ? <span className="badge urgent">ด่วน</span> : <span className="muted">ปกติ</span>}</td>
                  <td>
                    <span className={`st st-${i.status}`} title={i.error_message ?? undefined}>
                      {i.status} · {STATUS_LABEL[i.status] ?? i.status}
                    </span>
                    {overridden && (
                      <div className="muted small" title={i.override_reason ?? undefined}>
                        เดิม <span className={`st st-${original}`}>{original}</span>
                        {i.overridden_by ? ` · แก้โดย ${i.overridden_by}` : ''}
                      </div>
                    )}
                  </td>
                  <td className="num">{money(i.total)}</td>
                  <td className="num">{i.n_items ?? '—'}</td>
                  <td className="num">{money(i.sum_items)}</td>
                  <td className="num">{i.conf_pct ?? '—'}</td>
                  <td className="num">{i.seq ?? ''}</td>
                  <td className="num">{i.attempts ?? 0}</td>
                  <td className="mono small">
                    <div>{i.upstream ?? ''}</div>
                    <div className="muted">{i.request_id ?? ''}</div>
                  </td>
                  {canOverride && (
                    <td>
                      <button
                        type="button"
                        className="secondary small"
                        data-testid="override-open"
                        disabled={!isFinal(i.status)}
                        onClick={() => setOpenId(i.id)}
                      >
                        แก้ผล
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {canOverride && openItem && (
        <OverrideDialog
          key={openItem.id}
          item={openItem}
          onClose={() => setOpenId(null)}
          onSaved={(status, original, reason) => {
            writeGen.current += 1;
            setItems((prev) =>
              prev.map((x) =>
                x.id === openItem.id
                  ? { ...x, status, original_status: original, override_reason: reason }
                  : x,
              ),
            );
            setOpenId(null);
          }}
        />
      )}
    </>
  );
}

function OverrideDialog({
  item,
  onClose,
  onSaved,
}: {
  item: ResultItem;
  onClose: () => void;
  onSaved: (status: string, original: string, reason: string) => void;
}) {
  const [status, setStatus] = useState<string>(isFinal(item.status) ? item.status : 'OK');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/items/${item.id}/override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ status, reason }),
      });
      const body = (await res.json().catch(() => null)) as
        | { status?: string; original_status?: string; reason?: string; error?: string }
        | null;
      if (res.ok && body?.status) {
        onSaved(body.status, body.original_status ?? item.original_status ?? item.status, body.reason ?? reason);
        return;
      }
      setError(body?.error || `แก้ผลไม่สำเร็จ (HTTP ${res.status})`);
    } catch {
      setError('เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่');
    }
    setBusy(false);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="override-title"
        data-testid="override-dialog"
        data-item={item.file_name}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="override-title">แก้ผล · {item.file_name}</h2>
        <p className="muted small">
          สถานะปัจจุบัน <span className={`st st-${item.status}`}>{item.status}</span> · สถานะเดิม{' '}
          {item.original_status ?? item.status} (เก็บไว้เสมอ) · เหตุผลอย่างน้อย 10 ตัวอักษร
        </p>
        <form onSubmit={onSubmit} noValidate className="stack">
          <label>
            <span>สถานะใหม่</span>
            <select data-testid="override-status" value={status} onChange={(e) => setStatus(e.target.value)}>
              {FINAL.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>เหตุผล</span>
            <textarea
              data-testid="override-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              autoFocus
            />
          </label>
          {error && (
            <p className="notice error" role="alert" data-testid="override-error">
              {error}
            </p>
          )}
          <div className="row">
            <button data-testid="override-submit" type="submit" disabled={busy}>
              {busy ? 'กำลังบันทึก…' : 'บันทึก'}
            </button>
            <button type="button" className="secondary" data-testid="override-cancel" onClick={onClose}>
              ยกเลิก
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
