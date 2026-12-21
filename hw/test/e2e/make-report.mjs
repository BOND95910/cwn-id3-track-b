// Builds hw/test/TEST-REPORT.md from the Playwright JSON reports (no hand-typed numbers).
// Usage: node make-report.mjs
// Reads: results.json + results-g5slow.json (D4 run) · results-run2.json + results-run2-g5slow.json (X5 repeat, optional)
//        gif-meta.json (make-gifs.mjs) · env-up.json (env-up.sh) · classify.json (failure class per TC, hand-judged)
//        report-notes.txt (free text appended) · ../TEST-PLAN.md (TC list, Must/Should, traceability)
//        results-m.json (TC-M-1/2 run after phase M: fills only rows the D4 run skipped, marked as late)
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const read = (f, dflt) => (fs.existsSync(path.join(here, f)) ? JSON.parse(fs.readFileSync(path.join(here, f), 'utf8')) : dflt);
const plan = fs.readFileSync(path.join(here, '..', 'TEST-PLAN.md'), 'utf8');

// ---- plan: TC rows (order + level) and traceability rows ----
const tcs = plan.split('\n').filter((l) => l.startsWith('| TC-')).map((l) => {
  const c = l.split('|').map((x) => x.trim());
  return { id: c[1], name: c[2], level: c[4] };
});
const ids = (text) => {
  const out = [];
  for (const m of text.matchAll(/(TC-[A-Z]+\d*)-(\d+)(?:–(\d+))?/g)) {
    const [from, to] = [Number(m[2]), Number(m[3] ?? m[2])];
    for (let i = from; i <= to; i++) out.push(`${m[1]}-${i}`);
  }
  return out;
};
const traceRows = (heading) => {
  const sec = plan.split(heading)[1].split('\n### ')[0];
  return sec.split('\n').filter((l) => /^\| (FR-|G\d|R\d|US-)/.test(l)).map((l) => ({ key: l.split('|')[1].trim(), tcs: ids(l) }));
};

// ---- results ----
function collect(files) {
  const res = {};
  const walk = (s) => {
    for (const spec of s.specs ?? []) for (const t of spec.tests) {
      const r = t.results.at(-1);
      const ann = Object.fromEntries((t.annotations ?? []).map((a) => [a.type, a.description]));
      const metrics = Object.fromEntries((t.annotations ?? []).filter((a) => a.type === 'metric').map((a) => a.description.split('=')));
      const err = (r?.error?.message ?? '').replace(/\x1b\[[0-9;]*m/g, '').split('\n').filter(Boolean).slice(0, 3).join(' / ');
      res[spec.title.split(' ')[0]] = { status: r?.status ?? 'missing', duration: r?.duration ?? 0, err, ann, metrics };
    }
    (s.suites ?? []).forEach(walk);
  };
  let meta = null;
  for (const f of files) {
    const j = read(f, null);
    if (!j) continue;
    j.suites.forEach(walk);
    meta ??= j.stats;
  }
  return { res, meta };
}
const { res, meta } = collect(['results.json', 'results-g5slow.json']);
const run2 = collect(['results-run2.json', 'results-run2-g5slow.json']).res;
const late = collect(['results-m.json']).res;
for (const [id, r] of Object.entries(late)) if (res[id]?.status === 'skipped' && r.status !== 'skipped') res[id] = { ...r, late: true };
const lateIds = Object.keys(res).filter((id) => res[id].late);
const gifs = read('gif-meta.json', {});
const cls = read('classify.json', {});
const envUp = read('env-up.json', null);
const notes = fs.existsSync(path.join(here, 'report-notes.txt')) ? fs.readFileSync(path.join(here, 'report-notes.txt'), 'utf8') : '';

const TH = { passed: 'ผ่าน', failed: 'ไม่ผ่าน', timedOut: 'ไม่ผ่าน (timeout)', interrupted: 'ไม่ผ่าน (ถูกขัด)', skipped: 'ยังไม่รัน', missing: 'ไม่มีผล' };
const ok = (id) => res[id]?.status === 'passed';
const failed = (id) => ['failed', 'timedOut', 'interrupted'].includes(res[id]?.status);
const count = (f, lvl) => tcs.filter((t) => (!lvl || t.level === lvl) && f(t.id)).length;
const skipped = (id) => res[id]?.status === 'skipped';

// ---- table ----
const rows = tcs.map((t) => {
  const r = res[t.id] ?? { status: 'missing' };
  const g = gifs[t.id];
  const gif = r.status === 'skipped' ? '— (ยังไม่รัน)' : g ? `\`hw/${g.gif}\` (${(g.bytes / 1024).toFixed(0)} KB · ${g.seconds} s${g.speed > 1 ? ` · เร่ง ×${g.speed}` : ''})` : '**ไม่มี GIF**';
  const c = cls[t.id];
  const why = failed(t.id) ? `${c ? `**${c.class}** · ${c.reason}` : '**ยังไม่จัดประเภท**'}<br>\`${r.err.replace(/\|/g, '\\|').slice(0, 220)}\`` : r.status === 'skipped' ? 'รอระยะ M (`test.skip`)' : r.late ? 'รันหลังระยะ M (`results-m.json`) จากไฟล์ที่ commit แล้ว' : '';
  return `| ${t.id} | ${t.level} | ${TH[r.status] ?? r.status} | ${(r.duration / 1000).toFixed(1)} | ${gif} | ${why} |`;
});

const byClass = {};
for (const t of tcs) if (failed(t.id)) byClass[cls[t.id]?.class ?? 'ยังไม่จัดประเภท'] = (byClass[cls[t.id]?.class ?? 'ยังไม่จัดประเภท'] ?? 0) + 1;

// ---- exit criteria ----
const must = tcs.filter((t) => t.level === 'Must').length;
const should = tcs.filter((t) => t.level === 'Should').length;
const mustOk = count(ok, 'Must');
const shouldOk = count(ok, 'Should');
const shouldSkip = count(skipped, 'Should');
const highOpen = tcs.filter((t) => failed(t.id) && cls[t.id]?.class === 'เว็บผิด' && cls[t.id]?.severity === 'สูง').map((t) => t.id);
const midOpen = tcs.filter((t) => failed(t.id) && cls[t.id]?.class === 'เว็บผิด' && cls[t.id]?.severity === 'ปานกลาง').map((t) => t.id);
const lowOpen = tcs.filter((t) => failed(t.id) && cls[t.id]?.class === 'เว็บผิด' && cls[t.id]?.severity === 'ต่ำ').map((t) => t.id);
const perf = Number(res['TC-PERF-1']?.metrics.perf_seconds ?? NaN);
const gifList = Object.values(gifs);
const gifTotal = gifList.reduce((s, g) => s + g.bytes, 0);
const gifOver = Object.entries(gifs).filter(([, g]) => g.bytes > 3 * 1024 * 1024 || g.seconds > 20.05).map(([k]) => k);
const gifMax = gifList.reduce((m, g) => Math.max(m, g.bytes), 0);
const run2Ids = Object.keys(run2);
const diff = run2Ids.filter((id) => !res[id]?.late && run2[id].status !== res[id]?.status); // late rows were skipped in both D4 runs
const trace = (heading, label) => {
  const tr = traceRows(heading);
  const miss = tr.filter((r) => !r.tcs.some(ok)).map((r) => `${r.key} (${r.tcs.map((id) => `${id} ${TH[res[id]?.status ?? 'missing']}`).join(', ')})`);
  return { text: `${label} ${tr.length - miss.length}/${tr.length}`, miss };
};
const fr = trace('### 5.1', 'FR');
const br = trace('### 5.2', 'BR');
const us = trace('### 5.3', 'US Must');
const met = (b) => (b ? '**ผ่าน**' : '**ไม่ผ่าน**');

const exit = [
  `| X1 | Must ผ่าน 100% | ${mustOk}/${must} | ${met(mustOk === must)} |`,
  `| X2 | Should ผ่าน ≥ 90% (≥ ${Math.ceil(should * 0.9)}/${should}) | ${shouldOk}/${should}${shouldSkip ? ` (ยังไม่รัน ${shouldSkip}: TC-M-1 · TC-M-2 รอระยะ M)` : lateIds.length ? ` (${lateIds.join(' · ')} รันหลังระยะ M)` : ''} | ${shouldOk >= Math.ceil(should * 0.9) ? met(true) : shouldOk + shouldSkip >= Math.ceil(should * 0.9) ? `**ยังไม่ผ่าน** (ถ้า TC-M-1/2 ผ่านหลังระยะ M จะได้ ${shouldOk + shouldSkip}/${should})` : met(false)} |`,
  `| X3 | ข้อบกพร่องรุนแรงสูงที่เปิด = 0 · ปานกลาง ≤ 2 | สูง ${highOpen.length}${highOpen.length ? ` (${highOpen.join(' · ')})` : ''} · ปานกลาง ${midOpen.length}${midOpen.length ? ` (${midOpen.join(' · ')})` : ''} · ต่ำ ${lowOpen.length}${lowOpen.length ? ` (${lowOpen.join(' · ')}: ไม่รั่วข้อมูล ผิดเฉพาะรหัส HTTP)` : ''} | ${met(highOpen.length === 0 && midOpen.length <= 2)} |`,
  `| X4 | ชุด 30 ใบ ≤ 60 วินาที · health ≤ 600 วินาที | TC-PERF-1 ${isNaN(perf) ? 'ไม่มีค่า' : `${perf} วินาที`} · health ${envUp ? `${envUp.seconds} วินาที` : 'ไม่มีค่า'} | ${met(perf <= 60 && envUp && envUp.seconds <= 600)} |`,
  `| X5 | รันชุดเต็ม 2 รอบ ผลตรงกัน 100% | ${run2Ids.length ? `รอบ 2 (\`results-run2*.json\` · ไม่บันทึกวิดีโอ): ${run2Ids.length - diff.length}/${run2Ids.length} ข้อได้ผลเดียวกับรอบ 1${diff.length ? ` · ต่าง: ${diff.join(' · ')}` : ''}` : 'ยังไม่ได้รันรอบที่ 2'} | ${met(run2Ids.length > 0 && diff.length === 0)} |`,
  `| X6 | GIF 90/90 · ≤ 20 s · ≤ 3 MB | ${gifList.length}/${tcs.length} (ยังไม่รัน ${count(skipped)}) · เกินเพดาน ${gifOver.length} · ใหญ่สุด ${(gifMax / 1024 / 1024).toFixed(2)} MB · รวม ${(gifTotal / 1024 / 1024).toFixed(1)} MB | ${gifList.length === tcs.length && gifOver.length === 0 ? met(true) : gifOver.length === 0 && gifList.length + count(skipped) === tcs.length ? '**ยังไม่ผ่าน** (ขาดเฉพาะข้อที่ยังไม่รัน)' : met(false)} |`,
  `| X7 | FR 16/16 · BR 16/16 · US Must 20/20 มี TC ที่ผ่าน | ${fr.text} · ${br.text} · ${us.text}${[...fr.miss, ...br.miss, ...us.miss].length ? ` · ขาด: ${[...fr.miss, ...br.miss, ...us.miss].join(' · ')}` : ''} | ${met(!fr.miss.length && !br.miss.length && !us.miss.length)} |`,
];

const total = tcs.length;
const md = `# TEST REPORT · ReceiptRush (ข้อ 8 · แทร็ก B) · ระยะ D4

> ไฟล์นี้สร้างด้วย \`node test/e2e/make-report.mjs\` จาก \`test/e2e/results.json\` (+ \`results-g5slow.json\`) · ตัวเลขทุกตัวมาจากผลรัน ไม่พิมพ์เอง · ประเภทความล้มเหลวมาจาก \`test/e2e/classify.json\` (ผู้ทดสอบตัดสิน)

- วันที่รัน: ${meta ? new Date(meta.startTime).toLocaleString('sv-SE', { timeZone: 'Asia/Bangkok' }) : '—'} (Asia/Bangkok) · เวลารันรวม ${meta ? (meta.duration / 60000).toFixed(1) : '—'} นาที (รอบหลัก)
- สภาพแวดล้อม: Windows 11 · Docker Desktop · \`docker compose -p cwn-b-e2e\` ใน \`hw/app\` (\`.env\` จาก \`.env.example\`: \`AI_MODE=mock\` · \`BUG_MODE=0\` · \`MOCK_DELAY_MS=200\`) · URL \`http://127.0.0.1:3430\` · Playwright \`@playwright/test\` 1.65.0 · Chromium (revision 1254) · viewport 1280 × 800 · workers 1 · retries 0 · video on
- ลำดับรัน: รอบหลัก \`npx playwright test receiptrush.spec.ts\` (TC-FO-1 ข้อสุดท้าย) → รอบแยก \`npx playwright test g5-slow.spec.ts\` (TC-G5-7/8 ตั้ง \`MOCK_DELAY_MS\` แล้วคืน 200)
- GIF: \`node test/e2e/make-gifs.mjs\` (10 fps · กว้าง 960 px · ≤ 20 วินาที · ≤ 3 MB) เริ่มที่จุด \`rec-start\` ของแต่ละข้อ (ขั้นเตรียมผ่าน API ไม่บันทึกตามแผน 2.1)

## สรุปจำนวน

| รายการ | จำนวน |
|---|---:|
| Test Case ทั้งหมด | ${total} |
| ผ่าน | ${count(ok)} |
| ไม่ผ่าน | ${count(failed)} |
| ยังไม่รัน | ${count(skipped)} |
${Object.entries(byClass).map(([k, v]) => `| ไม่ผ่าน · ${k} | ${v} |`).join('\n')}
| Must ผ่าน | ${mustOk}/${must} |
| Should ผ่าน | ${shouldOk}/${should} |

## ผลรายข้อ

| รหัส | ระดับ | ผล | เวลา (s) | GIF | ประเภทและเหตุ (ข้อที่ไม่ผ่าน) |
|---|---|---|---:|---|---|
${rows.join('\n')}

## Exit Criteria (TEST-PLAN หัวข้อ 6)

| ข้อ | เงื่อนไข | ค่าที่วัดได้ | ผล |
|---|---|---|---|
${exit.join('\n')}

${notes}`;
fs.writeFileSync(path.join(here, '..', 'TEST-REPORT.md'), md);
console.log(`TEST-REPORT.md: ${count(ok)} pass · ${count(failed)} fail · ${count(skipped)} skipped · GIF ${gifList.length}`);
