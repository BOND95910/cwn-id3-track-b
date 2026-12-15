# REPORT · cwn-b-receiptrush

**run:** `cwn-b-receiptrush-20261215-131755` · `/workspace/.agent-team/cwn-b-receiptrush-20261215-131755` · โจทย์: สร้างระบบ ReceiptRush (ข้อ 8 · แทร็ก B · ป้ายเครื่อง hw-3b-x8wala · nonce x8waladvy29q · SEED 1507384246) ให้ครบตามเอกสาร /workspace/cwn-b/hw/docs/ (USER-STORIES · REQUIREMENTS · DESIGN · TEST-DATA · BUGS-SECRET) และโจทย์ /workspace/cwn-b/spec/08_receiptrush.md + /workspace/cwn-b/spec/README.md: เว็บ Next.js + PostgreSQL (Outbox + Dispatcher) พอร์ต 3430 โหมดจำลองผ่าน NGINX least_conn + mock-ai-0/1 ที่ตอบแบบ vLLM (OpenAI Chat Completions + logprobs) และชุด AI ที่รันบนเครื่องเช่า 2 GPU: เทรน LoRA ของ Qwen/Qwen3-VL-2B-Instruct แบบ DDP 2 GPU (torchrun) บน CORD-v2 split train 800 ใบ เลือก checkpoint ด้วย validation 100 ใบ ไม่เกิน 60 นาที, Serving vLLM 2 replica พอร์ต 8001/8002 หลัง NGINX :8080 แบบ c1/c2/c3, สคริปต์วัดชุดลับ (Baseline = โมเดลตั้งต้นไม่ใส่ adapter) · loadgen แบบ stream วัด TTFT · failover และ Live Training Dashboard · โค้ดอ้างอิงที่ใช้ต่อยอดได้: /workspace/cwn-b/ref/receipt_desk/app (CORD + LoRA DDP + Next.js ชุดเดียวกัน) · /workspace/cwn-b/ref/sitesafe_web (Outbox + Dispatcher + rules) · /workspace/cwn-b/ref/lab2_vlm · /workspace/cwn-b/ref/lab7_llm_serving_lb · /workspace/cwn-b/ref/lab4_ddp · ห้ามใช้ split test ของ CORD-v2 · ห้ามใส่ค่า API key หรือ token จริงในไฟล์ใด

## ตารางบล็อก (แผน vs จริง)

| บล็อก | สกิล | บัญชีแผน | บัญชีจริง | นาทีแผน | นาทีจริง | tokens (ไม่รวม cache read) | ครั้ง | สถานะ | ไฟล์ผล |
|---|---|---|---|---|---|---|---|---|---|
| **B01** | 🧠 yolo | yolo1(ทำ) | yolo1(ทำ) | 3.99 | 0.35 | 25,808 | 1 | ok | ✅ docker-compose.yml |
| B02 | ⚖️ debate | yolo1(ตอบ), cyolo1(ตอบ), yolo2(ตัดสิน) | yolo2(ตอบ), cyolo1(ตอบ), yolo1(ตัดสิน) | 7.18 | 1.28 | 79,087 | 3 | ok | ✅ ai/train/DECISION.md |
| **B03** | 🧠 yolo | yolo1(ทำ) | yolo1(ทำ) | 9.97 | 1.12 | 47,496 | 1 | ok | ✅ web/db/schema.sql |
| B04 | 🔍 review | yolo1(ทำ), cyolo1(ตรวจ) | yolo2(ทำ), cyolo1(ตรวจ), yolo1(ทำ) | 14.46 | 3.22 | 131,744 | 4 | ok | ✅ web/lib/rules.ts |
| B05 | 🧠 yolo | yolo2(ทำ) | yolo1(ทำ) | 9.97 | 0.63 | 39,794 | 1 | ok | ✅ mock-ai/server.js |
| B06 | 🧠 yolo | yolo1(ทำ) | yolo1(ทำ) | 19.95 | 3.93 | 116,038 | 1 | ok | ✅ web/dispatcher/index.ts |
| **B07** | 🧠 yolo | yolo1(ทำ) | yolo2(ทำ) | 19.95 | 9.43 | 175,358 | 1 | ok | ✅ web/app/api/batches/route.ts |
| **B08** | 🧠 yolo | yolo1(ทำ) | yolo2(ทำ) | 19.95 | 10.07 | 176,784 | 1 | ok | ✅ web/app/results/page.tsx |
| B09 | 🧠 yolo | yolo1(ทำ) | yolo2(ทำ) | 19.95 | 22.03 | 9,175 | 1 | ok | ✅ ai/train/train_lora.py |
| B10 | 🧠 yolo | yolo1(ทำ) | yolo1(ทำ) | 9.97 | 5.35 | 155,680 | 1 | ok | ✅ ai/serve/serve.sh |
| B11 | 🧠 yolo | yolo2(ทำ) | yolo2(ทำ) | 9.97 | 6.07 | 135,468 | 1 | ok | ✅ ai/loadgen/loadgen.py |
| B12 | 🧠 yolo | yolo1(ทำ) | yolo1(ทำ) | 9.97 | 0.98 | 48,160 | 1 | ok | ✅ dashboard/server.py |
| B13 | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 5.98 | 0.55 | 23,852 | 1 | ok | ✅ scripts/make_fixtures.py |
| **B14** | 🧠 yolo | yolo1(ทำ) | yolo1(ทำ) | 9.97 | 15.00 | 183,896 | 1 | ok | ✅ TEST.md |

- tokens รวมของบล็อก **1,348,340** = ผลรวมจาก ledger ของ run (19 การเรียก) **1,348,340** ✅ ตรงกัน
- การเรียกที่ไม่ใช่บล็อก (ตรวจความพร้อม ฯลฯ): 0 ครั้ง · 0 tokens (ไม่นับในตาราง)
- เวลารวม: แผน 68.3 นาที · จริง 38.4 นาที
- บล็อกเสร็จ 14/14

## ภาพ

![Gantt จริง](gantt-actual.png)

![แผน vs จริง](compare.png)

## ความต่างระหว่างแผนกับของจริง

- B04: แผน yolo1(ทำ), cyolo1(ตรวจ) → จริง yolo2(ทำ), cyolo1(ตรวจ), yolo1(ทำ)
- B05: แผน yolo2(ทำ) → จริง yolo1(ทำ)
- B07: แผน yolo1(ทำ) → จริง yolo2(ทำ)
- B08: แผน yolo1(ทำ) → จริง yolo2(ทำ)
- B09: แผน yolo1(ทำ) → จริง yolo2(ทำ)
- (export ส่งเป็นฝั่ง yolo/cyolo ไม่ผูกบัญชี เพื่อให้ failover ของ agent-team ทำงาน → agent-team เลือกบัญชีในฝั่งเองตามโหลด/โควตา ดู references/run.md)
- event worker_stop:  → โควตา 86% ≥ เกณฑ์ 80%

### บล็อกที่คลาดจากแผนมากที่สุด (เขียนเพิ่มด้วยมือ จากตารางข้างบน · `agent-team/ledger.jsonl` · `agent-team/out/` · `agent-team/msgs/`)

- **คลาดมากที่สุดเป็นนาที: B06 Dispatcher** · แผน 19.95 นาที จริง 3.93 นาที (−16.0 นาที · ใช้ 20% ของเวลาแผน) · ทำรอบเดียว ไม่มีรอบแก้ · 116,038 tokens. บล็อกเขียนโค้ดสกิล yolo เกือบทุกบล็อกเสร็จเร็วกว่าแผน (บล็อก yolo 11 บล็อกรวม: แผน 143.6 นาที จริง 75.0 นาที = 52% · ถ้าไม่นับ B09 และ B14 ที่เกินแผน จะต่ำกว่านี้อีก) จึงเป็นเวลาแผนที่สูงเกินจริง ไม่ใช่เหตุเฉพาะของ B06
- **เกินแผนมากที่สุด: B14 รวมระบบ** · แผน 9.97 นาที จริง 15.00 นาที (+5.03 นาที · 150%) · ไม่ได้ชนเพดาน (timeout ของบล็อก 2,400 วินาที จริง 900 วินาที). สาเหตุมาจาก B01: `out/B01.md` บันทึกว่า "ไม่ได้สร้าง `.env.example`, `web/package.json`, `web/Dockerfile`, `tsconfig.json`, `next.config.mjs` และ `logs/.gitkeep` เพราะคำสั่งให้เขียนเฉพาะ `docker-compose.yml`" ทั้งที่ไฟล์เหล่านี้อยู่ในเงื่อนไข done ของ B01 (B01 จึงใช้แค่ 0.35 จาก 3.99 นาที) · `msgs/B14__progress.md` แสดงว่า B14 ต้องสร้างโครงเว็บ (package.json · tsconfig · next.config · instrumentation · Dockerfile) และ `.env.example` เอง ก่อน `docker compose up --build` · npm test · smoke V1–V16 สองรอบ · V17 · loadgen
- **เกินแผนอีกบล็อก: B09 เทรน LoRA** · แผน 19.95 นาที จริง 22.03 นาที (+2.08 นาที) · `msgs/B09__progress.md` แสดงว่าทดสอบ `train_lora.py` กับ Qwen3-VL-2B จริงบน CPU 1 step และ `torchrun` 2 rank แบบ dry-run ซึ่งช้าบน CPU · ledger บันทึก token ของ B09 เพียง 9,175 (output 3,246) ต่ำกว่าบล็อกขนาดเดียวกันมาก ยังไม่ทราบสาเหตุ (ไม่ได้ตรวจ) · บัญชี yolo2 ถึงโควตา 86% ตอน B09 จบ (`board.md` บรรทัด 48)
- **บทเรียนสำหรับแผนครั้งถัดไป:** (1) คำสั่งของบล็อกต้องบอกให้ทำ "ทุกไฟล์ในเงื่อนไข done" ไม่ใช่เฉพาะไฟล์ `output` (2) บล็อกรวมระบบที่ build image และรัน smoke ควรตั้งเวลาแยกจากบล็อกเขียนโค้ด (3) ใช้ k ใน `calib.json` คูณเวลาแผน

## ตัวปรับเวลา k (calib.json)

`/workspace/plans/calib.json`: {"yolo": 0.4165, "debate": 0.1426, "review": 0.1775, "cyolo": 0.0733}

k = นาทีจริง ÷ นาทีแผน (ก่อนคูณ k) แยกตามสกิล · `plan` ครั้งถัดไปคูณเวลาแต่ละบล็อกด้วย k ของสกิลนั้น
