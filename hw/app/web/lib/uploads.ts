/** Private upload volume (NFR-09): outside /public, served only through /api/items/[id]/image. */
import path from 'node:path';

/** Absolute directory; items.file_path stores absolute paths under it. Override with UPLOAD_DIR. */
export function uploadDir(): string {
  return path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR || path.join(process.cwd(), 'data', 'uploads'));
}
