import { describe, expect, it } from 'vitest';
import { convertResponse, norm, stripFence } from '../lib/answer';

function resp(content: string, tokens: [string, number][], finish = 'stop') {
  return {
    choices: [{ finish_reason: finish, message: { content }, logprobs: { content: tokens.map(([token, logprob]) => ({ token, logprob })) } }],
    usage: { completion_tokens: tokens.length },
  };
}

const BODY = '{"items": [{"name": "A", "qty": "1", "price": "25.000"}, {"name": "B", "qty": "1", "price": "35.000"}], "total": "60.000"}';
const split = (s: string, head: string) => {
  const i = s.indexOf(head) + head.length;
  return [s.slice(0, i), s.slice(i)];
};

describe('norm', () => {
  it('strips non-digits', () => {
    expect(norm('60.000')).toBe(60000);
    expect(norm('Rp 1,346,000')).toBe(1346000);
    expect(norm('abc')).toBeNull();
    expect(norm(null)).toBeNull();
    expect(norm(75000)).toBe(75000);
  });
});

describe('stripFence', () => {
  it('removes one fence layer', () => {
    expect(stripFence('```json\n{"a":1}\n```')).toBe('{"a":1}');
    expect(stripFence('  ```\n{"a":1}\n```  ')).toBe('{"a":1}');
    expect(stripFence('{"a":1}')).toBe('{"a":1}');
  });
});

describe('convertResponse', () => {
  const [pre, rest] = split(BODY, '"total": "');
  const tokens: [string, number][] = [[pre, -0.0002], ['60', Math.log(0.95)], ['.', 0], ['000', 0], ['"}', -1]];

  it('computes answer and conf from the total tokens only', () => {
    const r = convertResponse(resp(BODY, tokens));
    expect(r.answer).toEqual({ total: 60000, n_items: 2, sum_items: 60000, conf_pct: 95 });
    expect(r.raw.logprobs.map((t) => t.token)).toEqual(['60', '.', '000']);
    expect(r.raw.completion_tokens).toBe(5);
    expect(rest).toBe('60.000"}');
  });
  it('handles fenced output (offsets from original text)', () => {
    const fenced = '```json\n' + BODY + '\n```';
    const [p] = split(fenced, '"total": "');
    const r = convertResponse(resp(fenced, [[p, -1], ['60.000', Math.log(0.5)], ['"}\n```', -1]]));
    expect(r.answer?.conf_pct).toBe(50);
    expect(r.answer?.total).toBe(60000);
  });
  it('null total', () => {
    const t = '{"items": [], "total": null}';
    const [p] = split(t, '"total": ');
    const r = convertResponse(resp(t, [[p, -1], ['null', Math.log(0.07)], ['}', 0]]));
    expect(r.answer).toEqual({ total: null, n_items: 0, sum_items: 0, conf_pct: 7 });
  });
  it('uses the last total key', () => {
    const t = '{"items": [{"name": "total: 1", "price": "5"}], "total": "5"}';
    const [p] = split(t, '"total": "');
    const r = convertResponse(resp(t, [[p, -1], ['5', Math.log(0.8)], ['"}', 0]]));
    expect(r.answer?.conf_pct).toBe(80);
  });
  it('single object items counts as 1', () => {
    const t = '{"items": {"name": "x", "price": "1.000"}, "total": 1000}';
    const r = convertResponse(resp(t, [['{"items": {"name": "x", "price": "1.000"}, "total": ', 0], ['1000', 0], ['}', 0]]));
    expect(r.answer).toMatchObject({ n_items: 1, sum_items: 1000, total: 1000, conf_pct: 100 });
  });
  it('unparsable price counts as 0', () => {
    const t = '{"items": [{"name": "x", "price": "free"}], "total": "5"}';
    const r = convertResponse(resp(t, [['{"items": [{"name": "x", "price": "free"}], "total": "', 0], ['5', 0], ['"}', 0]]));
    expect(r.answer?.sum_items).toBe(0);
  });
  it('null answer cases', () => {
    expect(convertResponse(resp(BODY, tokens, 'length')).answer).toBeNull();
    expect(convertResponse(resp('not json', [['x', 0]])).answer).toBeNull();
    expect(convertResponse(resp('{"items": [], "total": [1]}', [['x', 0]])).answer).toBeNull();
    expect(convertResponse(resp('{"items": 3, "total": "1"}', [['x', 0]])).answer).toBeNull();
    expect(convertResponse(resp('{"items": []}', [['x', 0]])).answer).toBeNull();
    expect(convertResponse(resp('[1]', [['x', 0]])).answer).toBeNull();
    const noLp = { choices: [{ finish_reason: 'stop', message: { content: BODY } }] };
    expect(convertResponse(noLp).answer).toBeNull();
    expect(convertResponse(null).answer).toBeNull();
  });
});
