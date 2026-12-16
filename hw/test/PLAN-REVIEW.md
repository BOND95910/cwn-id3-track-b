# PLAN-REVIEW · ตรวจไขว้ Test Plan (D3) · ReceiptRush ข้อ 8

## ผู้เขียนและผู้ตรวจ (ตรงกับ `hw/test/agent-team/cwn-b-d23-20261215-143422/ledger.jsonl`)

| บทบาท | บัญชี | CLI | ค่าย | โมเดล | แถวใน ledger |
| --- | --- | --- | --- | --- | --- |
| ผู้เขียน Test Plan | `yolo1` | `claude` (Claude Code) | Anthropic | `opus` | `D2#w1` |
| ผู้ตรวจไขว้ | `cyolo1` | `codex` (Codex CLI) | OpenAI | `gpt-6-luna` | `D2#r1` |

- รันด้วย `agent-team` (`team.py run --workers yolo1,cyolo1`) แบบ node `type: review` (worker = yolo · reviewer = cyolo · `max_rounds=2`)
- หลักฐาน: `agent-team/cwn-b-d23-20261215-143422/` · คำสั่งงานของผู้เขียนและเกณฑ์ของผู้ตรวจอยู่ใน `graph.json` · คำตอบผู้เขียน `out/D2.r1.work.md` · ผลตรวจ `out/D2.r1.review.md` · tokens ต่อบัญชีใน `ledger.jsonl`
- workspace ของ run มีเฉพาะ `docs/` (USER-STORIES · REQUIREMENTS · DESIGN · TEST-DATA · **ไม่มี** `BUGS-SECRET.md`) · `spec/` (README และไฟล์โจทย์ข้อ 8) · `test/CHARTERS.md` · `test/EXPLORATION.md` · ไม่มีโค้ดเว็บ

## ผลตรวจ

ผู้ตรวจตอบ **APPROVED ในรอบที่ 1** และไม่แจ้งข้อบกพร่องระดับใดเลย (ข้อความเต็ม: "มี 90 Test Case; พบครบ 18 รหัสขั้นต่ำและผลที่คาดตรงโจทย์ ครอบคลุม FR 16/16, BR 16/16 และมี Exit Criteria เชิงตัวเลขครบเกณฑ์ D2a–D2d โดยไม่พบข้อระดับสูง") จึงไม่มีข้อรุนแรงสูงที่ต้องแก้

ผู้สอบไม่เชื่อผลตรวจอย่างเดียว ตรวจซ้ำด้วยสคริปต์จากไฟล์จริง (2026-12-15):

| ข้อที่ผู้ตรวจอ้าง | วิธีตรวจซ้ำ | ผล |
| --- | --- | --- |
| 90 Test Case | `grep -c '^\| TC-' test/TEST-PLAN.md` | 90 (ไม่ซ้ำ 90) · Must 77 · Should 13 ตรงตารางนับหัวข้อ 7 |
| Test Case ขั้นต่ำครบ | นับแถวของ TC-R1-1…3 · TC-R2-1…6 · TC-R3-1…3 · TC-R4-1…3 · TC-PRI-1 · TC-PRI-2 · TC-MOCK-1 | 18 รหัส มีรหัสละ 1 แถว |
| FR 16/16 · BR 16/16 | ดึงรหัส `FR-xx` จาก `docs/REQUIREMENTS.md` และ G1–G12 · R1–R4 แล้วหาในแถว `\| TC-` | ไม่ขาดข้อใด · User Story ระดับ Must 20 ข้อมีในแผนครบ |
| Exit Criteria เป็นตัวเลข | อ่านหัวข้อ 6 | 7 ข้อ (X1–X7) ทุกข้อมีค่าเกณฑ์เป็นตัวเลข |
| ค่าขอบตรงตัว | หาในแถว Test Case | G5 59 · 60 · 61 วินาที (TC-G5-4…6 unit · TC-G5-7/8 E2E) · G6 P + n = 200/201 และ 207 · 208 · 209 · `Retry-After` |

## หมายเหตุ

- ผู้สอบใส่ "ข้อที่ผู้ตรวจไขว้มักจับได้" 4 ข้อไว้ในคำสั่งของผู้เขียนตั้งแต่ต้น (ค่าขอบ G5/G6 ตรงตัว · Test Case ไฟล์ผลระยะ M ต้องทำซ้ำได้ · Traceability ต้องครบทุก FR และ User Story ระดับ Must · ใช้สิ่งที่ส่งต่อจาก EXPLORATION) โดยมาจากข้อรุนแรงสูงที่ผู้ตรวจจับได้ในข้อ 10 · เหตุผล: บัญชี `cyolo1` เป็นแพลนฟรี ต้องลดจำนวนรอบ · ข้อความเต็มอยู่ท้าย `prompt` ใน `graph.json`
- Codex CLI ไม่เก็บ session rollout ไว้ (ephemeral) หลักฐานของผู้ตรวจจึงเป็นแถว `D2#r1` ใน `ledger.jsonl` (280,567 input tokens) และไฟล์ `out/D2.r1.review.md`
