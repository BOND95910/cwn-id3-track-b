/**
 * Business rules of ReceiptRush: R1-R4, G1-G3, G6, G7, G8, G9, G10.
 *
 * This file is the ONLY place that holds these thresholds and the ONLY place
 * that reads the BUG_MODE environment variable. API routes, the dispatcher and
 * the pages import the constants and functions below.
 *
 * Pure module: no database, no I/O.
 */

export type Status = 'OK' | 'WARN' | 'ALERT' | 'INVALID';
export type ItemStatus = Status | 'ERROR';

export const STATUSES: readonly Status[] = ['OK', 'WARN', 'ALERT', 'INVALID'];

/** G7 precedence: larger number wins. */
export const STATUS_RANK: Readonly<Record<Status, number>> = {
  OK: 0,
  WARN: 1,
  ALERT: 2,
  INVALID: 3,
};

// ---------------------------------------------------------------------------
// Service mode, read once when the module is loaded.
// ---------------------------------------------------------------------------

function readMode(raw: string | undefined): 0 | 1 {
  return raw !== undefined && raw.trim() === '1' ? 1 : 0;
}

const MODE: 0 | 1 = readMode(process.env.BUG_MODE);

// ---------------------------------------------------------------------------
// R1-R4 and G7
// ---------------------------------------------------------------------------

/** R1: T >= 500,000 -> at least WARN. */
export const AMOUNT_LIMIT = 500_000;
/** R2: |S - T| * 100 > T -> at least WARN. */
export const MISMATCH_PERCENT = 1;

export interface AnswerLike {
  total: number | null;
  n_items: number;
  sum_items: number;
}

const amountLimit = AMOUNT_LIMIT + MODE;

/** Highest of two statuses (G7). */
export function worstStatus(a: Status, b: Status): Status {
  return STATUS_RANK[a] >= STATUS_RANK[b] ? a : b;
}

/** R1-R4 + G7 for one answer. Integer arithmetic only. */
export function classifyStatus(answer: AnswerLike): Status {
  const T = answer.total;
  const I = answer.n_items;
  const S = answer.sum_items;

  const invalid = T === null || T === undefined || !(T > 0); // R4
  if (invalid) return 'INVALID';
  if (I === 0) return 'ALERT'; // R3

  const overLimit = T >= amountLimit; // R1
  const mismatch = Math.abs(S - T) * 100 * MISMATCH_PERCENT + MODE > T; // R2
  return overLimit || mismatch ? 'WARN' : 'OK';
}

// ---------------------------------------------------------------------------
// Mock file name: i<I>_s<S>_t<T>   (t0 = null total)
// ---------------------------------------------------------------------------

export interface MockSpec {
  total: number | null;
  n_items: number;
  sum_items: number;
}

export const DEFAULT_MOCK_NAME = 'i2_s21000_t21000';
export const MOCK_CONF_PCT = 90;

const MOCK_NAME_RE = /^i(\d+)_s(\d+)_t(\d+)(?:[^0-9]|$)/;

function mockSpecFrom(name: string): MockSpec | null {
  const base = name.replace(/^.*[\\/]/, '').replace(/\.[A-Za-z0-9]+$/, '');
  const m = MOCK_NAME_RE.exec(base);
  if (!m) return null;
  const t = Number(m[3]);
  return { n_items: Number(m[1]), sum_items: Number(m[2]), total: t === 0 ? null : t };
}

/** Parse a mock file name; any other name falls back to i2_s21000_t21000. */
export function parseMockName(filename: string): MockSpec {
  return (
    mockSpecFrom(filename) ?? (mockSpecFrom(DEFAULT_MOCK_NAME) as MockSpec)
  );
}

// ---------------------------------------------------------------------------
// G1 batch size, G2 file kind/size, G3 urgent batch size
// ---------------------------------------------------------------------------

export const MIN_FILES_PER_BATCH = 1;
export const MAX_FILES_PER_BATCH = 30;
export const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5,242,880
export const MAX_URGENT_FILES = 5;

export type Check = { ok: true } | { ok: false; error: string };

export const BATCH_SIZE_MESSAGE = `ส่งได้ครั้งละ ${MIN_FILES_PER_BATCH}-${MAX_FILES_PER_BATCH} ใบ`;
export const FILE_TYPE_MESSAGE = 'รับเฉพาะภาพ JPG หรือ PNG';
export const FILE_SIZE_MESSAGE = 'ไฟล์ต้องมีขนาดไม่เกิน 5 MB';
export const URGENT_SIZE_MESSAGE = `ชุดด่วนส่งได้ไม่เกิน ${MAX_URGENT_FILES} ใบ`;

/** G1: 1..30 files. */
export function checkBatchSize(count: number): Check {
  return count >= MIN_FILES_PER_BATCH && count <= MAX_FILES_PER_BATCH
    ? { ok: true }
    : { ok: false, error: BATCH_SIZE_MESSAGE };
}

/** G2 size: <= 5,242,880 bytes. */
export function isSizeAllowed(bytes: number): boolean {
  return bytes <= MAX_FILE_BYTES;
}

const JPG_MAGIC = [0xff, 0xd8, 0xff];
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function startsWith(buf: Uint8Array, magic: readonly number[]): boolean {
  return buf.length >= magic.length && magic.every((b, i) => buf[i] === b);
}

/** G2 kind: JPG or PNG by magic bytes. */
export function detectImageKind(head: Uint8Array): 'jpg' | 'png' | null {
  if (startsWith(head, JPG_MAGIC)) return 'jpg';
  if (startsWith(head, PNG_MAGIC)) return 'png';
  return null;
}

/** G2 for one file (head = first bytes, size = total bytes). */
export function checkFile(head: Uint8Array, size: number): Check {
  if (detectImageKind(head) === null) return { ok: false, error: FILE_TYPE_MESSAGE };
  if (!isSizeAllowed(size)) return { ok: false, error: FILE_SIZE_MESSAGE };
  return { ok: true };
}

/** G3: an urgent batch holds at most 5 files. */
export function checkUrgentSize(count: number, urgent: boolean): Check {
  return !urgent || count <= MAX_URGENT_FILES
    ? { ok: true }
    : { ok: false, error: URGENT_SIZE_MESSAGE };
}

// ---------------------------------------------------------------------------
// G6 queue cap
// ---------------------------------------------------------------------------

export const QUEUE_CAP = 200;
export const RETRY_AFTER_MIN_SECONDS = 60;
export const RETRY_AFTER_STEP_ITEMS = 8;

const queueLimit = QUEUE_CAP - MODE;

/** Retry-After seconds for a rejected batch: max(60, ceil((P+n-200)/8)*60). */
export function retryAfterSeconds(pending: number, n: number): number {
  const over = pending + n - QUEUE_CAP;
  const steps = Math.ceil(over / RETRY_AFTER_STEP_ITEMS);
  return Math.max(RETRY_AFTER_MIN_SECONDS, steps * 60);
}

export type QueueCheck = { ok: true } | { ok: false; retryAfter: number };

/**
 * G6. `pending` = normal-lane QUEUED + PROCESSING in the whole system.
 * Urgent batches are neither counted nor refused.
 */
export function checkQueueCap(pending: number, n: number, urgent: boolean): QueueCheck {
  if (urgent) return { ok: true };
  if (pending + n <= queueLimit) return { ok: true };
  return { ok: false, retryAfter: retryAfterSeconds(pending, n) };
}

// ---------------------------------------------------------------------------
// G8 override reason
// ---------------------------------------------------------------------------

export const MIN_REASON_CHARS = 10;
export const REASON_MESSAGE = `เหตุผลต้องยาวอย่างน้อย ${MIN_REASON_CHARS} ตัวอักษร`;

/** Unicode code points after trimming both ends. */
export function reasonLength(reason: string): number {
  return Array.from(reason.trim()).length;
}

export function checkOverrideReason(reason: string): Check {
  return reasonLength(reason) >= MIN_REASON_CHARS
    ? { ok: true }
    : { ok: false, error: REASON_MESSAGE };
}

// ---------------------------------------------------------------------------
// G9 daily rate, G10 red flag  (integer arithmetic, tenths of a percent)
// ---------------------------------------------------------------------------

export const RED_BELOW_TENTHS = 800; // 80.0

/**
 * G9: OK / (OK + WARN + ALERT) * 100, rounded half up to 1 decimal,
 * returned as an integer number of tenths. null when the divisor is 0.
 */
export function okRateTenths(ok: number, warn: number, alert: number): number | null {
  const d = ok + warn + alert;
  if (d === 0) return null;
  return Math.floor((2 * ok * 1000 + d) / (2 * d));
}

/** "NA" or text with exactly one decimal, e.g. "79.9". */
export function formatTenths(tenths: number | null): string {
  if (tenths === null) return 'NA';
  return `${Math.floor(tenths / 10)}.${tenths % 10}`;
}

export function formatOkRate(ok: number, warn: number, alert: number): string {
  return formatTenths(okRateTenths(ok, warn, alert));
}

/** G10: rate below 80.0 -> red. NA -> not red. */
export function isRedTenths(tenths: number | null): boolean {
  return tenths !== null && tenths < RED_BELOW_TENTHS;
}

export function isRed(ok: number, warn: number, alert: number): boolean {
  return isRedTenths(okRateTenths(ok, warn, alert));
}

export function alertFlag(ok: number, warn: number, alert: number): 'red' | 'none' {
  return isRed(ok, warn, alert) ? 'red' : 'none';
}
