/**
 * POST /api/batches — submit one batch of receipt images (FR-03 · DESIGN 3.1). staff1/staff2 only (G12).
 * GET  /api/batches — batches the user may see (staff: own unit · reviewer: all).
 *
 * POST multipart/form-data:  files (repeatable; `file` also accepted) · urgent = true|1|on
 * The unit is taken from the session, never from the body.
 *
 * Order of checks (all thresholds live in lib/rules.ts, which alone reads BUG_MODE):
 *   1. before any transaction  G1 1-30 files · G3 urgent <= 5 · G2 JPG/PNG magic bytes and <= 5,242,880 bytes
 *      -> 422 {"error"} for the whole batch, nothing written
 *   2. write the files to the private upload volume
 *   3. BEGIN · pg_advisory_xact_lock(G6 key) serialises every submission, so two batches sent
 *      at the same time can never both count the same P (the dispatcher is not blocked:
 *      QUEUED -> PROCESSING keeps P unchanged, finishing only lowers it)
 *      G6 (normal batches only): P = normal QUEUED + PROCESSING · P + n > 200
 *      -> ROLLBACK · delete the files · 429 + Retry-After: max(60, ceil((P+n-200)/8)*60)
 *   4. INSERT batches + items (QUEUED · attempts 0 · dispatch_seq NULL · enqueue_order in file order)
 *      -> COMMIT -> 201
 */
import { randomUUID } from 'node:crypto';
import { mkdir, open, rm } from 'node:fs/promises';
import path from 'node:path';
import {
  BATCH_SIZE_MESSAGE,
  checkBatchSize,
  checkFile,
  checkQueueCap,
  checkUrgentSize,
  detectImageKind,
  FILE_SIZE_MESSAGE,
  isSizeAllowed,
} from '../../../lib/rules';
import { requireUser, unitScope } from '../../../lib/auth';
import { pool, query } from '../../../lib/db';
import { ApiError, handle, json, unprocessable } from '../../../lib/http';
import { uploadDir } from '../../../lib/uploads';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Advisory lock key for G6 (8001 = dispatcher/reset, 8002 = schema migration). */
const SUBMIT_LOCK_KEY = 8003;

const MIME = { jpg: 'image/jpeg', png: 'image/png' } as const;

function isFile(v: FormDataEntryValue): v is File {
  return typeof v === 'object' && v !== null && 'arrayBuffer' in v;
}

function truthy(v: FormDataEntryValue | null): boolean {
  return typeof v === 'string' && ['true', '1', 'on', 'yes'].includes(v.trim().toLowerCase());
}

/** Keep the original name for display / mock (X-Item-Filename) but strip any directory part. */
function cleanName(name: string): string {
  const base = name.replace(/^.*[\\/]/, '').replace(/[\u0000-\u001f]/g, '').trim();
  return (base || 'unnamed').slice(0, 255);
}

async function writeDurable(file: string, bytes: Uint8Array): Promise<void> {
  const fh = await open(file, 'wx', 0o640);
  try {
    await fh.writeFile(bytes);
    await fh.sync();
  } finally {
    await fh.close();
  }
}

class QueueFull extends Error {
  constructor(public retryAfter: number, public pending: number) {
    super('queue full');
  }
}

export const POST = handle(async (req: Request) => {
  const user = await requireUser(req, 'submit');
  const unit = user.unit;
  if (!unit) throw new ApiError(403, 'บัญชีนี้ไม่มีแผนก');

  let form: FormData | null = null;
  try {
    form = await req.formData();
  } catch {
    form = null; // no multipart body = no files (G1)
  }
  const urgent = form ? truthy(form.get('urgent')) : false;
  // a browser sends one empty part (no name, 0 bytes) when no file is picked: not a file
  const entries = form ? [...form.getAll('files'), ...form.getAll('files[]'), ...form.getAll('file')].filter(isFile) : [];
  const files = entries.filter((f) => !(f.size === 0 && !f.name));

  // G1
  const g1 = checkBatchSize(files.length);
  if (!g1.ok) throw unprocessable(g1.error || BATCH_SIZE_MESSAGE);
  // G3
  const g3 = checkUrgentSize(files.length, urgent);
  if (!g3.ok) throw unprocessable(g3.error);

  // G2: size from metadata first, so an oversized file is never read whole
  for (const f of files) {
    if (!isSizeAllowed(f.size)) throw unprocessable(`${cleanName(f.name)}: ${FILE_SIZE_MESSAGE}`);
  }
  const planned: { id: string; name: string; kind: 'jpg' | 'png'; size: number; bytes: Uint8Array }[] = [];
  for (const f of files) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    const check = checkFile(bytes.subarray(0, 16), bytes.byteLength);
    if (!check.ok) throw unprocessable(`${cleanName(f.name)}: ${check.error}`);
    const kind = detectImageKind(bytes.subarray(0, 16))!;
    planned.push({ id: randomUUID(), name: cleanName(f.name), kind, size: bytes.byteLength, bytes });
  }

  // write files before the transaction so no lock is held during disk I/O
  const batchId = randomUUID();
  const dir = path.join(uploadDir(), batchId);
  let committed = false;
  try {
    await mkdir(dir, { recursive: true, mode: 0o750 });
    const paths: string[] = [];
    for (const p of planned) {
      const file = path.join(dir, `${p.id}.${p.kind}`);
      await writeDurable(file, p.bytes);
      paths.push(file);
      p.bytes = new Uint8Array(0);
    }

    const client = await pool().connect();
    let pending = 0;
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL lock_timeout = '30s'`);
      await client.query('SELECT pg_advisory_xact_lock($1)', [SUBMIT_LOCK_KEY]);

      if (!urgent) {
        const { rows } = await client.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM items
            WHERE urgent = false AND status IN ('QUEUED', 'PROCESSING')`,
        );
        pending = rows[0].n;
      }
      const g6 = checkQueueCap(pending, planned.length, urgent);
      if (!g6.ok) throw new QueueFull(g6.retryAfter, pending);

      await client.query(
        'INSERT INTO batches (id, submitted_by, unit, urgent, item_count) VALUES ($1, $2, $3, $4, $5)',
        [batchId, user.id, unit, urgent, planned.length],
      );
      // enqueue_order follows the file order of the batch (G4 "order accepted")
      const seq = await client.query<{ v: string }>(
        `SELECT nextval('items_enqueue_order_seq')::text AS v FROM generate_series(1, $1)`,
        [planned.length],
      );
      const orders = seq.rows.map((r) => BigInt(r.v)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      await client.query(
        `INSERT INTO items (id, batch_id, unit, urgent, enqueue_order, item_index,
                            file_name, file_path, mime_type, size_bytes, status, attempts)
         SELECT f.id, $1, $2, $3, f.ord, f.idx, f.name, f.path, f.mime, f.size, 'QUEUED', 0
           FROM unnest($4::uuid[], $5::bigint[], $6::int[], $7::text[], $8::text[], $9::text[], $10::int[])
                AS f(id, ord, idx, name, path, mime, size)`,
        [
          batchId,
          unit,
          urgent,
          planned.map((p) => p.id),
          orders.map(String),
          planned.map((_, i) => i + 1),
          planned.map((p) => p.name),
          paths,
          planned.map((p) => MIME[p.kind]),
          planned.map((p) => p.size),
        ],
      );
      await client.query('COMMIT');
      committed = true;
    } catch (e) {
      try { await client.query('ROLLBACK'); } catch { /* broken connection */ }
      throw e;
    } finally {
      client.release();
    }

    return json(
      {
        batch_id: batchId,
        unit,
        urgent,
        item_count: planned.length,
        pending_normal: urgent ? pending : pending + planned.length,
        items: planned.map((p, i) => ({ id: p.id, item_index: i + 1, file_name: p.name, status: 'QUEUED' })),
      },
      201,
    );
  } catch (e) {
    if (e instanceof QueueFull) {
      throw new ApiError(
        429,
        `คิวงานปกติเต็ม (ค้าง ${e.pending} ใบ รับได้ไม่เกิน 200 ใบ) กรุณาส่งใหม่ในอีก ${e.retryAfter} วินาที`,
        { 'Retry-After': String(e.retryAfter) },
        { retry_after: e.retryAfter },
      );
    }
    throw e;
  } finally {
    if (!committed) await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
});

export const GET = handle(async (req: Request) => {
  const user = await requireUser(req, 'results');
  const scope = unitScope(user);
  const rows = await query(
    `SELECT b.id, b.unit, b.urgent, b.item_count, b.created_at, u.username AS submitted_by,
            count(*) FILTER (WHERE i.status IN ('QUEUED', 'PROCESSING'))::int AS pending,
            count(*) FILTER (WHERE i.status NOT IN ('QUEUED', 'PROCESSING'))::int AS done
       FROM batches b
       JOIN users u ON u.id = b.submitted_by
       LEFT JOIN items i ON i.batch_id = b.id
      WHERE ($1::text IS NULL OR b.unit = $1)
      GROUP BY b.id, u.username
      ORDER BY b.created_at DESC`,
    [scope],
  );
  return json({ batches: rows });
});
