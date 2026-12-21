// Video -> evidence/gif/<TC-id>.gif (10 fps · 960 px · <= 20 s · <= 3 MB).
// Usage: node make-gifs.mjs results.json [results-g5slow.json ...]
// The GIF starts at the test's rec-start mark (setup through the API is not recorded, TEST-PLAN 2.1);
// a recorded part longer than 20 s is sped up with setpts (factor kept in gif-meta.json).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const outDir = path.resolve(here, '../../evidence/gif');
const metaFile = path.join(here, 'gif-meta.json');
const MAX_BYTES = 3_000_000; // README "3 MB": the stricter decimal reading
const MAX_SECONDS = 20;
fs.mkdirSync(outDir, { recursive: true });
const meta = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, 'utf8')) : {};

function* tests(suite) {
  for (const spec of suite.specs ?? []) for (const t of spec.tests) yield { title: spec.title, t };
  for (const s of suite.suites ?? []) yield* tests(s);
}
const probe = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', f], { encoding: 'utf8' }).trim());

for (const report of process.argv.slice(2)) {
  const json = JSON.parse(fs.readFileSync(report, 'utf8'));
  for (const s of json.suites) {
    for (const { title, t } of tests(s)) {
      const id = title.split(' ')[0];
      const r = t.results.at(-1);
      const video = r?.attachments.find((a) => a.name === 'video')?.path;
      if (!video || r.status === 'skipped') continue;
      const ann = Object.fromEntries((t.annotations ?? []).map((a) => [a.type, a.description]));
      const total = probe(video);
      const mark = ann['rec-start'] && ann['video-t0'] ? (Number(ann['rec-start']) - Number(ann['video-t0'])) / 1000 : 0;
      const start = Math.max(0, Math.min(mark - 0.5, total - 1));
      const part = total - start;
      const speed = part > MAX_SECONDS ? part / (MAX_SECONDS - 0.5) : 1;
      const out = path.join(outDir, `${id}.gif`);
      let colors = 128;
      for (;;) {
        const vf = `setpts=PTS/${speed.toFixed(4)},fps=10,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=${colors}:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`;
        execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', start.toFixed(2), '-i', video, '-vf', vf, '-t', String(MAX_SECONDS), '-loop', '0', out]);
        if (fs.statSync(out).size <= MAX_BYTES || colors <= 16) break;
        colors /= 2;
      }
      const bytes = fs.statSync(out).size;
      const seconds = probe(out);
      // gif-meta.json is the TC list make-report.mjs counts for X6 (GIF 90/90): GPU scenes (gpu-*.gif) stay out of it
      if (id.startsWith('TC-')) meta[id] = { gif: path.relative(path.resolve(here, '../..'), out).replace(/\\/g, '/'), bytes, seconds: Number(seconds.toFixed(1)), speed: Number(speed.toFixed(2)), colors };
      console.log(`${id}\t${(bytes / 1024).toFixed(0)} KB\t${seconds.toFixed(1)} s\tx${speed.toFixed(2)}\tcolors ${colors}`);
    }
  }
}
fs.writeFileSync(metaFile, JSON.stringify(meta, null, 1));
