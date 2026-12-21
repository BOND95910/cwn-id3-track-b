// README ขั้นที่ 6 · GPU scenes (evidence/gif/gpu-*.gif) against the web on OUR machine in GPU mode.
// Ported from item 10 (cwn-track-a 90-gpu-scenes.spec.ts, used on its 19 Dec GPU run). Each scene runs only when
// GPU_SCENE names it (a normal `npx playwright test` reports them as skipped), during the matching phase:
//
//   serve · C1        GPU_SCENE=e2e VAST_INSTANCE_ID=<id> HIDDEN_DIR=<hidden images> PW_JSON=results-gpu-e2e.json \
//                       npx playwright test 90-gpu-scenes.spec.ts
//                     ORDER10 defaults to the first 10 of ORDER = manifest ids sorted by sha256("<NONCE>:<id>")
//                     (hw/results/quality/manifest.csv · NONCE from ai/train/rr_common.py); set ORDER10="id1 … id10"
//                     to override. The 10 rows (item · status · request_id · upstream) are kept in the `e2e-rows`
//                     annotation of the JSON for results/deploy/E2E.md.
//   load · c3         start this right after `loadgen.py run --config c3` starts:
//                       GPU_SCENE=load VAST_INSTANCE_ID=<id> PW_JSON=results-gpu-load.json npx playwright test 90-gpu-scenes.spec.ts
//   failover          start this BEFORE `failover.py run`, with the t0 line piped into a local file:
//                       rm -f t0.txt; ssh <box> 'tail -n0 -F <failover log>' | grep --line-buffered t0_ms > t0.txt &
//                       GPU_SCENE=failover VAST_INSTANCE_ID=<id> FAILOVER_T0_FILE=t0.txt PW_JSON=results-gpu-failover.json \
//                         npx playwright test 90-gpu-scenes.spec.ts
//                     (or FAILOVER_T0=<t0_ms> when known). failover.py prints `failover t0_utc=… t0_ms=…` from
//                     on_start: the same t0 as failover_timeline.json. Item 10 guessed t0 from the launch time and
//                     missed run 1 (loadgen's clock started 12.7 s after launch). The PC clock must be NTP-synced:
//                     the scene compares the box's t0 with Date.now().
//   GIF               node make-gifs.mjs results-gpu-<scene>.json   -> evidence/gif/gpu-<scene>.gif (title's first word)
//
// Every scene checks the build-stamp: STUDENT_TAG (machine label) · AI_MODE gpu · Vast instance id.
// GPU_SCENE_MOCK=1 (rehearsal against the mock stack only) skips the AI_MODE=gpu and instance-id checks and seeds the
// 98-byte fixture (mock reads only the file name). The real VLM answers that fixture with HTTP 400 (seen 21 Dec: every
// row went `down`), so load and failover need SEED_DIR=<real receipt JPEGs> in GPU mode: public training images, never
// the hidden set; the fixture file names are kept, the bytes come from SEED_DIR in turn.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import type { Page } from '@playwright/test';
import { test, expect, rec, seed, login, B, range, pad, APP_DIR, HW_DIR } from './helpers';

const SCENE = process.env.GPU_SCENE ?? '';
const scene = (name: string) => (SCENE === name ? test : test.skip);
const MOCK = process.env.GPU_SCENE_MOCK === '1';
const VAST_ID = process.env.VAST_INSTANCE_ID ?? '';
const SEED_DIR = process.env.SEED_DIR ?? '';
const SEED = SEED_DIR ? fs.readdirSync(SEED_DIR).filter((n) => /\.jpe?g$/i.test(n)).map((n) => path.join(SEED_DIR, n)) : [];
let seedNext = 0;
function real(): ((name: string) => Buffer) | undefined {
  if (MOCK) return undefined;
  expect(SEED.length, 'SEED_DIR has real receipt JPEGs (GPU mode)').toBeGreaterThan(0);
  return () => fs.readFileSync(SEED[seedNext++ % SEED.length]);
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
const note = (type: string, description: string) => test.info().annotations.push({ type, description });

async function stamp(page: Page) {
  const s = page.getByTestId('build-stamp');
  await expect(s, 'build-stamp shows the machine label').toHaveAttribute('data-student-tag', process.env.STUDENT_TAG ?? /^hw-\d+b-[a-z0-9]{6}$/);
  if (!MOCK) {
    expect(VAST_ID, 'VAST_INSTANCE_ID set for the run').not.toBe('');
    await expect(s, 'build-stamp shows AI_MODE gpu').toHaveAttribute('data-ai-mode', 'gpu');
    await expect(s, 'build-stamp shows the Vast instance id').toHaveAttribute('data-instance-id', VAST_ID);
  }
  await s.scrollIntoViewIfNeeded();
}

type Up = { upstream: string; state: string; count: number };
const upstreamRows = (page: Page): Promise<Up[]> =>
  page.$$eval('[data-testid="upstream-row"]', (els) =>
    els.map((e) => ({ upstream: e.getAttribute('data-upstream')!, state: e.getAttribute('data-state')!, count: Number(e.getAttribute('data-count')) })),
  );
// README 2 แทร็ก: track B GPU 0 = 8001 · GPU 1 = 8002 (the mock stack uses the same ports)
const groups = (rows: Up[]) => ({ g0: rows.filter((r) => /:8001$/.test(r.upstream)), g1: rows.filter((r) => /:8002$/.test(r.upstream)) });
const sum = (rs: Up[]) => rs.reduce((s, r) => s + r.count, 0);

function order10(): string[] {
  if (process.env.ORDER10) return process.env.ORDER10.split(/\s+/).filter(Boolean);
  const nonce = /^NONCE = "(\w+)"/m.exec(fs.readFileSync(path.join(APP_DIR, 'ai/train/rr_common.py'), 'utf8'))![1];
  const [head, ...lines] = fs.readFileSync(path.join(HW_DIR, 'results/quality/manifest.csv'), 'utf8').replace(/^﻿/, '').trim().split(/\r?\n/);
  const col = head.split(',').map((h) => h.trim()).indexOf('id');
  const key = (id: string) => createHash('sha256').update(`${nonce}:${id}`).digest('hex');
  return lines.map((l) => l.split(',')[col].trim()).sort((a, b) => (key(a) < key(b) ? -1 : 1)).slice(0, 10);
}

scene('e2e')('gpu-e2e · C1: 10 items of ORDER through the web, both GPU groups up', async ({ page }) => {
  test.setTimeout(600_000);
  const dir = process.env.HIDDEN_DIR ?? '';
  expect(dir, 'HIDDEN_DIR set').not.toBe('');
  const ids = order10();
  expect(ids, 'ORDER10 has 10 ids').toHaveLength(10);
  note('order10', ids.join(' '));
  const files = ids.map((i) => {
    const f = fs.readdirSync(dir).find((n) => n.startsWith(i + '.') && !n.endsWith('.csv'));
    expect(f, `image for ${i} in HIDDEN_DIR`).toBeTruthy();
    return path.join(dir, f!);
  });
  await login(page, 'staff1');
  rec();
  await page.goto('/submit');
  await page.getByTestId('submit-files').setInputFiles(files);
  const [resp] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/batches') && r.request().method() === 'POST', { timeout: 120_000 }),
    page.getByTestId('submit-send').click(),
  ]);
  expect(resp.status(), 'submit 10 items').toBe(201);
  await page.goto('/results'); // refreshes itself every 1.5 s while items are pending
  const rows: Record<string, string | undefined>[] = [];
  for (const f of files.map((p) => path.basename(p))) {
    const row = page.locator(`[data-testid="result-row"][data-item="${f}"]`).first();
    await expect(row, `final ${f}`).toHaveAttribute('data-status', /^(OK|WARN|ALERT|INVALID|ERROR)$/, { timeout: 300_000 });
    rows.push(await row.evaluate((e) => ({ ...(e as HTMLElement).dataset })));
  }
  note('e2e-rows', JSON.stringify(rows.map((r) => ({ item: r.item, status: r.status, request_id: r.requestId, upstream: r.upstream }))));
  await stamp(page);
  await page.waitForTimeout(1500);
  await login(page, 'admin1');
  await page.goto('/telemetry');
  await page.waitForTimeout(1500);
  const g = groups(await upstreamRows(page));
  note('upstreams', JSON.stringify(g));
  await stamp(page);
  await page.waitForTimeout(2000);
  expect(g.g0.length && g.g0.every((r) => r.state === 'up'), 'GPU 0 group up').toBeTruthy();
  expect(g.g1.length && g.g1.every((r) => r.state === 'up'), 'GPU 1 group up').toBeTruthy();
  // C1a: the 10 request_ids must reach both GPU groups (last address of X-Upstream answered)
  const answered = rows.map((r) => (r.upstream ?? '').split(/\s*,\s*/).pop() ?? '');
  expect(answered.some((u) => u.endsWith(':8001')) && answered.some((u) => u.endsWith(':8002')), `both GPU groups in ${answered}`).toBe(true);
});

// loadgen talks to NGINX on the rented machine directly, so the web's counters move only with the web's own
// traffic: submit fixture receipts (not the hidden set) while the load runs, then wait until both counters rose
// (the VLM answers slower than item 10's detector while loadgen keeps both GPUs busy).
scene('load')('gpu-load · /telemetry during load c3: counters of both GPU groups rise', async ({ page }) => {
  test.setTimeout(240_000);
  await login(page, 'admin1');
  await page.goto('/telemetry'); // refreshes itself every second
  rec();
  const before = groups(await upstreamRows(page));
  await seed('staff1', range(1, 40, (i) => B(`load${pad(i, 2)}`)), false, real());
  let after = before;
  for (const end = Date.now() + 120_000; Date.now() < end; await sleep(1000)) {
    after = groups(await upstreamRows(page));
    if (sum(after.g0) > sum(before.g0) && sum(after.g1) > sum(before.g1)) break;
  }
  note('counts', JSON.stringify({ g0: [sum(before.g0), sum(after.g0)], g1: [sum(before.g1), sum(after.g1)] }));
  await stamp(page);
  await page.waitForTimeout(2000);
  expect(sum(after.g0), 'GPU 0 counter rises').toBeGreaterThan(sum(before.g0));
  expect(sum(after.g1), 'GPU 1 counter rises').toBeGreaterThan(sum(before.g1));
});

/** failover.py's t0 (epoch ms): FAILOVER_T0, else poll FAILOVER_T0_FILE for `t0_ms=<n>` (up to 15 min). */
async function failoverT0(): Promise<number> {
  if (process.env.FAILOVER_T0) return Number(process.env.FAILOVER_T0);
  const f = process.env.FAILOVER_T0_FILE ?? '';
  expect(f, 'FAILOVER_T0 or FAILOVER_T0_FILE set').not.toBe('');
  for (const end = Date.now() + 15 * 60_000; Date.now() < end; await sleep(200)) {
    const m = fs.existsSync(f) ? /t0_ms=(\d+)/.exec(fs.readFileSync(f, 'utf8')) : null;
    if (m) return Number(m[1]);
  }
  throw new Error(`no t0_ms= in ${f} within 15 min`);
}

// GPU 1 stops at second 30 of failover.py's clock. Web traffic answered by GPU 1 keeps it "up" until 30 s after
// its last answer (lib/telemetry.ts STALE_SECONDS) and NGINX (max_fails=1 fail_timeout=30s) stops sending web
// traffic to 8002 once loadgen has failed there, so the web rarely sees a failure (rule a): the scene relies on
// rule b. So (item 10's timing, which worked on 19 Dec): seed early (8 items = 2 groups × 4 dispatcher workers,
// answered by ~t+12 even under load), stay quiet until GPU 1 is stopped, then seed again from t+34: GPU 0 answers,
// GPU 1 cannot -> down by ~t+42.
scene('failover')('gpu-failover · /telemetry seconds 25–45: GPU 1 group goes down, GPU 0 keeps serving', async ({ page }) => {
  test.setTimeout(20 * 60_000);
  const t0 = await failoverT0();
  const s = () => (Date.now() - t0) / 1000;
  note('t0', `t0_ms=${t0} · picked up at t+${s().toFixed(1)}s`);
  // a stale t0 file (an earlier run) or a late start cannot get GPU 1 down by second 45
  expect(s(), 't0 picked up by t+10 s (fresh t0 file, scene started before failover.py)').toBeLessThan(10);
  expect(s(), 't0 not in the future (PC clock vs box clock)').toBeGreaterThan(-5);
  await sleep(t0 + 3_000 - Date.now()); // answers before ~t+4 could turn a row down (rule b) before second 30
  await seed('staff1', range(1, 8, (i) => B(`fo0_${i}`)), false, real());
  note('pre-window seed', `${s().toFixed(1)}s`);
  // the page stays blank until here: make-gifs.mjs starts the GIF at the rec() mark
  await sleep(t0 + 21_000 - Date.now());
  await login(page, 'admin1');
  await page.goto('/telemetry'); // refreshes itself every second
  await sleep(t0 + 24_000 - Date.now());
  rec();
  const seen: string[] = [];
  let g1UpBefore = false, g1DownAfter = false, g0Before = -1, g0After = -1, batch = 0;
  while (s() < 48) {
    if (s() >= 34 + 3 * batch) {
      const b = ++batch;
      await seed('staff1', range(1, 4, (i) => B(`fo${b}_${i}`)), false, real());
    }
    const g = groups(await upstreamRows(page));
    const at = s();
    if (g0Before < 0) g0Before = sum(g.g0);
    g0After = sum(g.g0);
    const all = (st: string) => g.g1.length > 0 && g.g1.every((r) => r.state === st);
    if (at < 30 && all('up')) g1UpBefore = true;
    if (at > 30 && at <= 45 && all('down')) g1DownAfter = true;
    seen.push(`${at.toFixed(1)}s g1=${g.g1.map((r) => r.state[0]).join('')} g0=${g.g0.map((r) => r.state[0]).join('')}/${sum(g.g0)}`);
    await stamp(page);
    await sleep(1000);
  }
  note('timeline', seen.join(' | '));
  expect(g1UpBefore, 'GPU 1 group up before second 30').toBeTruthy();
  expect(g1DownAfter, 'GPU 1 group down between seconds 30 and 45').toBeTruthy();
  expect(g0After, 'GPU 0 group keeps serving').toBeGreaterThan(g0Before);
});
