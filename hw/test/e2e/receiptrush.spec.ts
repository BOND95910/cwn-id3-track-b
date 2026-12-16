// One test() per Test Case of hw/test/TEST-PLAN.md section 4 (TC-G5-7/8 live in g5-slow.spec.ts, TC-FO-1 runs last)
import fs from 'node:fs';
import path from 'node:path';
import { request as pwRequest, type Page } from '@playwright/test';
import {
  test, expect, rec, metric, reset, dispatcher, seed, waitQ, login, upload, submitError, readRows, rows, finalRows,
  expectDenied, reportRow, todayBangkok, unitCase, showPre, apiAs, multipart, compose, run, B, range, pad,
  APP_DIR, HW_DIR, REPO_DIR, BASE, TEST_KEY, type Row,
} from './helpers';

test.beforeEach(async () => {
  await reset();
});
// hold the final screen so the GIF shows the end state
test.afterEach(async ({ page }) => {
  if (!page.isClosed()) await page.waitForTimeout(1500);
});

const W = (s: string) => `i2_s500000_t500000_${s}.jpg`; // TEST-DATA: always WARN (R1)
const LOG = path.join(APP_DIR, 'logs', 'nginx_access.log');
const logLines = () => (fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean) : []);
const byItem = (rs: Row[], item: string) => rs.find((r) => r.item === item)!;

// ---------------- 4.1 R1–R4 · G7 · Mock ----------------
const R_CASES: [string, string, string, Row][] = [
  ['TC-R1-1', 'R1 ต่ำกว่าเส้น T = 499,999', 'i2_s499999_t499999.jpg', { status: 'OK', originalStatus: 'OK', attempts: '1' }],
  ['TC-R1-2', 'R1 เท่ากับเส้น T = 500,000', 'i2_s500000_t500000.jpg', { status: 'WARN' }],
  ['TC-R1-3', 'R1 สูงกว่าเส้น T = 500,001', 'i2_s500001_t500001.jpg', { status: 'WARN' }],
  ['TC-R2-1', 'R2 ด้านขาด ต่าง 999', 'i2_s99001_t100000.jpg', { status: 'OK' }],
  ['TC-R2-2', 'R2 ด้านขาด ต่าง 1,000 (1% พอดี)', 'i2_s99000_t100000.jpg', { status: 'OK' }],
  ['TC-R2-3', 'R2 ด้านขาด ต่าง 1,001', 'i2_s98999_t100000.jpg', { status: 'WARN' }],
  ['TC-R2-4', 'R2 ด้านเกิน ต่าง 999', 'i2_s100999_t100000.jpg', { status: 'OK' }],
  ['TC-R2-5', 'R2 ด้านเกิน ต่าง 1,000 (1% พอดี)', 'i2_s101000_t100000.jpg', { status: 'OK' }],
  ['TC-R2-6', 'R2 ด้านเกิน ต่าง 1,001', 'i2_s101001_t100000.jpg', { status: 'WARN' }],
  ['TC-R3-1', 'R3 ต่ำกว่าเส้น I = 0', 'i0_s0_t21000.jpg', { status: 'ALERT' }],
  ['TC-R3-2', 'R3 เท่ากับเส้น I = 1', 'i1_s21000_t21000.jpg', { status: 'OK' }],
  ['TC-R3-3', 'R3 สูงกว่าเส้น I = 2', 'i2_s21000_t21000.jpg', { status: 'OK' }],
  ['TC-R4-1', 'R4 ต่ำกว่าเส้น T = null', 'i2_s21000_t0.jpg', { status: 'INVALID', attempts: '1' }],
  ['TC-R4-2', 'R4 เท่ากับเส้น T = 1', 'i1_s1_t1.jpg', { status: 'OK' }],
  ['TC-R4-3', 'R4 สูงกว่าเส้น T = 2', 'i1_s2_t2.jpg', { status: 'OK' }],
  ['TC-PRI-1', 'G7 เข้า R1 · R2 · R3', 'i0_s0_t600000.jpg', { status: 'ALERT' }],
  ['TC-PRI-2', 'G7 เข้า R3 · R4', 'i0_s0_t0.jpg', { status: 'INVALID' }],
  ['TC-MOCK-1', 'ชื่อไฟล์ไม่ตรงรูปแบบ', 'lunch.jpg', { status: 'OK', item: 'lunch.jpg' }],
  ['TC-MOCK-2', 'ข้อความต่อท้ายชื่อไฟล์', 'i2_s500000_t500000_a.jpg', { status: 'WARN' }],
];
for (const [id, name, file, exp] of R_CASES) {
  test(`${id} ${name}`, async ({ page }) => {
    rec();
    await login(page, 'staff1');
    const res = await upload(page, [file]);
    expect(res.status(), 'POST /api/batches').toBe(201);
    const [row] = await finalRows(page, 1);
    for (const [k, v] of Object.entries(exp)) expect(row[k], `data-${k}`).toBe(v);
  });
}

// ---------------- 4.2 auth · G12 ----------------
test('TC-AUTH-1 เข้าสู่ระบบครบ 4 บัญชี', async ({ page }) => {
  rec();
  const home: Record<string, string> = { staff1: '/submit', staff2: '/submit', reviewer1: '/results', admin1: '/telemetry' };
  for (const [u, p] of Object.entries(home)) {
    await login(page, u);
    expect(new URL(page.url()).pathname, `${u} left /login`).not.toBe('/login');
    expect(await page.getByTestId('login-error').count(), 'login-error hidden').toBe(0);
    await page.goto(p);
    expect(new URL(page.url()).pathname, `${u} opens ${p}`).toBe(p);
    await page.context().clearCookies();
  }
});

test('TC-AUTH-2 รหัสผ่านผิด', async ({ page }) => {
  rec();
  const resP = page.waitForResponse((r) => r.url().endsWith('/api/auth/login'));
  await login(page, 'staff1', 'Wrong-pass');
  expect((await resP).status(), 'POST /api/auth/login').toBe(401);
  await expect(page.getByTestId('login-error')).toHaveText(/\S/);
  expect(new URL(page.url()).pathname).toBe('/login');
  await page.goto('/results');
  await expect(page).toHaveURL((u) => u.pathname === '/login');
});

async function g12Prep() {
  const s1 = await seed('staff1', [B('01'), B('02')]);
  await seed('staff2', [B('03')]);
  await waitQ(3);
  return s1;
}

test('TC-G12-1 สิทธิ์ staff1', async ({ page }) => {
  await g12Prep();
  rec();
  await login(page, 'staff1');
  await page.goto('/submit');
  await expect(page.getByTestId('submit-files')).toHaveCount(1);
  const rs = await rows(page);
  expect(rs).toHaveLength(2);
  for (const r of rs) expect(r.unit).toBe('U1');
  expect(await page.getByTestId('override-open').count()).toBe(0);
  await expectDenied(page, '/report');
  await expectDenied(page, '/telemetry');
});

test('TC-G12-2 สิทธิ์ staff2 ไม่เห็นใบของ U1', async ({ page }) => {
  await g12Prep();
  rec();
  await login(page, 'staff2');
  const rs = await rows(page);
  expect(rs).toHaveLength(1);
  expect(rs[0].unit).toBe('U2');
  expect(rs.filter((r) => r.unit === 'U1')).toHaveLength(0);
  expect(await page.getByTestId('override-open').count()).toBe(0);
  await expectDenied(page, '/report');
  await expectDenied(page, '/telemetry');
});

test('TC-G12-3 สิทธิ์ reviewer1', async ({ page }) => {
  await g12Prep();
  rec();
  await login(page, 'reviewer1');
  const rs = await rows(page);
  expect(rs).toHaveLength(3);
  expect(rs.filter((r) => r.unit === 'U1')).toHaveLength(2);
  expect(rs.filter((r) => r.unit === 'U2')).toHaveLength(1);
  expect(await page.getByTestId('override-open').count()).toBe(3);
  await page.goto('/report');
  const units = await page.getByTestId('report-row').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.unit));
  expect(units.sort()).toEqual(['U1', 'U2']);
  await expectDenied(page, '/submit');
  await expectDenied(page, '/telemetry');
});

test('TC-G12-4 สิทธิ์ admin1 และ API ที่ห้าม', async ({ page }) => {
  const s1 = await g12Prep();
  rec();
  await login(page, 'admin1');
  await page.goto('/telemetry');
  await expect(page.getByTestId('telemetry-pending')).toBeVisible();
  await expect(page.getByTestId('upstream-row')).toHaveCount(2);
  expect(await page.getByTestId('result-row').count()).toBe(0);
  expect(await page.locator('body').innerText()).not.toContain('i2_s21000_t21000');
  for (const p of ['/submit', '/results', '/report']) await expectDenied(page, p);
  const batch = await page.request.post('/api/batches', { multipart: multipart([B('04')], false) });
  const ovr = await page.request.post(`/api/items/${s1[0].id}/override`, { data: { status: 'OK', reason: 'fixed total' } });
  await showPre(page, 'TC-G12-4 · API ด้วย cookie ของ admin1', `POST /api/batches (${B('04')}) -> ${batch.status()}\nPOST /api/items/${s1[0].id}/override {"status":"OK","reason":"fixed total"} -> ${ovr.status()}`);
  expect(batch.status(), 'admin1 POST /api/batches').toBe(403);
  expect(ovr.status(), 'admin1 override').toBe(403);
});

test('TC-G12-5 ภาพใบเสร็จเปิดได้เฉพาะผู้มีสิทธิ์', async ({ page }) => {
  await seed('staff1', [B('01')]);
  await waitQ(1);
  rec();
  await login(page, 'staff1');
  await page.goto('/results');
  const src = (await page.getByTestId('result-row').first().locator('img').getAttribute('src'))!;
  expect(src).toBeTruthy();
  const a = await page.request.get(src);
  const anon = await pwRequest.newContext({ baseURL: BASE });
  const b = await anon.get(src, { maxRedirects: 0 });
  const c = await (await apiAs('staff2')).get(src);
  const d = await (await apiAs('admin1')).get(src);
  const bLoc = b.headers()['location'] ?? '';
  await showPre(
    page,
    `TC-G12-5 · GET ${src}`,
    `(ก) staff1      -> ${a.status()} ${a.headers()['content-type']}\n(ข) ไม่ล็อกอิน    -> ${b.status()} ${bLoc}\n(ค) staff2      -> ${c.status()}\n(ง) admin1      -> ${d.status()}`,
  );
  expect(a.status()).toBe(200);
  expect(a.headers()['content-type']).toContain('image/jpeg');
  expect(b.status() === 401 || (b.status() >= 300 && b.status() < 400 && bLoc.includes('/login')), `anonymous ${b.status()} ${bLoc}`).toBe(true);
  expect(c.status(), 'staff2').toBe(403);
  expect(d.status(), 'admin1').toBe(403);
});

// ---------------- 4.3 G1 · G2 · G3 ----------------
test('TC-G1-1 G1 ขอบล่าง 0 ไฟล์', async ({ page }) => {
  rec();
  await login(page, 'staff1');
  await page.goto('/submit');
  const statuses: number[] = [];
  page.on('response', (r) => {
    if (r.url().endsWith('/api/batches') && r.request().method() === 'POST') statuses.push(r.status());
  });
  await page.getByTestId('submit-send').click();
  await expect(page.getByTestId('submit-error')).toHaveText(/\S/);
  await page.waitForTimeout(1000);
  for (const s of statuses) expect(s, 'API answer for 0 files').toBe(422);
  expect(await rows(page)).toHaveLength(0);
});

const G13: [string, string, string[], boolean, number, number, string?][] = [
  // id, name, files, urgent, http, rows, text in submit-error
  ['TC-G1-2', 'G1 ขอบล่าง 1 ไฟล์', [B('01')], false, 201, 1],
  ['TC-G1-3', 'G1 ขอบล่าง 2 ไฟล์', [B('01'), B('02')], false, 201, 2],
  ['TC-G1-4', 'G1 ขอบบน 29 ไฟล์', range(1, 29, (i) => B(pad(i, 2))), false, 201, 29],
  ['TC-G1-5', 'G1 ขอบบน 30 ไฟล์', range(1, 30, (i) => B(pad(i, 2))), false, 201, 30],
  ['TC-G1-6', 'G1 ขอบบน 31 ไฟล์', range(1, 31, (i) => B(pad(i, 2))), false, 422, 0],
  ['TC-G2-2', 'G2 ขนาด 5,242,880 ไบต์ (พอดี 5 MB)', ['i2_s21000_t21000_5mb.png', B('ok')], false, 201, 2],
  ['TC-G2-3', 'G2 ขนาด 5,242,881 ไบต์ (เกิน 1 ไบต์)', ['i2_s21000_t21000_o5mb.png', B('ok')], false, 422, 0, 'i2_s21000_t21000_o5mb.png'],
  ['TC-G2-4', 'G2 ไฟล์ข้อความตั้งชื่อ .jpg', ['fake.jpg', B('ok')], false, 422, 0, 'fake.jpg'],
  ['TC-G2-5', 'G2 ไฟล์ PDF', ['receipt.pdf', B('ok')], false, 422, 0, 'receipt.pdf'],
  ['TC-G3-1', 'G3 ด่วน 4 ใบ', range(1, 4, (i) => B(`u${i}`)), true, 201, 4],
  ['TC-G3-2', 'G3 ด่วน 5 ใบ', range(1, 5, (i) => B(`u${i}`)), true, 201, 5],
  ['TC-G3-3', 'G3 ด่วน 6 ใบ', range(1, 6, (i) => B(`u${i}`)), true, 422, 0],
];
test('TC-G2-1 G2 ขนาด 5,242,879 ไบต์ (PNG)', async ({ page }) => {
  rec();
  await login(page, 'staff1');
  const res = await upload(page, ['i2_s21000_t21000_u5mb.png', B('ok')]);
  expect(res.status()).toBe(201);
  const rs = await finalRows(page, 2);
  for (const r of rs) expect(r.status, r.item).toBe('OK');
});
for (const [id, name, files, urgent, http, nRows, errText] of G13) {
  test(`${id} ${name}`, async ({ page }) => {
    rec();
    await login(page, 'staff1');
    const res = await upload(page, files, urgent);
    expect(res.status(), 'POST /api/batches').toBe(http);
    const err = await submitError(page);
    if (http === 201) expect(err, 'submit-error empty').toBe('');
    else expect(err, 'submit-error').toMatch(/\S/);
    if (errText) expect(err).toContain(errText);
    const rs = await rows(page);
    expect(rs, 'ROWS').toHaveLength(nRows);
    if (id === 'TC-G1-5') for (const r of rs) expect(r.urgent).toBe('false');
    if (urgent && http === 201) for (const r of rs) expect(r.urgent).toBe('true');
  });
}

// ---------------- 4.4 Outbox · G4 · G5 ----------------
test('TC-Q-1 Outbox บันทึก QUEUED เมื่อ Dispatcher หยุด', async ({ page }) => {
  await dispatcher(true);
  try {
    rec();
    await login(page, 'staff1');
    const res = await upload(page, [B('01'), B('02'), B('03')]);
    expect(res.status()).toBe(201);
    const rs = await rows(page);
    expect(rs).toHaveLength(3);
    for (const r of rs) {
      expect(r.status).toBe('QUEUED');
      expect(r.seq, 'data-seq empty').toBe('');
      expect(r.attempts).toBe('0');
    }
  } finally {
    await dispatcher(false);
  }
});

const bySeq = (rs: Row[]) => [...rs].sort((a, b) => Number(a.seq) - Number(b.seq));

test('TC-G4-1 G4 ลำดับ 4 : 1 เมื่อมีปกติรอ', async ({ page }) => {
  await dispatcher(true);
  await seed('staff1', range(1, 10, (i) => B(`n${pad(i, 2)}`)));
  await seed('staff1', range(1, 5, (i) => B(`u${pad(i, 2)}`)), true);
  await seed('staff1', range(6, 10, (i) => B(`u${pad(i, 2)}`)), true);
  await dispatcher(false);
  await waitQ(20);
  rec();
  await login(page, 'staff1');
  const rs = bySeq(await rows(page));
  expect(rs).toHaveLength(20);
  expect(rs.map((r) => Number(r.seq))).toEqual(Array.from({ length: 20 }, (_, k) => k + 1));
  const pattern = rs.map((r) => (r.urgent === 'true' ? 'U' : 'N')).join('');
  expect(pattern).toBe('UUUUNUUUUNUUNNNNNNNN');
  expect(rs[4].item).toBe(B('n01'));
  expect(rs[9].item).toBe(B('n02'));
  expect(rs.slice(12).map((r) => r.item)).toEqual(range(3, 10, (i) => B(`n${pad(i, 2)}`)));
  expect(rs.filter((r) => r.urgent === 'true').map((r) => r.item)).toEqual(range(1, 10, (i) => B(`u${pad(i, 2)}`)));
  // no more than 4 urgent in a row while a normal item is still waiting
  let streak = 0;
  rs.forEach((r, i) => {
    streak = r.urgent === 'true' ? streak + 1 : 0;
    if (rs.slice(i + 1).some((x) => x.urgent === 'false')) expect(streak, `urgent streak at seq ${r.seq}`).toBeLessThanOrEqual(4);
  });
  const n03 = Number(byItem(rs, B('n03')).seq);
  for (const r of rs.filter((x) => x.urgent === 'true')) expect(Number(r.seq)).toBeLessThan(n03);
  for (const r of rs) expect(r.status).toBe('OK');
});

test('TC-G4-2 G4 ไม่มีปกติรอ ด่วนติดกันกี่ใบก็ได้', async ({ page }) => {
  await dispatcher(true);
  await seed('staff1', range(1, 5, (i) => B(`u${pad(i, 2)}`)), true);
  await seed('staff1', [B('u06')], true);
  await dispatcher(false);
  await waitQ(6);
  rec();
  await login(page, 'staff1');
  const rs = bySeq(await rows(page));
  expect(rs.map((r) => r.seq)).toEqual(['1', '2', '3', '4', '5', '6']);
  for (const r of rs) expect(r.urgent).toBe('true');
  expect(rs.map((r) => r.item)).toEqual(range(1, 6, (i) => B(`u${pad(i, 2)}`)));
});

test('TC-G5-1 G5 fail2 และ poison ในชุดเดียว', async ({ page }) => {
  rec();
  await login(page, 'staff1');
  const res = await upload(page, [B('01'), B('fail2'), B('poison')]);
  expect(res.status()).toBe(201);
  const rs = await finalRows(page, 3);
  expect(byItem(rs, B('01'))).toMatchObject({ status: 'OK', attempts: '1' });
  expect(byItem(rs, B('fail2'))).toMatchObject({ status: 'OK', attempts: '3' });
  expect(byItem(rs, B('poison'))).toMatchObject({ status: 'ERROR', attempts: '3', originalStatus: 'ERROR' });
  for (const r of rs) expect(Number(r.attempts)).toBeLessThanOrEqual(3);
});

test('TC-G5-2 ส่งไฟล์ที่ ERROR ใหม่เป็นรายการใหม่', async ({ page }) => {
  await seed('staff1', [B('poison')]);
  expect(await waitQ(1)).toEqual(['ERROR']);
  rec();
  await login(page, 'staff1');
  const res = await upload(page, [B('poison')]);
  expect(res.status(), 'not rejected as duplicate').toBe(201);
  const newId = (await res.json()).items[0].id;
  const rs = await finalRows(page, 2, 15_000);
  expect(rs.map((r) => r.item)).toEqual([B('poison'), B('poison')]);
  expect(rs[0].requestId).not.toBe(rs[1].requestId);
  expect(rs[0].seq).not.toBe(rs[1].seq);
  expect(rs[0].id, 'new row on top').toBe(newId);
});

test('TC-G5-3 unit: ล้ม 1 ครั้งแล้วครั้งที่ 2 สำเร็จ', async ({ page }) => unitCase(page, 'TC-G5-3'));
test('TC-G5-4 unit: คำตอบจบที่ 59 วินาที', async ({ page }) => unitCase(page, 'TC-G5-4'));
test('TC-G5-5 unit: คำตอบจบที่ 60 วินาที พอดี', async ({ page }) => unitCase(page, 'TC-G5-5'));
test('TC-G5-6 unit: คำตอบจบที่ 61 วินาที', async ({ page }) => unitCase(page, 'TC-G5-6'));

// ---------------- 4.5 G6 ----------------
async function fillQueue(p: number) {
  await dispatcher(true);
  await seed('staff1', range(1, p, (i) => B(`q${pad(i, 3)}`)));
}
const G6: [string, string, number, number, number, string | null, number][] = [
  // id, name, P, n, http, Retry-After, ROWS
  ['TC-G6-1', 'G6 P + n = 199', 198, 1, 201, null, 199],
  ['TC-G6-2', 'G6 P + n = 200', 199, 1, 201, null, 200],
  ['TC-G6-3', 'G6 P + n = 201', 200, 1, 429, '60', 200],
  ['TC-G6-4', 'G6 Retry-After ที่ P + n = 207', 200, 7, 429, '60', 200],
  ['TC-G6-5', 'G6 Retry-After ที่ P + n = 208', 200, 8, 429, '60', 200],
  ['TC-G6-6', 'G6 Retry-After ที่ P + n = 209', 200, 9, 429, '120', 200],
];
for (const [id, name, P, n, http, retryAfter, nRows] of G6) {
  test(`${id} ${name}`, async ({ page }) => {
    await fillQueue(P);
    try {
      rec();
      await login(page, 'staff1');
      const res = await upload(page, range(1, n, (i) => B(`p${pad(i, 2)}`)));
      expect(res.status(), 'POST /api/batches').toBe(http);
      if (retryAfter) {
        expect(res.headers()['retry-after'], 'Retry-After').toBe(retryAfter);
        expect(await submitError(page), 'submit-error').toMatch(/\S/);
      }
      expect(await rows(page), 'ROWS').toHaveLength(nRows);
    } finally {
      await dispatcher(false);
    }
  });
}

test('TC-G6-7 G6 ชุดด่วนไม่ถูกนับและไม่ถูกปฏิเสธ', async ({ page }) => {
  await fillQueue(200);
  try {
    rec();
    await login(page, 'staff1');
    const urgent = range(1, 5, (i) => B(`u${i}`));
    const res = await upload(page, urgent, true);
    expect(res.status()).toBe(201);
    const rs = await rows(page);
    expect(rs).toHaveLength(205);
    const fresh = rs.filter((r) => urgent.includes(r.item));
    expect(fresh).toHaveLength(5);
    for (const r of fresh) expect(r.urgent).toBe('true');
    await login(page, 'admin1');
    await page.goto('/telemetry');
    await expect(page.getByTestId('telemetry-pending')).toHaveText('200');
  } finally {
    await dispatcher(false);
  }
});

// ---------------- 4.6 G8 ----------------
async function g8Prep() {
  const [item] = await seed('staff1', ['i2_s500000_t500000_a.jpg']);
  expect(await waitQ(1)).toEqual(['WARN']);
  return item;
}
async function override(page: Page, item: string, status: string, reason: string) {
  await page.goto('/results');
  const row = page.locator(`[data-testid="result-row"][data-item="${item}"]`);
  await row.getByTestId('override-open').click();
  await page.getByTestId('override-status').selectOption(status);
  await page.getByTestId('override-reason').fill(reason);
  await page.getByTestId('override-submit').click();
  return row;
}
const G8_ITEM = 'i2_s500000_t500000_a.jpg';

for (const [id, name, reason, accept] of [
  ['TC-G8-1', 'G8 เหตุผล 9 ตัวอักษร', '  fix total  ', false],
  ['TC-G8-2', 'G8 เหตุผล 10 ตัวอักษร', ' fix totals ', true],
  ['TC-G8-3', 'G8 เหตุผล 11 ตัวอักษร', 'fixed total', true],
  ['TC-G8-4', 'G8 เหตุผลภาษาไทยสั้น แก้แล้ว', 'แก้แล้ว', false],
  ['TC-G8-5', 'G8 นับ code point ภาษาไทย 10 ตัว', 'ยอดอ่านผิด', true],
] as [string, string, string, boolean][]) {
  test(`${id} ${name}`, async ({ page }) => {
    const item = await g8Prep();
    rec();
    await login(page, 'reviewer1');
    const row = await override(page, G8_ITEM, 'OK', reason);
    if (accept) {
      await expect(row).toHaveAttribute('data-status', 'OK');
      const err = page.getByTestId('override-error');
      if (await err.count()) await expect(err).toHaveText(/^\s*$/);
      await expect(row).toHaveAttribute('data-original-status', 'WARN');
    } else {
      await expect(page.getByTestId('override-error')).toHaveText(/\S/);
      const [r] = await rows(page);
      expect(r.status).toBe('WARN');
      if (id === 'TC-G8-1') expect(r.originalStatus).toBe('WARN');
    }
    if (id === 'TC-G8-2') {
      const q = (sql: string) => compose('exec', '-T', 'db', 'psql', '-U', 'receiptrush', '-d', 'receiptrush', '-At', '-F', '|', '-c', sql);
      const db = q(`select prev_status, new_status, reason, overridden_by, created_at from item_overrides where item_id = '${item.id}'`);
      const rev = q(`select id from users where username = 'reviewer1'`);
      await showPre(page, 'TC-G8-2 · ตรวจเสริม item_overrides (docker compose exec db psql)', `prev_status|new_status|reason|overridden_by|created_at\n${db.out}\nreviewer1 id = ${rev.out}`);
      const lines = db.out.trim().split('\n').filter(Boolean);
      expect(lines, 'item_overrides rows').toHaveLength(1);
      const [prev, next, why, by, at] = lines[0].split('|');
      expect(prev).toBe('WARN');
      expect(next).toBe('OK');
      expect(why).toBe('fix totals');
      expect(by).toBe(rev.out.trim());
      expect(at).toBeTruthy();
    }
  });
}

test('TC-G8-6 G8 ผู้ไม่ใช่ผู้ตรวจทานแก้ผลไม่ได้', async ({ page }) => {
  const item = await g8Prep();
  rec();
  await login(page, 'staff1');
  await page.goto('/results');
  const buttons = await page.getByTestId('override-open').count();
  const body = { data: { status: 'OK', reason: 'fixed total' } };
  const s1 = (await page.request.post(`/api/items/${item.id}/override`, body)).status();
  const s2 = (await (await apiAs('staff2')).post(`/api/items/${item.id}/override`, body)).status();
  const a1 = (await (await apiAs('admin1')).post(`/api/items/${item.id}/override`, body)).status();
  await showPre(page, 'TC-G8-6 · POST /api/items/<id>/override {"status":"OK","reason":"fixed total"}', `override-open (staff1) = ${buttons}\nstaff1 -> ${s1}\nstaff2 -> ${s2}\nadmin1 -> ${a1}`, 1500);
  await login(page, 'reviewer1');
  const [r] = await rows(page);
  expect(buttons).toBe(0);
  expect([s1, s2, a1]).toEqual([403, 403, 403]);
  expect(r.status).toBe('WARN');
});

// ---------------- 4.7 report G9 · G10 · G11 ----------------
async function openReport(page: Page) {
  rec();
  await login(page, 'reviewer1');
  await page.goto('/report');
  return reportRow(page, 'U1');
}
const T0 = 'i2_s21000_t0.jpg';

test('TC-RPT-1 รายงานเปิดมาเป็นวันนี้ แผนกละ 1 แถว', async ({ page }) => {
  await seed('staff1', [B('01'), B('02')]);
  await seed('staff2', [B('03')]);
  await waitQ(3);
  const u1 = await openReport(page);
  await expect(page.getByTestId('report-date')).toHaveValue(todayBangkok());
  const units = await page.getByTestId('report-row').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.unit));
  expect(units.sort()).toEqual(['U1', 'U2']);
  expect(u1).toMatchObject({ total: '2', nOk: '2' });
  expect((await reportRow(page, 'U2')).total).toBe('1');
});

const G9G10: [string, string, string[], Row][] = [
  ['TC-G9-1', 'G9 ตัวหาร 0 → NA', [T0, B('poison')], { okRate: 'NA', alert: 'none', total: '2', nInvalid: '1', nError: '1' }],
  ['TC-G9-2', 'G9 ตัวหาร 1 → 100.0', [T0, B('poison'), B('k001')], { okRate: '100.0', alert: 'none', total: '3' }],
  ['TC-G9-3', 'G9 ตัวหาร 2 → 50.0', [T0, B('poison'), B('k001'), W('w01')], { okRate: '50.0', alert: 'red', total: '4', nWarn: '1' }],
];
for (const [id, name, files, exp] of G9G10) {
  test(`${id} ${name}`, async ({ page }) => {
    await seed('staff1', files);
    await waitQ(files.length);
    expect(await openReport(page)).toMatchObject(exp);
  });
}

test('TC-G9-4 unit: การปัด 79.94 · 79.95 · 79.96', async ({ page }) => unitCase(page, 'TC-G9-4'));

const ks = (n: number) => range(1, n, (i) => B(`k${pad(i, 3)}`));
const ws = (n: number) => range(1, n, (i) => W(`w${pad(i, 2)}`));
const G10: [string, string, string[], Row][] = [
  ['TC-G10-1', 'G10 อัตรา 79.9 → แดง', [...ks(107), ...ws(27)], { okRate: '79.9', alert: 'red', total: '134' }],
  ['TC-G10-2', 'G10 อัตรา 80.0 → ไม่แดง', [...ks(4), ...ws(1)], { okRate: '80.0', alert: 'none', total: '5' }],
  ['TC-G10-3', 'G10 อัตรา 80.1 → ไม่แดง', [...ks(109), ...ws(27)], { okRate: '80.1', alert: 'none', total: '136' }],
];
for (const [id, name, files, exp] of G10) {
  test(`${id} ${name}`, async ({ page }) => {
    await seed('staff1', files);
    await waitQ(files.length);
    expect(await openReport(page)).toMatchObject(exp);
  });
}

test('TC-G10-4 ไม่นับ INVALID และเปลี่ยนตามการแก้ผล', async ({ page }) => {
  await seed('staff1', [...ks(4), ...ws(1), T0]);
  await waitQ(6);
  expect(await openReport(page)).toMatchObject({ okRate: '80.0', alert: 'none', nInvalid: '1', total: '6' });
  const row = await override(page, B('k001'), 'WARN', ' fix totals ');
  await expect(row).toHaveAttribute('data-status', 'WARN');
  await page.goto('/report');
  expect(await reportRow(page, 'U1')).toMatchObject({ okRate: '60.0', alert: 'red', nOk: '3', nWarn: '2', total: '6' });
});

test('TC-G11-1 G11 CSV ตรง report-row', async ({ page }) => {
  await seed('staff1', [...ks(4), ...ws(1), T0]);
  await seed('staff2', [B('k050')]);
  await waitQ(7);
  await openReport(page);
  const today = todayBangkok();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('report-export-csv').click()]);
  const file = test.info().outputPath('report.csv');
  await dl.saveAs(file);
  const text = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
  const rowsCsv = text.split(/\r?\n/).filter((l) => l !== '');
  const dataRows = await page.getByTestId('report-row').evaluateAll((els) => els.map((e) => ({ ...(e as HTMLElement).dataset })));
  await showPre(page, `TC-G11-1 · ${dl.suggestedFilename()}`, `${text}\n\nreport-row:\n${dataRows.map((d) => JSON.stringify(d)).join('\n')}`);
  expect(dl.suggestedFilename()).toBe(`receiptrush-report-${today}.csv`);
  expect(rowsCsv[0]).toBe('date,unit,total,ok,warn,alert,invalid,error,ok_rate');
  expect(rowsCsv.slice(1).sort()).toEqual([`${today},U1,6,4,1,0,1,0,80.0`, `${today},U2,1,1,0,0,0,0,100.0`]);
  for (const line of rowsCsv.slice(1)) {
    const [date, unit, total, ok, warn, alert, invalid, error, okRate] = line.split(',');
    const d = dataRows.find((x) => x.unit === unit)!;
    expect(date).toBe(today);
    expect([total, ok, warn, alert, invalid, error, okRate]).toEqual([d.total, d.nOk, d.nWarn, d.nAlert, d.nInvalid, d.nError, d.okRate]);
    expect(Number(total)).toBe(Number(ok) + Number(warn) + Number(alert) + Number(invalid) + Number(error));
  }
});

// ---------------- 4.8 results · telemetry · LB ----------------
test('TC-RES-1 result-row มี data-* ครบ 9 ตัว', async ({ page }) => {
  rec();
  await login(page, 'staff1');
  const files = [B('01'), 'i2_s500000_t500000_a.jpg', 'i0_s0_t21000.jpg'];
  expect((await upload(page, files)).status()).toBe(201);
  const rs = await finalRows(page, 3);
  expect(rs.map((r) => r.item).sort()).toEqual([...files].sort());
  const expStatus: Record<string, string> = { [files[0]]: 'OK', [files[1]]: 'WARN', [files[2]]: 'ALERT' };
  for (const r of rs) {
    expect(r.unit).toBe('U1');
    expect(r.urgent).toBe('false');
    expect(r.status).toBe(expStatus[r.item]);
    expect(r.originalStatus).toBe(r.status);
    expect(r.attempts).toBe('1');
    expect(r.upstream).toMatch(/^\d+\.\d+\.\d+\.\d+:800[12](, \d+\.\d+\.\d+\.\d+:800[12])*$/);
    expect(r.requestId).toMatch(/^[0-9a-f]{32}$/);
  }
  expect(rs.map((r) => r.seq).sort()).toEqual(['1', '2', '3']);
});

test('TC-RES-2 300 แถวในหน้าเดียว รายการใหม่อยู่บน', async ({ page }) => {
  await seed('staff1', range(1, 180, (i) => B(`r${pad(i, 3)}`)));
  // the plan's prep (300 normal items back to back) would hit the G6 cap of 200 (seen in a trial run: 429 at P = 173),
  // so the staff1 items are drained before staff2 submits; assertions unchanged
  await waitQ(180, 120_000);
  await seed('staff2', range(181, 300, (i) => B(`r${pad(i, 3)}`)));
  await waitQ(300, 120_000);
  rec();
  await login(page, 'reviewer1');
  await page.goto('/results');
  const rs = await readRows(page);
  const u = new URL(page.url());
  expect(u.pathname).toBe('/results');
  expect(u.search).toBe('');
  expect(rs).toHaveLength(300);
  expect(rs[0].item).toBe(B('r300'));
  expect(rs[299].item).toBe(B('r001'));
  expect(rs.filter((r) => r.unit === 'U1')).toHaveLength(180);
  expect(rs.filter((r) => r.unit === 'U2')).toHaveLength(120);
  expect(await page.getByTestId('override-open').count()).toBe(300);
  await page.mouse.wheel(0, 20000);
  await page.waitForTimeout(800);
});

test('TC-RES-3 สถานะที่มีปัญหามีสีต่างจาก OK', async ({ page }) => {
  const files = [B('01'), 'i2_s500000_t500000_a.jpg', 'i0_s0_t21000.jpg', T0, B('poison')];
  await seed('staff1', files);
  await waitQ(5);
  rec();
  await login(page, 'reviewer1');
  await page.goto('/results');
  const colors = await page.getByTestId('result-row').evaluateAll((els) =>
    Object.fromEntries(els.map((e) => [(e as HTMLElement).dataset.status, getComputedStyle(e).backgroundColor])),
  );
  // evidence only (not asserted): colour of the status badge inside each row
  const badges = await page.getByTestId('result-row').evaluateAll((els) =>
    Object.fromEntries(els.map((e) => { const b = e.querySelector('.st'); return [(e as HTMLElement).dataset.status, b ? `${getComputedStyle(b).backgroundColor} / ${getComputedStyle(b).color}` : '-']; })),
  );
  await page.waitForTimeout(1000);
  test.info().annotations.push({ type: 'colors', description: JSON.stringify({ row: colors, badge: badges }) });
  for (const s of ['WARN', 'ALERT', 'INVALID', 'ERROR']) expect(colors[s], `row background ${s} vs OK ${colors.OK}`).not.toBe(colors.OK);
});

test('TC-TEL-1 telemetry-pending นับเฉพาะใบปกติ', async ({ page }) => {
  await dispatcher(true);
  try {
    await seed('staff1', [B('01'), B('02'), B('03')]);
    await seed('staff1', [B('u1'), B('u2')], true);
    rec();
    await login(page, 'admin1');
    await page.goto('/telemetry');
    await expect(page.getByTestId('telemetry-pending')).toHaveText('3');
    const ups = page.getByTestId('upstream-row');
    await expect(ups).toHaveCount(2);
    for (const u of await ups.all()) {
      await expect(u).toHaveAttribute('data-upstream', /\S/);
      await expect(u).toHaveAttribute('data-state', /^(up|down)$/);
      await expect(u).toHaveAttribute('data-count', '0');
    }
    expect(await page.getByTestId('result-row').count()).toBe(0);
    expect(await page.locator('body').innerText()).not.toContain('i2_s21000_t21000');
  } finally {
    await dispatcher(false);
  }
});

test('TC-LB-1 กระจายงาน 2 upstream และล็อก NGINX', async ({ page }) => {
  const n0 = logLines().length;
  rec();
  await login(page, 'staff1');
  expect((await upload(page, range(1, 30, (i) => B(`lb${pad(i, 2)}`)))).status()).toBe(201);
  const rs = await finalRows(page, 30);
  await login(page, 'admin1');
  await page.goto('/telemetry');
  const ups = await page.getByTestId('upstream-row').evaluateAll((els) => els.map((e) => ({ ...(e as HTMLElement).dataset })));
  const fresh = logLines().slice(n0);
  const addrs = [...new Set(fresh.flatMap((l) => (l.split('|')[2] ?? '').split(', ')))];
  const ids = rs.map((r) => r.requestId);
  const hits = ids.map((id) => fresh.filter((l) => l.startsWith(`${id}|`)).length);
  await showPre(
    page,
    'TC-LB-1 · upstream-row + hw/app/logs/nginx_access.log (บรรทัดหลัง N0)',
    `upstream-row: ${ups.map((u) => `${u.upstream} ${u.state} count=${u.count}`).join(' · ')}\nN0=${n0} · บรรทัดใหม่ ${fresh.length}\nupstream ในล็อก: ${addrs.join(' · ')}\nrequest-id 30 ค่า พบในล็อก (ครั้ง): ${hits.join(',')}\n\n${fresh.slice(0, 8).join('\n')}\n…`,
  );
  expect(ups).toHaveLength(2);
  for (const u of ups) expect(Number(u.count), u.upstream).toBeGreaterThan(0);
  expect(ups.reduce((s, u) => s + Number(u.count), 0)).toBe(30);
  expect(addrs.some((a) => a.endsWith(':8001')) && addrs.some((a) => a.endsWith(':8002')), `log upstreams ${addrs}`).toBe(true);
  for (const l of fresh) expect(l.endsWith('hw-3b-x8wala'), l).toBe(true);
  expect(hits, 'each request id exactly once').toEqual(ids.map(() => 1));
});

test('TC-PERF-1 ชุด 30 ใบได้สถานะสุดท้ายภายใน 60 วินาที', async ({ page }) => {
  rec();
  await login(page, 'staff1');
  const res = await upload(page, range(1, 30, (i) => B(pad(i, 2))));
  expect(res.status()).toBe(201);
  const t0 = Date.now();
  const rs = await finalRows(page, 30, 60_000);
  const secs = (Date.now() - t0) / 1000;
  metric('perf_seconds', secs.toFixed(1));
  expect(secs).toBeLessThanOrEqual(60);
  for (const r of rs) expect(r.status).toBe('OK');
});

// ---------------- 4.9 system · build-stamp · security ----------------
test('TC-BS-1 build-stamp ทุกหน้า', async ({ page }) => {
  const head = run('git', ['-C', REPO_DIR, 'rev-parse', '--short', 'HEAD']).out.trim();
  const check = async (where: string) => {
    const bs = page.getByTestId('build-stamp');
    await expect(bs, where).toHaveCount(1);
    const d = await bs.evaluate((e) => ({ ...(e as HTMLElement).dataset }));
    expect(d.studentTag, where).toBe('hw-3b-x8wala');
    expect(d.aiMode, where).toBe('mock');
    expect(d.commit, `${where} commit vs git rev-parse --short HEAD`).toBe(head);
    expect(d.commit).toMatch(/^[0-9a-f]{7}$/);
    expect(d.serverUtc, where).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/);
    expect(Math.abs(Date.parse(d.serverUtc) - Date.now()), `${where} server-utc drift`).toBeLessThanOrEqual(120_000);
  };
  rec();
  await page.goto('/login');
  await check('/login');
  await login(page, 'staff1');
  for (const p of ['/submit', '/results']) {
    await page.goto(p);
    await check(p);
  }
  await login(page, 'reviewer1');
  await page.goto('/report');
  await check('/report');
  await login(page, 'admin1');
  await page.goto('/telemetry');
  await check('/telemetry');
});

test('TC-ENV-1 เปิดระบบและ health', async ({ page }) => {
  // e2e/env-up.sh ran `cp .env.example .env && docker compose up -d --build` and timed GET /api/health
  const upFile = path.join(__dirname, 'env-up.json');
  expect(fs.existsSync(upFile), 'run e2e/env-up.sh first').toBe(true);
  const up = JSON.parse(fs.readFileSync(upFile, 'utf8'));
  rec();
  const ps = compose('ps', '--services');
  const envLines = fs.readFileSync(path.join(APP_DIR, '.env'), 'utf8').split(/\r?\n/).filter((l) => /^(AI_MODE|BUG_MODE)=/.test(l));
  const h = await page.request.get('/api/health');
  const hBody = await h.text();
  metric('health_seconds', up.seconds);
  await showPre(
    page,
    'TC-ENV-1 · hw/app (docker compose -p cwn-b-e2e)',
    `$ cp .env.example .env && docker compose up -d --build   # e2e/env-up.sh ${up.started}\nGET /api/health -> ${up.status} ${up.body}  หลังคำสั่งจบ ${up.seconds} วินาที\n\n$ docker compose ps --services\n${ps.out.trim()}\n\n$ grep -E '^(AI_MODE|BUG_MODE)=' .env\n${envLines.join('\n')}\n\n$ curl http://127.0.0.1:3430/api/health\n${h.status()} ${hBody}`,
  );
  expect(up.status).toBe(200);
  expect(JSON.parse(up.body)).toEqual({ status: 'ok' });
  expect(up.seconds).toBeLessThanOrEqual(600);
  expect(ps.out.trim().split(/\r?\n/).sort()).toEqual(['db', 'mock-ai-0', 'mock-ai-1', 'nginx', 'web']);
  expect(envLines).toEqual(expect.arrayContaining(['AI_MODE=mock', 'BUG_MODE=0']));
  expect(h.status()).toBe(200);
  expect(JSON.parse(hBody)).toEqual({ status: 'ok' });
});

test('TC-ENV-2 Test API ต้องมี X-Test-Key', async ({ page }) => {
  rec();
  const url = 'http://127.0.0.1:3430/api/test/reset';
  const curl = (...h: string[]) => run('curl', ['-s', '-o', process.platform === 'win32' ? 'NUL' : '/dev/null', '-w', '%{http_code}', '-X', 'POST', url, ...h]).out.trim();
  const a = curl();
  const b = curl('-H', 'X-Test-Key: wrong');
  const c = curl('-H', `X-Test-Key: ${TEST_KEY}`);
  await showPre(
    page,
    'TC-ENV-2 · POST /api/test/reset',
    `$ curl -s -o /dev/null -w '%{http_code}' -X POST ${url}\n${a}\n$ curl ... -H 'X-Test-Key: wrong'\n${b}\n$ curl ... -H "X-Test-Key: $TEST_KEY"\n${c}`,
  );
  expect([a, b, c]).toEqual(['403', '403', '200']);
});

test('TC-SEC-1 NGINX ตรวจ Bearer', async ({ page }) => {
  rec();
  // the key is read from the container env and never printed
  const js =
    "const H=[{},{Authorization:'Bearer wrong'},{Authorization:'Bearer '+process.env.AI_API_KEY}];" +
    "(async()=>{for(const h of H){const r=await fetch('http://nginx:8080/v1/models',{headers:h});console.log(r.status+' '+r.headers.get('x-request-id'))}})()";
  const r = compose('exec', '-T', 'web', 'node', '-e', js);
  const out = r.out.trim().split(/\r?\n/).filter((l) => /^\d{3} /.test(l));
  await new Promise((res) => setTimeout(res, 500));
  const lines = logLines();
  const logOf = (id: string) => lines.find((l) => l.startsWith(`${id}|`)) ?? '(ไม่พบ)';
  await showPre(
    page,
    'TC-SEC-1 · docker compose exec web node -e "fetch(\'http://nginx:8080/v1/models\',{headers:H})"',
    `H = {} · {Authorization:'Bearer wrong'} · {Authorization:'Bearer $AI_API_KEY'}\n\nstatus request_id\n${out.join('\n')}\n\nnginx_access.log ($request_id|$msec|$upstream_addr|…):\n${out.map((l) => logOf(l.split(' ')[1])).join('\n')}`,
  );
  expect(out.map((l) => l.split(' ')[0])).toEqual(['401', '401', '200']);
  for (const l of out.slice(0, 2)) expect(logOf(l.split(' ')[1]).split('|')[2], 'upstream of rejected request').toBe('-');
});

// ---------------- 4.10 unit · phase M ----------------
test('TC-AMT-1 unit: แปลงยอดเงินเป็นจำนวนเต็ม', async ({ page }) => unitCase(page, 'TC-AMT-1'));
test('TC-PARSE-4 unit: คำตอบถูกตัดเพราะถึง max_tokens', async ({ page }) => unitCase(page, 'TC-PARSE-4'));
test('TC-CONF-1 unit: conf_pct จาก logprobs ของค่า total', async ({ page }) => unitCase(page, 'TC-CONF-1'));

for (const [id, name] of [
  ['TC-M-1', 'train-config.json และ split.json ตามค่าประจำข้อ'],
  ['TC-M-2', 'model-card.json และเวลาเทรน'],
]) {
  test(`${id} ${name}`, async ({ page }) => {
    test.skip(!fs.existsSync(path.join(HW_DIR, 'results/train/train-config.json')), 'รอระยะ M');
    rec();
    const r = run('python', ['-I', path.join(__dirname, 'check_m.py'), id], { cwd: HW_DIR });
    await showPre(page, `${id} · python -I test/e2e/check_m.py ${id}`, r.out);
    expect(r.status).toBe(0);
  });
}

// ---------------- last: failover (stops mock-ai-1) ----------------
test('TC-FO-1 Failover เมื่อหยุด mock-ai-1', async ({ page }) => {
  test.setTimeout(240_000);
  expect(compose('stop', 'mock-ai-1').status).toBe(0);
  try {
    await page.waitForTimeout(10_000);
    rec();
    await login(page, 'staff1');
    expect((await upload(page, range(1, 20, (i) => B(`fo${pad(i, 2)}`)))).status()).toBe(201);
    const rs = await finalRows(page, 20);
    for (const r of rs) {
      expect(r.status, r.item).toBe('OK');
      expect(r.upstream, `${r.item} upstream ends with :8001`).toMatch(/:8001$/);
    }
    await login(page, 'admin1');
    await page.goto('/telemetry');
    const ups = await page.getByTestId('upstream-row').evaluateAll((els) => els.map((e) => ({ ...(e as HTMLElement).dataset })));
    const down = ups.find((u) => u.upstream?.endsWith(':8002'));
    const live = ups.find((u) => u.upstream?.endsWith(':8001'));
    expect(down?.state, ':8002 state').toBe('down');
    expect(live?.state, ':8001 state').toBe('up');
    expect(live?.count, ':8001 count').toBe('20');
  } finally {
    // end the video before the 30 s restore wait so the GIF holds only the recorded part
    if (!page.isClosed()) {
      await page.waitForTimeout(1500);
      await page.close();
    }
    compose('start', 'mock-ai-1');
    await new Promise((res) => setTimeout(res, 30_000)); // fail_timeout
  }
});
