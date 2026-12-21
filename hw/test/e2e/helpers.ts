// Shared steps of TEST-PLAN.md section 2.1 (RESET · PAUSE/RESUME · SEED · WAITQ · LOGIN · UP · FINAL · ROWS)
import { test as base, expect, request as pwRequest, type APIRequestContext, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export { expect };
export const BASE = 'http://127.0.0.1:3430';
export const PASS = 'Hw-test-pass';
export const APP_DIR = path.resolve(__dirname, '../../app');
export const WEB_DIR = path.join(APP_DIR, 'web');
export const HW_DIR = path.resolve(__dirname, '../..');
export const REPO_DIR = path.resolve(HW_DIR, '..');
export const FX = path.join(APP_DIR, 'fixtures');
export const PROJECT = 'cwn-b-e2e';
export const FINAL_STATUSES = ['OK', 'WARN', 'ALERT', 'INVALID', 'ERROR'];
const BASE_IMG = fs.readFileSync(path.join(FX, 'i2_s21000_t21000_01.jpg'));
// TEST_KEY is read at run time (env, else hw/app/.env) and never written into the repo
export const TEST_KEY = process.env.TEST_KEY ?? /^TEST_KEY=(.*)$/m.exec(fs.readFileSync(path.join(APP_DIR, '.env'), 'utf8'))?.[1]?.trim() ?? '';
// Upload files the plan needs but app/scripts/make_fixtures.py does not make (G2 pair `_ok`, G6 `_p01`–`_p09`):
// copies of the base image under e2e/fixtures/ (mock reads only the file name)
export const EXTRA_FX = path.join(__dirname, 'fixtures');
fs.mkdirSync(EXTRA_FX, { recursive: true });
for (const n of ['ok', ...Array.from({ length: 9 }, (_, k) => `p0${k + 1}`)]) {
  const f = path.join(EXTRA_FX, `i2_s21000_t21000_${n}.jpg`);
  if (!fs.existsSync(f)) fs.writeFileSync(f, BASE_IMG);
}
const fxPath = (n: string) => (fs.existsSync(path.join(FX, n)) ? path.join(FX, n) : path.join(EXTRA_FX, n));

/** `i2_s21000_t21000_<suffix>.jpg` (TEST-DATA: always OK) */
export const B = (suffix: string) => `i2_s21000_t21000_${suffix}.jpg`;
export const range = (from: number, to: number, fmt: (i: number) => string) =>
  Array.from({ length: to - from + 1 }, (_, k) => fmt(from + k));
export const pad = (i: number, w: number) => String(i).padStart(w, '0');

// video-t0 marks when the page (and its video) started; rec() marks the start of the recorded part (GIF cut)
export const test = base.extend<{ page: Page }>({
  page: async ({ page }, use, testInfo) => {
    testInfo.annotations.push({ type: 'video-t0', description: String(Date.now()) });
    await use(page);
  },
});
export function rec() {
  test.info().annotations.push({ type: 'rec-start', description: String(Date.now()) });
}
export function metric(name: string, value: string | number) {
  test.info().annotations.push({ type: 'metric', description: `${name}=${value}` });
}

export function run(cmd: string, args: string[], opts: { cwd?: string; env?: NodeJS.ProcessEnv; shell?: boolean } = {}) {
  const r = spawnSync(cmd, args, { cwd: opts.cwd ?? APP_DIR, env: opts.env ?? process.env, encoding: 'utf8', shell: opts.shell ?? false, timeout: 300_000 });
  return { status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}`.replace(/\x1b\[[0-9;]*m/g, '') };
}
export const compose = (...args: string[]) => run('docker', ['compose', '-p', PROJECT, ...args]);

let bugModeCache: string | undefined;
/** BUG_MODE of the running web container (unit tests get the same value as the system under test) */
export function webBugMode() {
  if (bugModeCache === undefined) bugModeCache = compose('exec', '-T', 'web', 'printenv', 'BUG_MODE').out.trim() || '0';
  return bugModeCache;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** terminal-style evidence page for the GIF */
export async function showPre(page: Page, title: string, text: string, holdMs = 3000) {
  await page.setContent(
    `<html><body style="margin:0;background:#101418;color:#e6e6e6;font:15px/1.4 Consolas,monospace;padding:18px">` +
      `<div style="color:#7fd1ff;font-weight:bold;margin-bottom:10px">${esc(title)}</div><pre style="white-space:pre-wrap;margin:0">${esc(text)}</pre></body></html>`,
  );
  await page.waitForTimeout(holdMs);
}

// ---------- test API ----------
export async function reset() {
  const ctx = await pwRequest.newContext({ baseURL: BASE });
  const r = await ctx.post('/api/test/reset', { headers: { 'X-Test-Key': TEST_KEY }, timeout: 120_000 });
  expect(r.status(), 'RESET').toBe(200);
  const h = await ctx.get('/api/health');
  expect(h.status(), 'health').toBe(200);
  expect(await h.json()).toEqual({ status: 'ok' });
  await ctx.dispose();
}
export async function dispatcher(paused: boolean) {
  const ctx = await pwRequest.newContext({ baseURL: BASE });
  const r = await ctx.post('/api/test/dispatcher', { headers: { 'X-Test-Key': TEST_KEY }, data: { paused } });
  expect(r.status(), paused ? 'PAUSE' : 'RESUME').toBe(200);
  await ctx.dispose();
}

export async function apiAs(user?: string): Promise<APIRequestContext> {
  const ctx = await pwRequest.newContext({ baseURL: BASE });
  if (user) {
    const r = await ctx.post('/api/auth/login', { data: { username: user, password: PASS } });
    expect(r.status(), `api login ${user}`).toBe(200);
  }
  return ctx;
}

export function multipart(names: string[], urgent: boolean, buf: (name: string) => Buffer = () => BASE_IMG) {
  const fd = new FormData();
  for (const n of names) fd.append('files', new Blob([buf(n)], { type: n.endsWith('.png') ? 'image/png' : 'image/jpeg' }), n);
  if (urgent) fd.append('urgent', 'true'); // the /submit page sends urgent=true only when ticked
  return fd;
}

export type SeedItem = { id: string; file_name: string };
/** SEED(u, files, urgent?) — batches of <= 30 through POST /api/batches, every batch must be 201 */
export async function seed(user: string, names: string[], urgent = false, buf?: (name: string) => Buffer): Promise<SeedItem[]> {
  const ctx = await apiAs(user);
  const items: SeedItem[] = [];
  for (let i = 0; i < names.length; i += 30) {
    const r = await ctx.post('/api/batches', { multipart: multipart(names.slice(i, i + 30), urgent, buf) });
    expect(r.status(), `SEED ${user} batch ${i / 30 + 1}: ${await r.text()}`).toBe(201);
    items.push(...(await r.json()).items);
  }
  await ctx.dispose();
  return items;
}

/** WAITQ — read /results with reviewer1's cookie until every row has a final status */
export async function waitQ(expected?: number, timeout = 60_000) {
  const ctx = await apiAs('reviewer1');
  let statuses: string[] = [];
  await expect
    .poll(
      async () => {
        const html = await (await ctx.get('/results')).text();
        statuses = [...html.matchAll(/<tr[^>]*data-testid="result-row"[^>]*>/g)].map((m) => /data-status="([^"]*)"/.exec(m[0])?.[1] ?? '');
        return (expected === undefined || statuses.length === expected) && statuses.length > 0 && statuses.every((s) => FINAL_STATUSES.includes(s));
      },
      { timeout, intervals: [500], message: 'WAITQ' },
    )
    .toBe(true);
  await ctx.dispose();
  return statuses;
}

// ---------- browser steps ----------
export async function login(page: Page, user: string, pass = PASS) {
  await page.context().clearCookies(); // log out the previous account
  await page.goto('/login');
  await page.getByTestId('login-username').fill(user);
  await page.getByTestId('login-password').fill(pass);
  await page.getByTestId('login-submit').click();
  if (pass === PASS) await page.waitForURL((u) => u.pathname !== '/login');
}

/** UP(files, urgent?) — returns the POST /api/batches response the page sent itself */
export async function upload(page: Page, names: string[], urgent = false) {
  await page.goto('/submit');
  const input = page.getByTestId('submit-files');
  await input.setInputFiles(names.map(fxPath));
  expect(await input.evaluate((e: HTMLInputElement) => e.files?.length ?? 0), 'files attached').toBe(names.length);
  if (urgent) await page.getByTestId('submit-urgent').check();
  const [res] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/batches') && r.request().method() === 'POST', { timeout: 60_000 }),
    page.getByTestId('submit-send').click(),
  ]);
  return res;
}

export async function submitError(page: Page) {
  const l = page.getByTestId('submit-error');
  return (await l.count()) ? (await l.innerText()).trim() : '';
}

export type Row = Record<string, string>;
export async function readRows(page: Page): Promise<Row[]> {
  return page.getByTestId('result-row').evaluateAll((els) => els.map((e) => ({ ...(e as HTMLElement).dataset }) as Record<string, string>));
}
/** ROWS */
export async function rows(page: Page) {
  await page.goto('/results');
  return readRows(page);
}
/** FINAL(n) — at /results wait until n rows all have a final status */
export async function finalRows(page: Page, n: number, timeout = 10_000) {
  if (new URL(page.url()).pathname !== '/results') await page.goto('/results');
  let rs: Row[] = [];
  await expect
    .poll(
      async () => {
        rs = await readRows(page);
        return rs.length === n && rs.every((r) => FINAL_STATUSES.includes(r.status));
      },
      { timeout, intervals: [250], message: `FINAL(${n})` },
    )
    .toBe(true);
  return rs;
}

export async function expectDenied(page: Page, p: string) {
  await page.goto(p);
  await expect(page, `${p} -> /login`).toHaveURL((u) => u.pathname === '/login');
  await expect(page.locator('body')).toContainText('ไม่มีสิทธิ์');
}

export async function reportRow(page: Page, unit: string): Promise<Row> {
  return page.locator(`[data-testid="report-row"][data-unit="${unit}"]`).evaluate((e) => ({ ...(e as HTMLElement).dataset }) as Record<string, string>);
}

export const todayBangkok = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());

/** unit-level Test Case: `npm test -- -t <id>` in hw/app/web, exit 0 and exactly 1 passed test, output shown in the page */
export async function unitCase(page: Page, id: string) {
  const bug = webBugMode();
  rec();
  await showPre(page, `${id} · hw/app/web`, `$ npm test -- -t ${id}\n(running… BUG_MODE=${bug} = ค่าของ container web)`, 500);
  const r = run(`npm test -- -t ${id}`, [], { cwd: WEB_DIR, shell: true, env: { ...process.env, BUG_MODE: bug, NO_COLOR: '1', FORCE_COLOR: '0' } });
  const shown = r.out.split('\n').filter((l) => !/Vite config uses features|configLoader|ESM syntax|VITE_CONFIG_NATIVE/.test(l)).join('\n').trim();
  await showPre(page, `${id} · hw/app/web · exit code ${r.status}`, `$ BUG_MODE=${bug} npm test -- -t ${id}\n\n${shown}`);
  expect(r.status, 'exit code').toBe(0);
  expect(shown, 'exactly 1 passed test').toMatch(/Tests\s+1 passed\b/);
  expect(shown).not.toMatch(/\bfailed\b/i);
}
