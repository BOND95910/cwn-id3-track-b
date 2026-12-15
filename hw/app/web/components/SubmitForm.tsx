'use client';

import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';

type Accepted = { batch_id: string; item_count: number; urgent: boolean };

export default function SubmitForm() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [urgent, setUrgent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<Accepted | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setAccepted(null);
    const fd = new FormData();
    for (const f of Array.from(fileRef.current?.files ?? [])) fd.append('files', f, f.name);
    if (urgent) fd.append('urgent', 'true');
    try {
      const res = await fetch('/api/batches', { method: 'POST', body: fd, credentials: 'same-origin' });
      const body = (await res.json().catch(() => null)) as (Accepted & { error?: string }) | null;
      if (res.ok && body) {
        setAccepted({ batch_id: body.batch_id, item_count: body.item_count, urgent: body.urgent });
        if (fileRef.current) fileRef.current.value = '';
        setUrgent(false);
      } else {
        const retry = res.headers.get('Retry-After');
        setError(
          (body?.error || `ส่งไม่สำเร็จ (HTTP ${res.status})`) +
            (res.status === 429 && retry && !body?.error?.includes(retry) ? ` · Retry-After ${retry} วินาที` : ''),
        );
      }
    } catch {
      setError('เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่');
    }
    setBusy(false);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="stack">
      <label>
        <span>ภาพใบเสร็จ</span>
        <input
          ref={fileRef}
          data-testid="submit-files"
          type="file"
          name="files"
          multiple
          accept="image/jpeg,image/png"
        />
      </label>
      <label className="inline">
        <input
          data-testid="submit-urgent"
          type="checkbox"
          name="urgent"
          checked={urgent}
          onChange={(e) => setUrgent(e.target.checked)}
        />
        <span>ด่วน (ทั้งชุด · ไม่เกิน 5 ใบ)</span>
      </label>
      {error && (
        <p className="notice error" role="alert" data-testid="submit-error">
          {error}
        </p>
      )}
      {accepted && (
        <p
          className="notice ok"
          data-testid="submit-ok"
          data-batch-id={accepted.batch_id}
          data-count={accepted.item_count}
          data-urgent={String(accepted.urgent)}
        >
          รับชุดแล้ว {accepted.item_count} ใบ{accepted.urgent ? ' (ด่วน)' : ''} · <Link href="/results">ดูผล</Link>
        </p>
      )}
      <button data-testid="submit-send" type="submit" disabled={busy}>
        {busy ? 'กำลังส่ง…' : 'ส่ง'}
      </button>
    </form>
  );
}
