import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

// The web image has no git binary: read HEAD from the .git folder that docker-compose mounts read-only at /app/.git.
export function readGitHead(dir: string): string | null {
  try {
    const gitDir = path.join(dir, '.git');
    if (!existsSync(gitDir)) return null;
    const head = readFileSync(path.join(gitDir, 'HEAD'), 'utf8').trim();
    if (/^[0-9a-f]{7,40}$/i.test(head)) return head;
    const m = /^ref:\s*(.+)$/.exec(head);
    if (!m) return null;
    const refFile = path.join(gitDir, m[1]);
    if (existsSync(refFile)) return readFileSync(refFile, 'utf8').trim();
    const packed = path.join(gitDir, 'packed-refs');
    if (existsSync(packed)) {
      for (const line of readFileSync(packed, 'utf8').split('\n')) {
        const [sha, ref] = line.trim().split(' ');
        if (ref === m[1] && sha) return sha;
      }
    }
  } catch {
    /* not a git checkout */
  }
  return null;
}
