// Builds hw/test/BUG-HUNT.md: Test Cases that fail only under BUG_MODE=1 (D5 run in test/evidence/bughunt/)
// compared with the BUG_MODE=0 run (results.json + results-g5slow.json).
// Rule per TC (tester's judgement) comes from bughunt-map.json; free text from bughunt-notes.txt.
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const p = (...f) => path.join(here, ...f);
const load = (files) => {
  const res = {};
  let stats = null;
  const walk = (s) => {
    for (const spec of s.specs ?? []) for (const t of spec.tests) {
      const r = t.results.at(-1);
      const err = (r?.error?.message ?? '').replace(/\x1b\[[0-9;]*m/g, '').split('\n').map((l) => l.trim()).filter((l) => l && !/^(Error: )?expect\(|^- Expected\s+-|^\+ Received\s+\+|^(Array \[|Object \{|\]|\})$/.test(l)).slice(0, 4).join(' · ');
      res[spec.title.split(' ')[0]] = { status: r?.status, err };
    }
    (s.suites ?? []).forEach(walk);
  };
  for (const f of files) if (fs.existsSync(f)) { const j = JSON.parse(fs.readFileSync(f, 'utf8')); stats ??= j.stats; j.suites.forEach(walk); }
  return { res, stats };
};
const b0 = load([p('results.json'), p('results-g5slow.json')]).res;
const { res: b1, stats } = load([p('..', 'evidence', 'bughunt', 'results.json'), p('..', 'evidence', 'bughunt', 'results-g5slow.json')]);
const map = JSON.parse(fs.readFileSync(p('bughunt-map.json'), 'utf8'));
const notes = fs.readFileSync(p('bughunt-notes.txt'), 'utf8');
const plan = fs.readFileSync(p('..', 'TEST-PLAN.md'), 'utf8');
const order = plan.split('\n').filter((l) => l.startsWith('| TC-')).map((l) => l.split('|')[1].trim());

const bad = (s) => ['failed', 'timedOut', 'interrupted'].includes(s);
const n = (r, f) => order.filter((id) => f(r[id]?.status)).length;
const only1 = order.filter((id) => bad(b1[id]?.status) && !bad(b0[id]?.status));
const both = order.filter((id) => bad(b1[id]?.status) && bad(b0[id]?.status));
const rules = [...new Set(only1.map((id) => map[id]?.rule ?? '?'))];
const direct = (rule) => only1.filter((id) => map[id]?.rule === rule && map[id]?.kind === 'ตรง');

const md = `# BUG HUNT · ReceiptRush (ข้อ 8 · แทร็ก B) · ระยะ D5

> สร้างด้วย \`node test/e2e/make-bughunt.mjs\` จากผลรันจริง: \`test/evidence/bughunt/results.json\` + \`results-g5slow.json\` (BUG_MODE=1) เทียบกับ \`test/e2e/results.json\` + \`results-g5slow.json\` (BUG_MODE=0 รอบ D4) · console ของรอบ BUG_MODE=1 อยู่ที่ \`test/evidence/bughunt/run.txt\`

**ไม่ได้เปิด อ่าน หรือค้นหา \`hw/docs/BUGS-SECRET.md\`** (และไม่เปิดโค้ดใน \`hw/app/web/\`) ตลอดระยะ D4–D5 · ข้อสรุปทั้งหมดมาจากผลรันชุดทดสอบเดียวกับ D4 (black-box)

## วิธีรัน

1. \`BUG_MODE=1 docker compose -p cwn-b-e2e up -d web\` → \`docker compose -p cwn-b-e2e exec -T web printenv BUG_MODE\` = \`1\` (บรรทัดแรกและบรรทัดท้ายของ \`run.txt\`)
2. ชุดทดสอบเดิมไม่แก้ assertion: \`PW_VIDEO=off PW_JSON=../evidence/bughunt/results.json npx playwright test receiptrush.spec.ts\` แล้ว \`… results-g5slow.json … g5-slow.spec.ts\` (ปิดวิดีโอด้วยตัวแปร env เท่านั้น) · unit test ได้ \`BUG_MODE\` ค่าเดียวกับ container \`web\` (\`1\`)
3. คืนค่า \`docker compose -p cwn-b-e2e up -d web\` (BUG_MODE=0 จาก \`.env\`) ก่อนปิดระบบ

## ผลรวม

| รอบ | ทั้งหมด | ผ่าน | ไม่ผ่าน | ยังไม่รัน |
|---|---:|---:|---:|---:|
| BUG_MODE=0 (D4) | ${order.length} | ${n(b0, (s) => s === 'passed')} | ${n(b0, bad)} | ${n(b0, (s) => s === 'skipped')} |
| BUG_MODE=1 (D5) | ${order.length} | ${n(b1, (s) => s === 'passed')} | ${n(b1, bad)} | ${n(b1, (s) => s === 'skipped')} |

- ไม่ผ่านทั้ง 2 รอบ (ไม่นับเป็นบั๊กของ BUG_MODE): ${both.join(' · ') || '—'}
- ยังไม่รันทั้ง 2 รอบ: ${order.filter((id) => b0[id]?.status === 'skipped' && b1[id]?.status === 'skipped').join(' · ') || '—'} (รอระยะ M) · ผลที่รันภายหลังอยู่ใน \`e2e/results-m.json\` และ TEST-REPORT (ตรวจไฟล์ผลระยะ M ที่ commit แล้ว ไม่ได้วัดกติกาของเว็บ)
- **ไม่ผ่านเฉพาะ BUG_MODE=1: ${only1.length} ข้อ** ชี้ไปที่กติกา ${rules.join(' · ')}

## Test Case ที่ไม่ผ่านเฉพาะ BUG_MODE=1

| รหัส | กติกา | ชนิด | ข้อความจากผลรัน (results.json) | เหตุผล |
|---|---|---|---|---|
${only1.map((id) => `| ${id} | ${map[id]?.rule ?? '?'} | ${map[id]?.kind ?? '?'} | \`${b1[id].err.replace(/\|/g, '\\|').slice(0, 200)}\` | ${map[id]?.why ?? ''} |`).join('\n')}

ชนิด: **ตรง** = ข้อที่ทดสอบค่าขอบของกติกานั้นเอง · **ผลพ่วง** = ข้อของกติกาอื่นที่ใช้ข้อมูลซึ่งพึ่งค่าขอบนั้น (เช่นไฟล์ \`i2_s500000_t500000_*\` ที่ TEST-DATA กำหนดให้เป็น WARN ด้วย R1) จึงล้มที่ขั้นเตรียมหรือที่ตัวเลข

## ข้อสรุป

**จับได้ ${rules.filter((r) => r !== '?').length} ข้อจาก 3** · ${rules.filter((r) => r !== '?').map((r) => `${r}: ${direct(r).join(' · ')}`).join(' · ')}

${notes}`;
fs.writeFileSync(p('..', 'BUG-HUNT.md'), md);
console.log(`BUG-HUNT.md: only under BUG_MODE=1 ${only1.length} TC -> rules ${rules.join(', ')} · both ${both.join(' ')}`);
console.log(only1.map((id) => `${id}\t${b1[id].err.slice(0, 160)}`).join('\n'));
