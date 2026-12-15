/**
 * /telemetry data (FR-12 · DESIGN 3.3). No receipt data in here (NFR-09).
 * Upstream names = X-Upstream values (resolved ip:port). Both configured upstreams are shown
 * from the start with count 0: AI_UPSTREAMS (comma list of host:port; default mock-ai-0:8001,
 * mock-ai-1:8002 in mock mode, 127.0.0.1:8001,127.0.0.1:8002 in gpu mode) is resolved by DNS
 * once and cached, so a stopped container keeps its row.
 *
 * state = down when the last request to it failed (last_ok = false) or it has no response in the
 * last 30 s while another upstream has one; otherwise up.
 */
import { lookup } from 'node:dns/promises';
import { query } from './db';

export const STALE_SECONDS = 30;

export interface UpstreamRow {
  upstream: string;
  state: 'up' | 'down';
  count: number;
  last_ok: boolean | null;
  last_response_at: string | null;
}

export interface Telemetry {
  pending: number;
  dispatcher_paused: boolean;
  upstreams: UpstreamRow[];
  server_time: string;
}

const CACHE = Symbol.for('receiptrush.telemetry.upstreams');
const g = globalThis as unknown as Record<symbol, Map<string, string> | undefined>;

function configured(): string[] {
  const env = process.env.AI_UPSTREAMS;
  const list = env
    ? env.split(',')
    : process.env.AI_MODE === 'gpu'
      ? ['127.0.0.1:8001', '127.0.0.1:8002']
      : ['mock-ai-0:8001', 'mock-ai-1:8002'];
  return list.map((s) => s.trim()).filter(Boolean);
}

/**
 * host:port -> ip:port (same form as nginx $upstream_addr). Re-resolved on every call so a recreated
 * mock container (new IP) is followed; the last good address is kept while the name does not
 * resolve (container stopped), so the row stays visible as `down`.
 */
async function resolveUpstreams(): Promise<string[]> {
  const cache = (g[CACHE] ??= new Map());
  const out: string[] = [];
  for (const hp of configured()) {
    const i = hp.lastIndexOf(':');
    const host = i > 0 ? hp.slice(0, i) : hp;
    const port = i > 0 ? hp.slice(i + 1) : '';
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) { out.push(hp); continue; }
    try {
      const a = await lookup(host, { family: 4 });
      cache.set(hp, `${a.address}:${port}`);
    } catch { /* not resolvable now (e.g. container stopped): keep the cached address */ }
    const v = cache.get(hp);
    if (v) out.push(v);
  }
  return out;
}

export async function telemetry(): Promise<Telemetry> {
  const [pendingRows, stateRows, stats, names, nowRows] = await Promise.all([
    query<{ n: number }>(
      `SELECT count(*)::int AS n FROM items WHERE urgent = false AND status IN ('QUEUED', 'PROCESSING')`,
    ),
    query<{ value: string }>(`SELECT value FROM system_state WHERE key = 'dispatcher_paused'`),
    query<{ upstream: string; response_count: number; last_ok: boolean | null; last_response_at: Date | null }>(
      'SELECT upstream, response_count, last_ok, last_response_at FROM upstream_stats',
    ),
    resolveUpstreams(),
    query<{ now: Date }>('SELECT now() AS now'),
  ]);
  const now = new Date(nowRows[0].now).getTime();
  const byName = new Map(stats.map((s) => [s.upstream, s]));
  const all = [...names, ...stats.map((s) => s.upstream).filter((u) => !names.includes(u))];
  const fresh = (t: Date | null) => t !== null && now - new Date(t).getTime() <= STALE_SECONDS * 1000;
  const freshCount = all.filter((u) => fresh(byName.get(u)?.last_response_at ?? null)).length;

  const upstreams = all.map((u) => {
    const s = byName.get(u);
    const isFresh = fresh(s?.last_response_at ?? null);
    const down = s?.last_ok === false || (!isFresh && freshCount > 0);
    return {
      upstream: u,
      state: down ? 'down' : 'up',
      count: s?.response_count ?? 0,
      last_ok: s?.last_ok ?? null,
      last_response_at: s?.last_response_at ? new Date(s.last_response_at).toISOString() : null,
    } satisfies UpstreamRow;
  });
  return {
    pending: pendingRows[0].n,
    dispatcher_paused: stateRows[0]?.value === 'true',
    upstreams,
    server_time: new Date(now).toISOString(),
  };
}
