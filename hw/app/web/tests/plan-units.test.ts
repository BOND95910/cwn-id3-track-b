/**
 * Unit-level Test Cases of hw/test/TEST-PLAN.md (run one with `npm test -- -t TC-G5-4`).
 * Each test title starts with the plan's TC id. G5 timing uses fake setTimeout and a stubbed fetch, so
 * 59 / 60 / 61 s are exact. These check one call (callAi) only: the DB side of the plan's expectations is not
 * covered here. attempts counting and ERROR after 3 attempts are covered end to end by TC-G5-1
 * (`_fail2`, `_poison`); "dispatch_seq unchanged after a retry" (TC-G5-3) has no automated check.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callAi, nextUrgentStreak, preferUrgent, type PickedItem } from '../dispatcher/index';
import { convertResponse, norm } from '../lib/answer';
import { formatOkRate } from '../lib/rules';

function resp(content: string, tokens: [string, number][], finish = 'stop') {
  return {
    choices: [{ finish_reason: finish, message: { content }, logprobs: { content: tokens.map(([token, logprob]) => ({ token, logprob })) } }],
    usage: { completion_tokens: tokens.length },
  };
}
const BODY = '{"items": [{"name": "A", "qty": "1", "price": "25.000"}, {"name": "B", "qty": "1", "price": "35.000"}], "total": "60.000"}';
const PRE = BODY.slice(0, BODY.indexOf('"total": "') + '"total": "'.length);
const GOOD = JSON.stringify(resp(BODY, [[PRE, -0.0002], ['60', Math.log(0.95)], ['.000', 0], ['"}', -1]]));

// 1x1 PNG so the real imageDataUrl() can read it
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const dir = mkdtempSync(path.join(tmpdir(), 'plan-units-'));
writeFileSync(path.join(dir, 'r.png'), PNG);
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const ITEM: PickedItem = { id: 'item-1', file_name: 'r.png', file_path: path.join(dir, 'r.png'), mime_type: 'image/png', urgent: false, dispatch_seq: 1, attempts: 1 };

/** fetch stub: answers `status`/`body` after `delayMs` of (fake) time unless the request is aborted first. */
function stubFetch(...answers: { delayMs: number; status?: number; body?: string }[]) {
  const calls = { n: 0 };
  vi.stubGlobal('fetch', vi.fn((_url: string, init: { signal: AbortSignal }) => {
    const a = answers[Math.min(calls.n++, answers.length - 1)];
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => resolve(new Response(a.body ?? GOOD, { status: a.status ?? 200, headers: { 'x-request-id': 'r'.repeat(32), 'x-upstream': '127.0.0.1:8001' } })), a.delayMs);
      init.signal.addEventListener('abort', () => { clearTimeout(t); reject(Object.assign(new Error('aborted'), { name: 'AbortError' })); });
    });
  }));
  return calls;
}

/** Run callAi until fetch was called (real file I/O first), then advance fake time by `ms`. */
async function callAfter(ms: number) {
  const calls = vi.mocked(fetch).mock.calls;
  const before = calls.length;
  const p = callAi(ITEM);
  while (calls.length === before) await new Promise((r) => setImmediate(r));
  await vi.advanceTimersByTimeAsync(ms);
  return p;
}

describe('G5 timing and retry at the call level (stubbed NGINX, fake clock)', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('TC-G5-3 (call level) a failed attempt (HTTP 500) then a successful one', async () => {
    stubFetch({ delayMs: 0, status: 500, body: 'err' }, { delayMs: 0 });
    const first = await callAfter(1);
    expect(first.error).toBe('HTTP 500');
    expect(first.answer).toBeNull();
    const second = await callAfter(1);
    expect(second.error).toBeNull();
    expect(second.answer).toEqual({ total: 60000, n_items: 2, sum_items: 60000, conf_pct: 95 });
  });

  it('TC-G5-4 an answer complete at 59,000 ms is accepted', async () => {
    stubFetch({ delayMs: 59_000 });
    const r = await callAfter(59_000);
    expect(r.error).toBeNull();
    expect(r.answer?.total).toBe(60000);
  });

  it('TC-G5-5 an answer complete at exactly 60,000 ms is accepted (60 s is not "over 60 s")', async () => {
    stubFetch({ delayMs: 60_000 });
    const r = await callAfter(60_000);
    expect(r.error).toBeNull();
    expect(r.answer?.total).toBe(60000);
  });

  it('TC-G5-6 an answer at 61,000 ms counts as a failed attempt; the next attempt answering at once succeeds', async () => {
    stubFetch({ delayMs: 61_000 }, { delayMs: 0 });
    const first = await callAfter(61_000);
    expect(first.answer).toBeNull();
    expect(first.error).toMatch(/^timeout/);
    const second = await callAfter(1);
    expect(second.error).toBeNull();
    expect(second.answer?.total).toBe(60000);
  });
});

describe('converter and report units', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('TC-AMT-1 amounts normalise to integers; unreadable values are null', () => {
    expect([norm('60.000'), norm('Rp 1,346,000'), norm('21000'), norm(60000)]).toEqual([60000, 1346000, 21000, 60000]);
    expect([norm('Rp'), norm(''), norm(null)]).toEqual([null, null, null]);
  });

  it('TC-PARSE-4 (call level) an answer cut at max_tokens has no answer and fails the attempt', async () => {
    const cut = '{"items": [{"name":"A","qty":"1","price":"10.000"}], "total": "10.0'; // the plan's data
    const body = resp(cut, [[cut, -0.01]], 'length');
    expect(convertResponse(body).answer).toBeNull();
    stubFetch({ delayMs: 0, body: JSON.stringify(body) });
    const r = await callAi(ITEM);
    expect(r.answer).toBeNull();
    expect(r.error).toBe('answer cut at max_tokens');
  });

  it('TC-CONF-1 conf_pct uses only the tokens of the total value', () => {
    const r = convertResponse(resp(BODY, [[PRE, -5], ['60', -0.1054], ['.000', -0.0001], ['"}', -5]]));
    expect(r.answer?.conf_pct).toBe(89); // floor(exp(-0.1055) * 100)
  });

  it('TC-G9-4 ok_rate on 10,000 receipts rounds half up to one decimal', () => {
    expect(formatOkRate(7994, 10000 - 7994, 0)).toBe('79.9');
    expect(formatOkRate(7995, 10000 - 7995, 0)).toBe('80.0');
    expect(formatOkRate(7996, 10000 - 7996, 0)).toBe('80.0');
  });
});

describe('G4 order 4:1 (pick rules of the dispatcher)', () => {
  function run(startStreak: number, urgent: number, normal: number): string {
    let streak = startStreak, u = urgent, n = normal;
    let out = '';
    while (u + n > 0) {
      const takeUrgent = u > 0 && (n === 0 || preferUrgent(streak, n > 0));
      streak = nextUrgentStreak(streak, takeUrgent, n > 0);
      if (takeUrgent) u--; else n--;
      out += takeUrgent ? 'u' : 'n';
    }
    return out;
  }
  it('V9: never more than 4 urgent while normal waits, all urgent before the 3rd normal', () => {
    expect(run(0, 10, 10)).toBe('uuuunuuuunuunnnnnnnn');
  });
  it('urgent taken with no normal waiting does not carry into the next batch (V9 without a reset)', () => {
    let streak = 0;
    for (let i = 0; i < 5; i++) streak = nextUrgentStreak(streak, true, false);
    expect(streak).toBe(0);
    expect(run(streak, 10, 10)).toBe('uuuunuuuunuunnnnnnnn');
  });
});
