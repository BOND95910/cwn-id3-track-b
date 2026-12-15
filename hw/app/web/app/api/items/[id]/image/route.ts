/**
 * GET /api/items/[id]/image — receipt image through an access check only (FR-08 · NFR-09).
 * staff: own unit · reviewer: all · admin -> 403 · other unit -> 403 (FR-02: no permission = 403 or /login;
 * ids are random UUIDs, so a 403 does not help anyone find items).
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { requireUser, unitScope } from '../../../../../lib/auth';
import { query } from '../../../../../lib/db';
import { forbidden, handle, isUuid, notFound } from '../../../../../lib/http';
import { uploadDir } from '../../../../../lib/uploads';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = handle<{ params: Promise<{ id: string }> }>(async (req, ctx) => {
  const user = await requireUser(req, 'results');
  const { id } = await ctx.params;
  if (!isUuid(id)) throw notFound();
  const scope = unitScope(user);
  const rows = await query<{ file_path: string; mime_type: string; unit: string }>(
    'SELECT file_path, mime_type, unit FROM items WHERE id = $1',
    [id],
  );
  const item = rows[0];
  if (!item) throw notFound();
  if (scope !== null && item.unit !== scope) throw forbidden();
  const file = path.resolve(item.file_path);
  if (!file.startsWith(uploadDir() + path.sep)) throw notFound();
  const bytes = await readFile(file).catch(() => null);
  if (!bytes) throw notFound('ไม่พบไฟล์ภาพ');
  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      'Content-Type': item.mime_type,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
