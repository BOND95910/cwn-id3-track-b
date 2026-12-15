/**
 * build-stamp (FR-13 · DESIGN 4.4 "ทุกหน้า") — rendered once by app/layout.tsx at the foot of every page.
 * Shows STUDENT_TAG · AI_MODE · short commit · server UTC time (ticking, anchored to server time)
 * · Vast.ai instance id when AI_MODE=gpu. No secrets are read here.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import UtcClock from './UtcClock';

let commitCache: string | null = null;

// The web image has no git binary: read HEAD from the .git folder that docker-compose mounts read-only at /app/.git.
function readGitHead(dir: string): string | null {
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

function shortCommit(): string {
  if (commitCache) return commitCache;
  const fromEnv = [process.env.GIT_COMMIT, process.env.COMMIT_SHA, process.env.SOURCE_COMMIT, process.env.NEXT_PUBLIC_GIT_COMMIT]
    .find((v) => typeof v === 'string' && /^[0-9a-f]{4,40}$/i.test(v.trim()));
  let sha = fromEnv?.trim() ?? '';
  for (let dir = process.cwd(), i = 0; !sha && i < 5; i++) {
    sha = readGitHead(dir) ?? '';
    if (path.dirname(dir) === dir) break;
    dir = path.dirname(dir);
  }
  commitCache = /^[0-9a-f]{4,40}$/i.test(sha) ? sha.slice(0, 7).toLowerCase() : 'unknown';
  return commitCache;
}

export default function BuildStamp() {
  const tag = process.env.STUDENT_TAG || 'unset';
  const mode = process.env.AI_MODE || 'mock';
  const commit = shortCommit();
  const instance = mode === 'gpu' ? process.env.VAST_INSTANCE_ID || process.env.VAST_CONTAINERLABEL || 'unset' : '';
  const serverIso = new Date().toISOString();
  return (
    <footer
      className="build-stamp"
      data-testid="build-stamp"
      data-student-tag={tag}
      data-ai-mode={mode}
      data-commit={commit}
      data-server-utc={serverIso}
      {...(mode === 'gpu' ? { 'data-instance-id': instance } : {})}
    >
      <span>
        STUDENT_TAG <b>{tag}</b>
      </span>
      <span>
        AI_MODE <b>{mode}</b>
      </span>
      <span>
        commit <b>{commit}</b>
      </span>
      {mode === 'gpu' && (
        <span>
          vast instance <b>{instance}</b>
        </span>
      )}
      <span>
        UTC <UtcClock serverIso={serverIso} />
      </span>
    </footer>
  );
}
