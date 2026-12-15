/**
 * Converts a chat-completions response into `raw` and `answer`
 * (DESIGN 2.4). One converter for every caller and both models.
 * Pure module: no I/O.
 */

export interface Answer {
  total: number | null;
  n_items: number;
  sum_items: number;
  conf_pct: number;
}

export interface TokenLogprob {
  token: string;
  logprob: number;
}

export interface Raw {
  text: string;
  completion_tokens: number | null;
  finish_reason: string | null;
  logprobs: TokenLogprob[];
}

export interface Converted {
  raw: Raw;
  answer: Answer | null;
}

/** Strip every character that is not 0-9 and read an integer; none left -> null. */
export function norm(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const digits = String(v).replace(/[^0-9]/g, '');
  if (digits === '') return null;
  return Number(digits);
}

/** Remove one surrounding code fence, if present. */
export function stripFence(text: string): string {
  const t = text.trim();
  const m = /^```[^\n`]*\n?([\s\S]*?)\n?```$/.exec(t);
  return m ? m[1].trim() : t;
}

const TOTAL_RE = /"total"\s*:\s*("[^"]*"|null|[0-9][0-9.,]*)/g;

/** Character range [start, end) of the value of the last `total` key. */
export function totalValueRange(text: string): [number, number] | null {
  let last: RegExpExecArray | null = null;
  TOTAL_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TOTAL_RE.exec(text)) !== null) last = m;
  if (!last) return null;
  const value = last[1];
  const valueStart = last.index + last[0].length - value.length;
  if (value.startsWith('"')) return [valueStart + 1, valueStart + value.length - 1];
  return [valueStart, valueStart + value.length];
}

/** Tokens whose character span overlaps the span of the `total` value. */
export function totalTokens(text: string, tokens: TokenLogprob[]): TokenLogprob[] {
  const range = totalValueRange(text);
  if (!range) return [];
  const [vs, ve] = range;
  const out: TokenLogprob[] = [];
  let pos = 0;
  for (const tk of tokens) {
    const start = pos;
    const end = pos + tk.token.length;
    pos = end;
    if (start < ve && end > vs) out.push(tk);
  }
  return out;
}

/** conf_pct = floor(exp(sum logprob) * 100), integer 0..100. */
export function confPct(tokens: TokenLogprob[]): number {
  if (tokens.length === 0) return 0;
  const sum = tokens.reduce((a, t) => a + t.logprob, 0);
  const pct = Math.floor(Math.exp(sum) * 100 + 1e-9);
  return Math.min(100, Math.max(0, pct));
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function parseBody(text: string): { items: unknown[]; total: unknown } | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripFence(text));
  } catch {
    return null;
  }
  if (!isObject(parsed)) return null;
  if (!('items' in parsed) || !('total' in parsed)) return null;
  const { items, total } = parsed;
  const itemList = Array.isArray(items) ? items : isObject(items) ? [items] : null;
  if (itemList === null) return null;
  if (total !== null && typeof total !== 'string' && typeof total !== 'number') return null;
  return { items: itemList, total };
}

/** Convert a chat-completions JSON response. `answer` is null on any failure. */
export function convertResponse(body: unknown): Converted {
  const b = isObject(body) ? body : {};
  const choice = Array.isArray(b.choices) && isObject(b.choices[0]) ? b.choices[0] : {};
  const message = isObject(choice.message) ? choice.message : {};
  const text = typeof message.content === 'string' ? message.content : '';
  const usage = isObject(b.usage) ? b.usage : {};
  const finish = typeof choice.finish_reason === 'string' ? choice.finish_reason : null;
  const lp = isObject(choice.logprobs) ? choice.logprobs : null;
  const content = lp && Array.isArray(lp.content) ? (lp.content as TokenLogprob[]) : null;

  const raw: Raw = {
    text,
    completion_tokens: typeof usage.completion_tokens === 'number' ? usage.completion_tokens : null,
    finish_reason: finish,
    logprobs: [],
  };

  if (finish === 'length') return { raw, answer: null };
  const parsed = parseBody(text);
  if (!parsed) return { raw, answer: null };
  if (!content) return { raw, answer: null };

  raw.logprobs = totalTokens(text, content);
  const sum = parsed.items.reduce<number>(
    (acc, it) => acc + (isObject(it) ? (norm(it.price) ?? 0) : 0),
    0,
  );
  return {
    raw,
    answer: {
      total: norm(parsed.total),
      n_items: parsed.items.length,
      sum_items: sum,
      conf_pct: confPct(raw.logprobs),
    },
  };
}
