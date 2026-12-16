/**
 * Outbox Dispatcher (DESIGN 1.3 · 1.4 · 2 · 3 · REQUIREMENTS FR-04 · FR-06 · G4 · G5).
 *
 * Runs as a loop inside the `web` process (no extra service). Start it once from
 * Next.js `instrumentation.ts` (nodejs runtime only):
 *
 *   if (process.env.NEXT_RUNTIME === 'nodejs') {
 *     const { startDispatcher } = await import('./dispatcher');
 *     startDispatcher();
 *   }
 *
 * - Pick: one row at a time in a short transaction, guarded by
 *   pg_advisory_xact_lock(8001) (shared with the pause / reset APIs), rows
 *   locked with FOR UPDATE SKIP LOCKED. G4: urgent first, at most 4 urgent in a
 *   row while a never-picked normal row waits. dispatch_seq is issued on the
 *   first pick only (retries keep it).
 * - Send: POST {AI_BASE_URL}/v1/chat/completions (DESIGN 2.2), image resized so
 *   the long side is IMAGE_SIZE, headers X-Item-Id / X-Item-Filename /
 *   X-Item-Attempt, Bearer AI_API_KEY, timeout 60 s.
 * - Result: lib/answer.convertResponse → lib/rules.classifyStatus. Failures
 *   (HTTP ≠ 200 · > 60 s · connection error · answer null) go back to QUEUED
 *   while attempts < 3, else ERROR (no 4th attempt).
 * - Telemetry: X-Request-Id / X-Upstream stored exactly as received;
 *   upstream_stats updated per DESIGN 3.3.
 *
 * Env: DATABASE_URL · AI_MODE (mock|gpu) · AI_BASE_URL · AI_API_KEY · AI_MODEL ·
 *      PROMPT_FILE · IMAGE_SIZE (default 1024) · UPLOAD_DIR · DISPATCHER_WORKERS (4)
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { PoolClient } from 'pg';
import { pool, withTransaction } from '../lib/db';
import { convertResponse, type Answer, type Raw } from '../lib/answer';
import { classifyStatus } from '../lib/rules';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Advisory lock shared by pick, pause/resume and reset (DESIGN 3.2 step 1). */
export const DISPATCH_LOCK_KEY = 8001;
/** G4: at most 4 urgent picks in a row while a normal row waits. */
export const MAX_URGENT_STREAK = 4;

/** G4: take urgent first unless a normal item waits and 4 urgent were just taken. */
export function preferUrgent(streak: number, normalWaiting: boolean): boolean {
  return !(normalWaiting && streak >= MAX_URGENT_STREAK);
}

/** Streak after a pick: only urgent items taken while a normal item waits count (no carry-over into a later batch). */
export function nextUrgentStreak(streak: number, pickedUrgent: boolean, normalWaiting: boolean): number {
  return pickedUrgent && normalWaiting ? streak + 1 : 0;
}
/** G5: total sends per item. */
export const MAX_ATTEMPTS = 3;
/**
 * G5 time limit. "59 s → ok · 60 s → ok · 61 s → fail": a reply that arrives
 * before 61 s (i.e. 60.x s) is still accepted; at 61 s the request is aborted.
 */
export const REQUEST_TIMEOUT_MS = 61_000;

const WORKERS = Math.max(1, Number(process.env.DISPATCHER_WORKERS ?? 4) || 4);
const IDLE_POLL_MS = 200;
const ERROR_BACKOFF_MS = 1_000;
const DEFAULT_IMAGE_SIZE = 1024;
const USER_TEXT = 'Read this receipt.';
const DEFAULT_PROMPT =
  'Read the receipt image. Reply with exactly one JSON object and nothing else, keys in this order: ' +
  '{"items": [{"name": "...", "qty": "...", "price": "..."}], "total": "..."}. ' +
  'Copy every amount exactly as printed. If the total cannot be read, use "total": null.';

// ---------------------------------------------------------------------------
// Process-wide singleton state (Next.js may load this module in several bundles)
// ---------------------------------------------------------------------------

interface DispatcherState {
  running: boolean;
  stopRequested: boolean;
  inflight: number;
  workers: Promise<void>[];
  idleWaiters: Array<() => void>;
  promptCache?: { file: string; mtimeMs: number; text: string };
  recovered: boolean;
}

const STATE_KEY = Symbol.for('receiptrush.dispatcher.state');
const g = globalThis as unknown as Record<symbol, DispatcherState | undefined>;
function state(): DispatcherState {
  if (!g[STATE_KEY]) {
    g[STATE_KEY] = {
      running: false,
      stopRequested: false,
      inflight: 0,
      workers: [],
      idleWaiters: [],
      recovered: false,
    };
  }
  return g[STATE_KEY]!;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const log = (...a: unknown[]) => console.log('[dispatcher]', ...a);
const warn = (...a: unknown[]) => console.error('[dispatcher]', ...a);

// ---------------------------------------------------------------------------
// Pick (G4)
// ---------------------------------------------------------------------------

export interface PickedItem {
  id: string;
  file_name: string;
  file_path: string;
  mime_type: string;
  urgent: boolean;
  dispatch_seq: number;
  attempts: number; // after increment: 1..3
}

interface Candidate {
  id: string;
  urgent: boolean;
  dispatch_seq: string | null;
}

async function readState(c: PoolClient, key: string): Promise<string | null> {
  const r = await c.query<{ value: string }>('SELECT value FROM system_state WHERE key = $1', [key]);
  return r.rows[0]?.value ?? null;
}

async function writeState(c: PoolClient, key: string, value: string): Promise<void> {
  await c.query(
    `INSERT INTO system_state (key, value) VALUES ($1, $2)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [key, value],
  );
}

/** Oldest never-picked QUEUED row of one lane, locked. */
async function lockFresh(c: PoolClient, urgent: boolean): Promise<Candidate | null> {
  const r = await c.query<Candidate>(
    `SELECT id, urgent, dispatch_seq FROM items
      WHERE status = 'QUEUED' AND dispatch_seq IS NULL AND urgent = $1
      ORDER BY enqueue_order ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED`,
    [urgent],
  );
  return r.rows[0] ?? null;
}

/**
 * Pick one row per DESIGN 3.2. Returns null when paused or nothing to do.
 * Exported for tests; the worker loop is the normal caller.
 */
export async function pickOne(): Promise<PickedItem | null> {
  return withTransaction(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock($1)', [DISPATCH_LOCK_KEY]);
    if ((await readState(c, 'dispatcher_paused')) === 'true') return null;

    // 1) retries first (keep seq, keep urgent_streak)
    const retry = await c.query<Candidate>(
      `SELECT id, urgent, dispatch_seq FROM items
        WHERE status = 'QUEUED' AND dispatch_seq IS NOT NULL
        ORDER BY dispatch_seq ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED`,
    );
    let row: Candidate | null = retry.rows[0] ?? null;
    let seq: number | null = row ? Number(row.dispatch_seq) : null;

    // 2) fresh row, G4 4:1
    if (!row) {
      const streak = Number((await readState(c, 'urgent_streak')) ?? '0') || 0;
      const normalWaiting =
        (
          await c.query(
            `SELECT 1 FROM items
              WHERE status = 'QUEUED' AND dispatch_seq IS NULL AND urgent = false
              LIMIT 1`,
          )
        ).rowCount! > 0;
      const urgentFirst = preferUrgent(streak, normalWaiting);
      row = (await lockFresh(c, urgentFirst)) ?? (await lockFresh(c, !urgentFirst));
      if (!row) return null;

      await writeState(c, 'urgent_streak', String(nextUrgentStreak(streak, row.urgent, normalWaiting)));
      const last = Number((await readState(c, 'last_dispatch_seq')) ?? '0') || 0;
      seq = last + 1;
      await writeState(c, 'last_dispatch_seq', String(seq));
    }

    const upd = await c.query<PickedItem>(
      `UPDATE items
          SET status = 'PROCESSING',
              attempts = attempts + 1,
              dispatch_seq = COALESCE(dispatch_seq, $2)
        WHERE id = $1
        RETURNING id, file_name, file_path, mime_type, urgent,
                  dispatch_seq::int AS dispatch_seq, attempts`,
      [row.id, seq],
    );
    return upd.rows[0] ?? null;
  });
}

// ---------------------------------------------------------------------------
// Request building (DESIGN 2.2)
// ---------------------------------------------------------------------------

function imageSize(): number {
  const n = Number(process.env.IMAGE_SIZE);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_IMAGE_SIZE;
}

function uploadDir(): string {
  return process.env.UPLOAD_DIR || path.join(process.cwd(), 'data', 'uploads');
}

function resolveFile(p: string): string {
  return path.isAbsolute(p) ? p : path.join(uploadDir(), p);
}

/** System prompt from PROMPT_FILE (same file as results/train/prompt.md). */
async function systemPrompt(): Promise<string> {
  const file = process.env.PROMPT_FILE;
  if (!file) return DEFAULT_PROMPT;
  const st = state();
  try {
    const stat = await fs.stat(file);
    if (st.promptCache && st.promptCache.file === file && st.promptCache.mtimeMs === stat.mtimeMs) {
      return st.promptCache.text;
    }
    const text = extractPrompt(await fs.readFile(file, 'utf8'));
    st.promptCache = { file, mtimeMs: stat.mtimeMs, text };
    return text;
  } catch (e) {
    warn(`PROMPT_FILE ${file} unreadable (${(e as Error).message}); using built-in draft prompt`);
    return DEFAULT_PROMPT;
  }
}

/** prompt.md may wrap the prompt in a code fence; otherwise use the whole text. */
export function extractPrompt(md: string): string {
  const m = /```[^\n]*\n([\s\S]*?)\n```/.exec(md);
  return (m ? m[1] : md).trim() || DEFAULT_PROMPT;
}

type SharpFn = (input: Buffer) => {
  rotate(): ReturnType<SharpFn>;
  resize(o: { width: number; height: number; fit: string; withoutEnlargement: boolean }): ReturnType<SharpFn>;
  jpeg(o: { quality: number }): ReturnType<SharpFn>;
  png(): ReturnType<SharpFn>;
  toBuffer(): Promise<Buffer>;
};
let sharpLoader: Promise<SharpFn | null> | null = null;
function loadSharp(): Promise<SharpFn | null> {
  if (!sharpLoader) {
    const name = 'sharp';
    sharpLoader = import(/* webpackIgnore: true */ /* turbopackIgnore: true */ name)
      .then((m: { default?: SharpFn }) => (m.default ?? (m as unknown as SharpFn)))
      .catch(() => {
        warn('module "sharp" not available; images are sent without resizing');
        return null;
      });
  }
  return sharpLoader;
}

/**
 * Long side → IMAGE_SIZE (never enlarged), as data URL. Bytes that cannot be
 * decoded (e.g. magic-byte-only mock fixtures) are sent unchanged: the mock
 * ignores the image, and a real model's rejection counts as a G5 failure.
 */
export async function imageDataUrl(file: string, mime: string): Promise<string> {
  const bytes = await fs.readFile(file);
  const isPng = mime === 'image/png';
  let out: Buffer = bytes;
  const sharp = await loadSharp();
  if (sharp) {
    const size = imageSize();
    try {
      const img = sharp(bytes)
        .rotate()
        .resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true });
      out = await (isPng ? img.png() : img.jpeg({ quality: 92 })).toBuffer();
    } catch (e) {
      if (process.env.AI_MODE === 'gpu') warn(`resize failed for ${path.basename(file)}: ${(e as Error).message}`);
      out = bytes;
    }
  }
  return `data:${isPng ? 'image/png' : 'image/jpeg'};base64,${out.toString('base64')}`;
}

/** Header-safe file name (HTTP headers are Latin-1; encode anything else). */
function headerFilename(name: string): string {
  return /^[\x20-\x7e]*$/.test(name) ? name : encodeURIComponent(name);
}

function aiUrl(): string {
  const base = (process.env.AI_BASE_URL || 'http://nginx:8080').replace(/\/+$/, '');
  return base.endsWith('/v1') ? `${base}/chat/completions` : `${base}/v1/chat/completions`;
}

// ---------------------------------------------------------------------------
// Call (G5 timing) and result
// ---------------------------------------------------------------------------

interface CallResult {
  httpStatus: number | null; // null = no HTTP response (connect error / timeout)
  requestId: string | null;
  upstream: string | null;
  raw: Raw | null;
  answer: Answer | null;
  error: string | null;
}

export async function callAi(item: PickedItem): Promise<CallResult> {
  const out: CallResult = { httpStatus: null, requestId: null, upstream: null, raw: null, answer: null, error: null };
  let body: string;
  try {
    body = JSON.stringify({
      model: process.env.AI_MODEL || 'receiptrush-vlm',
      temperature: 0,
      max_tokens: 512,
      logprobs: true,
      top_logprobs: 1,
      stream: false,
      messages: [
        { role: 'system', content: await systemPrompt() },
        {
          role: 'user',
          content: [
            { type: 'image_url', image_url: { url: await imageDataUrl(resolveFile(item.file_path), item.mime_type) } },
            { type: 'text', text: USER_TEXT },
          ],
        },
      ],
    });
  } catch (e) {
    out.error = `image: ${(e as Error).message}`;
    return out;
  }

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), REQUEST_TIMEOUT_MS);
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Item-Id': item.id,
      'X-Item-Filename': headerFilename(item.file_name),
      'X-Item-Attempt': String(item.attempts),
    };
    const key = process.env.AI_API_KEY;
    if (key) headers.Authorization = `Bearer ${key}`;

    const res = await fetch(aiUrl(), { method: 'POST', headers, body, signal: ac.signal });
    out.httpStatus = res.status;
    out.requestId = res.headers.get('x-request-id');
    out.upstream = res.headers.get('x-upstream');
    const text = await res.text(); // body read is inside the 60 s budget too
    if (res.status !== 200) {
      out.error = `HTTP ${res.status}`;
      return out;
    }
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      out.error = 'response is not JSON';
      return out;
    }
    const conv = convertResponse(json);
    out.raw = conv.raw;
    out.answer = conv.answer;
    if (!conv.answer) {
      out.error = conv.raw.finish_reason === 'length' ? 'answer cut at max_tokens' : 'answer not parseable';
    }
    return out;
  } catch (e) {
    out.error = ac.signal.aborted
      ? `timeout > ${REQUEST_TIMEOUT_MS / 1000 - 1} s`
      : `connect: ${(e as Error).message}`;
    return out;
  } finally {
    clearTimeout(timer);
  }
}

/** Split X-Upstream ("a, b" on NGINX retry; " : " between upstream groups). */
export function splitUpstreams(header: string | null): string[] {
  if (!header) return [];
  return header
    .split(/\s*,\s*|\s+:\s+/)
    .map((s) => s.trim())
    .filter((s) => s !== '' && s !== '-');
}

/**
 * DESIGN 3.3: the last address answered (count + 1, last_ok = HTTP 200);
 * earlier addresses failed to connect (last_ok = false, no count).
 * NGINX 502/504 with addresses = no upstream answered → all last_ok = false.
 */
async function updateUpstreamStats(c: PoolClient, r: CallResult): Promise<void> {
  const addrs = splitUpstreams(r.upstream);
  if (addrs.length === 0 || r.httpStatus === null) return;
  const nginxGaveUp = r.httpStatus === 502 || r.httpStatus === 504;
  const failed = nginxGaveUp ? addrs : addrs.slice(0, -1);
  for (const a of failed) {
    await c.query(
      `INSERT INTO upstream_stats (upstream, response_count, last_ok, updated_at)
       VALUES ($1, 0, false, now())
       ON CONFLICT (upstream) DO UPDATE SET last_ok = false, updated_at = now()`,
      [a],
    );
  }
  if (!nginxGaveUp) {
    await c.query(
      `INSERT INTO upstream_stats (upstream, response_count, last_ok, last_response_at, updated_at)
       VALUES ($1, 1, $2, now(), now())
       ON CONFLICT (upstream) DO UPDATE
         SET response_count = upstream_stats.response_count + 1,
             last_ok = EXCLUDED.last_ok,
             last_response_at = now(),
             updated_at = now()`,
      [addrs[addrs.length - 1], r.httpStatus === 200],
    );
  }
}

async function saveResult(item: PickedItem, r: CallResult): Promise<void> {
  await withTransaction(async (c) => {
    // same lock as reset: a reset that already cleared the tables wins
    await c.query('SELECT pg_advisory_xact_lock($1)', [DISPATCH_LOCK_KEY]);
    const live = await c.query(
      `SELECT 1 FROM items WHERE id = $1 AND status = 'PROCESSING' AND attempts = $2 FOR UPDATE`,
      [item.id, item.attempts],
    );
    if (live.rowCount === 0) return; // row gone (reset) or already finished

    await updateUpstreamStats(c, r);

    if (r.answer) {
      const status = classifyStatus(r.answer); // R1-R4 + G7
      await c.query(
        `UPDATE items
            SET status = $2, original_status = $2,
                total = $3, n_items = $4, sum_items = $5, conf_pct = $6,
                raw = $7::jsonb, x_upstream = $8, request_id = $9,
                error_message = NULL, completed_at = now()
          WHERE id = $1`,
        [
          item.id,
          status,
          r.answer.total,
          r.answer.n_items,
          r.answer.sum_items,
          r.answer.conf_pct,
          JSON.stringify(r.raw),
          r.upstream,
          r.requestId,
        ],
      );
      return;
    }

    if (item.attempts < MAX_ATTEMPTS) {
      // G5: back to the queue, dispatch_seq kept
      await c.query(
        `UPDATE items
            SET status = 'QUEUED', x_upstream = $2, request_id = $3, error_message = $4,
                raw = COALESCE($5::jsonb, raw)
          WHERE id = $1`,
        [item.id, r.upstream, r.requestId, r.error, r.raw ? JSON.stringify(r.raw) : null],
      );
    } else {
      // G5: third failure → ERROR, answer null, no 4th send
      await c.query(
        `UPDATE items
            SET status = 'ERROR', original_status = 'ERROR',
                total = NULL, n_items = NULL, sum_items = NULL, conf_pct = NULL,
                raw = COALESCE($5::jsonb, raw), x_upstream = $2, request_id = $3,
                error_message = $4, completed_at = now()
          WHERE id = $1`,
        [item.id, r.upstream, r.requestId, r.error, r.raw ? JSON.stringify(r.raw) : null],
      );
    }
  });
}

/** Pick + send + save one item. Returns false when nothing was picked. */
export async function dispatchOnce(): Promise<boolean> {
  const st = state();
  // count as in-flight before picking so waitForIdle() cannot miss a pick
  st.inflight++;
  try {
    const item = await pickOne();
    if (!item) return false;
    const r = await callAi(item);
    if (r.error) log(`item ${item.id} seq=${item.dispatch_seq} attempt ${item.attempts}/${MAX_ATTEMPTS} failed: ${r.error}`);
    try {
      await saveResult(item, r);
    } catch (e) {
      // e.g. a total too large for bigint: count it as a failed send (G5) so the item still ends, never stays PROCESSING
      const error = `save failed: ${(e as Error).message}`;
      log(`item ${item.id} seq=${item.dispatch_seq} attempt ${item.attempts}/${MAX_ATTEMPTS} ${error}`);
      await saveResult(item, { ...r, answer: null, error });
    }
    return true;
  } finally {
    st.inflight--;
    if (st.inflight === 0) {
      const ws = st.idleWaiters.splice(0);
      ws.forEach((w) => w());
    }
  }
}

// ---------------------------------------------------------------------------
// Crash recovery: rows left PROCESSING by a previous process count as failed sends
// ---------------------------------------------------------------------------

async function recoverStale(): Promise<void> {
  await withTransaction(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock($1)', [DISPATCH_LOCK_KEY]);
    const r1 = await c.query(
      `UPDATE items SET status = 'QUEUED', error_message = 'interrupted (web restart)'
        WHERE status = 'PROCESSING' AND attempts < $1`,
      [MAX_ATTEMPTS],
    );
    const r2 = await c.query(
      `UPDATE items SET status = 'ERROR', original_status = 'ERROR',
              error_message = 'interrupted (web restart)', completed_at = now()
        WHERE status = 'PROCESSING' AND attempts >= $1`,
      [MAX_ATTEMPTS],
    );
    if ((r1.rowCount ?? 0) + (r2.rowCount ?? 0) > 0) {
      log(`recovered ${r1.rowCount} → QUEUED, ${r2.rowCount} → ERROR`);
    }
  });
}

// ---------------------------------------------------------------------------
// Loop control
// ---------------------------------------------------------------------------

async function workerLoop(n: number): Promise<void> {
  const st = state();
  while (!st.stopRequested) {
    try {
      const did = await dispatchOnce();
      if (!did) await sleep(IDLE_POLL_MS);
    } catch (e) {
      warn(`worker ${n}: ${(e as Error).message}`);
      await sleep(ERROR_BACKOFF_MS);
    }
  }
}

/** Start the dispatcher loop once per process (idempotent). */
export function startDispatcher(): void {
  const st = state();
  if (st.running) return;
  st.running = true;
  st.stopRequested = false;
  log(`starting ${WORKERS} workers · AI_MODE=${process.env.AI_MODE || 'mock'} · ${aiUrl()} · IMAGE_SIZE=${imageSize()}`);
  const boot = (async () => {
    if (!st.recovered) {
      for (;;) {
        try {
          await recoverStale();
          st.recovered = true;
          break;
        } catch (e) {
          if (st.stopRequested) return;
          warn(`waiting for database: ${(e as Error).message}`);
          await sleep(2_000);
        }
      }
    }
    await Promise.all(Array.from({ length: WORKERS }, (_, i) => workerLoop(i + 1)));
  })();
  st.workers = [boot];
}

/** Stop the loop (process shutdown / tests). Waits for in-flight items. */
export async function stopDispatcher(): Promise<void> {
  const st = state();
  if (!st.running) return;
  st.stopRequested = true;
  await Promise.all(st.workers);
  st.workers = [];
  st.running = false;
}

export function inflightCount(): number {
  return state().inflight;
}

/**
 * Resolve when no item is being picked/sent/saved in this process.
 * Reset API: set dispatcher_paused = true (under lock 8001) → waitForIdle() →
 * clear tables → dispatcher_paused = false.
 */
export function waitForIdle(timeoutMs = 120_000): Promise<boolean> {
  const st = state();
  if (st.inflight === 0) return Promise.resolve(true);
  return new Promise((resolve) => {
    const t = setTimeout(() => {
      const i = st.idleWaiters.indexOf(done);
      if (i >= 0) st.idleWaiters.splice(i, 1);
      resolve(false);
    }, timeoutMs);
    function done() {
      clearTimeout(t);
      resolve(true);
    }
    st.idleWaiters.push(done);
  });
}

/** Pause / resume (system_state.dispatcher_paused) under the dispatcher lock. */
export async function setDispatcherPaused(paused: boolean): Promise<void> {
  await withTransaction(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock($1)', [DISPATCH_LOCK_KEY]);
    await writeState(c, 'dispatcher_paused', paused ? 'true' : 'false');
  });
}

export async function isDispatcherPaused(): Promise<boolean> {
  const r = await pool().query<{ value: string }>(
    `SELECT value FROM system_state WHERE key = 'dispatcher_paused'`,
  );
  return r.rows[0]?.value === 'true';
}
