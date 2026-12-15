// TC-G5-7/8: separate pass (TEST-PLAN 2.1) — mocks recreated with MOCK_DELAY_MS 59000 / 61000, then back to 200.
// The delay is passed as a shell env override of .env (compose precedence) so .env is never edited.
import { test, expect, rec, reset, seed, login, finalRows, compose, run, B, APP_DIR } from './helpers';

function setMockDelay(ms: number) {
  const env = { ...process.env, MOCK_DELAY_MS: String(ms) };
  const up = run('docker', ['compose', '-p', 'cwn-b-e2e', 'up', '-d', '--force-recreate', 'mock-ai-0', 'mock-ai-1'], { cwd: APP_DIR, env });
  expect(up.status, up.out).toBe(0);
  for (const svc of ['mock-ai-0', 'mock-ai-1']) expect(compose('exec', '-T', svc, 'printenv', 'MOCK_DELAY_MS').out.trim(), svc).toBe(String(ms));
  // not in the plan: recreated mocks can swap IPs and NGINX keeps the old address of one upstream
  // (D4 pass: log `172.25.0.3:8002, 172.25.0.3:8001|0.000, 59.038`, then all traffic on one upstream) -> restart NGINX
  expect(compose('restart', 'nginx').status).toBe(0);
}

test.beforeEach(async () => {
  await reset();
});
// hold the final screen so the GIF shows the end state
test.afterEach(async ({ page }) => {
  if (!page.isClosed()) await page.waitForTimeout(1500);
});

for (const [id, name, delay, status, attempts, waitMs] of [
  ['TC-G5-7', 'E2E: mock หน่วง 59 วินาที', 59_000, 'OK', '1', 120_000],
  ['TC-G5-8', 'E2E: mock หน่วง 61 วินาที', 61_000, 'ERROR', '3', 240_000],
] as [string, string, number, string, string, number][]) {
  test(`${id} ${name}`, async ({ page }) => {
    test.setTimeout(waitMs + 240_000);
    setMockDelay(delay);
    try {
      await reset();
      await seed('staff1', [B('01')]);
      // recorded: staff1 watches the row on /results until it is final (GIF sped up, factor in TEST-REPORT)
      rec();
      await login(page, 'staff1');
      const [row] = await finalRows(page, 1, waitMs);
      expect(row.status).toBe(status);
      expect(row.attempts).toBe(attempts);
    } finally {
      setMockDelay(200);
    }
  });
}
