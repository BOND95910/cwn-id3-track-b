'use client';

import { useEffect, useState } from 'react';
import type { Telemetry } from '../lib/telemetry';

export default function TelemetryView({ initial }: { initial: Telemetry }) {
  const [t, setT] = useState<Telemetry>(initial);
  const [stale, setStale] = useState(false);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const res = await fetch('/api/telemetry', { cache: 'no-store', credentials: 'same-origin' });
        if (res.status === 401 || res.status === 403) {
          window.location.assign('/login');
          return;
        }
        if (res.ok) {
          const body = (await res.json()) as Telemetry;
          if (!stop) {
            setT(body);
            setStale(false);
          }
        } else if (!stop) setStale(true);
      } catch {
        if (!stop) setStale(true);
      }
      if (!stop) timer = setTimeout(tick, 1000);
    };
    timer = setTimeout(tick, 1000);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, []);

  return (
    <>
      <div className="tiles">
        <div className="tile">
          <div className="muted small">งานปกติค้าง (QUEUED + PROCESSING)</div>
          <div className="big" data-testid="telemetry-pending" data-count={String(t.pending)}>
            {t.pending}
          </div>
        </div>
        <div className="tile">
          <div className="muted small">Dispatcher</div>
          <div className="big" data-testid="telemetry-dispatcher" data-paused={String(t.dispatcher_paused)}>
            {t.dispatcher_paused ? 'หยุด' : 'ทำงาน'}
          </div>
        </div>
        <div className="tile">
          <div className="muted small">อัปเดตล่าสุด (เวลาเซิร์ฟเวอร์ UTC)</div>
          <div className="mono">{t.server_time}</div>
          {stale && <div className="notice error small">เชื่อมต่อไม่ได้ · แสดงค่าล่าสุด</div>}
        </div>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>upstream (X-Upstream)</th>
              <th>สถานะ</th>
              <th className="num">จำนวนคำตอบตั้งแต่ reset</th>
              <th>คำตอบล่าสุด</th>
            </tr>
          </thead>
          <tbody>
            {t.upstreams.map((u) => (
              <tr
                key={u.upstream}
                data-testid="upstream-row"
                data-upstream={u.upstream}
                data-state={u.state}
                data-count={String(u.count)}
              >
                <td className="mono">{u.upstream}</td>
                <td>
                  <span className={u.state === 'up' ? 'st st-OK' : 'st st-ERROR'}>{u.state}</span>
                </td>
                <td className="num">{u.count}</td>
                <td className="mono small">
                  {u.last_response_at ?? '—'}
                  {u.last_ok === false ? ' · ล้มเหลว' : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
