import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { readGitHead } from '../lib/git';

const SHA = '2a0cea6f0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f';

function repo(files: Record<string, string>): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'git-head-'));
  for (const [name, body] of Object.entries(files)) {
    const p = path.join(dir, '.git', name);
    mkdirSync(path.dirname(p), { recursive: true });
    writeFileSync(p, body);
  }
  return dir;
}

describe('readGitHead (build-stamp commit without a git binary)', () => {
  it('follows HEAD to a loose ref', () => {
    expect(readGitHead(repo({ HEAD: 'ref: refs/heads/main\n', 'refs/heads/main': SHA + '\n' }))).toBe(SHA);
  });
  it('falls back to packed-refs after a clone or gc', () => {
    const packed = `# pack-refs with: peeled fully-peeled sorted\n${'f'.repeat(40)} refs/heads/other\n${SHA} refs/heads/main\n`;
    expect(readGitHead(repo({ HEAD: 'ref: refs/heads/main\n', 'packed-refs': packed }))).toBe(SHA);
  });
  it('accepts a detached HEAD', () => {
    expect(readGitHead(repo({ HEAD: SHA + '\n' }))).toBe(SHA);
  });
  it('returns null outside a checkout or when the ref is missing', () => {
    expect(readGitHead(mkdtempSync(path.join(tmpdir(), 'no-git-')))).toBeNull();
    expect(readGitHead(repo({ HEAD: 'ref: refs/heads/gone\n' }))).toBeNull();
  });
});
