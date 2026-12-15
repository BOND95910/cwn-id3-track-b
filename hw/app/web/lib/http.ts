/**
 * Helpers shared by the Route Handlers under app/api (B07).
 * Every error answer is JSON {"error": "..."} (DESIGN 3.1 step 5).
 */
import { NextResponse } from 'next/server';

const NO_STORE = { 'Cache-Control': 'no-store' };

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public headers: Record<string, string> = {},
    public extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): NextResponse {
  return NextResponse.json(body, { status, headers: { ...NO_STORE, ...headers } });
}

export const unauthorized = () => new ApiError(401, 'กรุณาเข้าสู่ระบบ');
export const forbidden = () => new ApiError(403, 'ไม่มีสิทธิ์ใช้งานส่วนนี้');
export const notFound = (m = 'ไม่พบข้อมูล') => new ApiError(404, m);
export const unprocessable = (m: string) => new ApiError(422, m);
export const badRequest = (m: string) => new ApiError(400, m);

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

/** Wrap a handler: ApiError -> JSON error, anything else -> 500 without leaking details. */
export function handle<C = unknown>(fn: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      return await fn(req, ctx);
    } catch (e) {
      if (e instanceof ApiError) return json({ error: e.message, ...e.extra }, e.status, e.headers);
      const msg = e instanceof Error ? e.message : String(e);
      console.error(`[api] ${req.method} ${new URL(req.url).pathname}: ${msg}`);
      return json({ error: 'ระบบขัดข้อง กรุณาลองใหม่' }, 500);
    }
  };
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Read a JSON or form body as a plain object. Invalid JSON -> 400. */
export async function readBody(req: Request): Promise<Record<string, unknown>> {
  const type = req.headers.get('content-type') ?? '';
  if (type.includes('application/x-www-form-urlencoded') || type.includes('multipart/form-data')) {
    const form = await req.formData().catch(() => null);
    if (!form) throw badRequest('รูปแบบข้อมูลไม่ถูกต้อง');
    const out: Record<string, unknown> = {};
    form.forEach((v, k) => { if (typeof v === 'string') out[k] = v; });
    return out;
  }
  const text = await req.text();
  if (text.trim() === '') return {};
  try {
    const v = JSON.parse(text);
    if (!isRecord(v)) throw new Error('not an object');
    return v;
  } catch {
    throw badRequest('ต้องส่ง JSON object');
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID_RE.test(v);
}

/** Today's date (YYYY-MM-DD) in Asia/Bangkok. */
export function bangkokToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}

/** Valid calendar date YYYY-MM-DD, else null. */
export function parseIsoDate(v: string | null): string | null {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : null;
}
