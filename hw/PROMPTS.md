# PROMPTS · ReceiptRush (ข้อ 8 · แทร็ก B)

พรอมต์ทุกขั้นที่ใช้จริง เรียงตามรหัสขั้นในเกณฑ์คะแนน · คำตอบของ AI อยู่ใน `results/answers/`

## ระยะ A · A1–A4 (USER-STORIES · REQUIREMENTS · DESIGN · TEST-DATA · BUGS-SECRET)

ผู้รัน: Claude Code (Claude Opus 5.5) แบบ sub-agent 1 ตัวต่อข้อ · ผู้ใช้สั่งว่า "ทำข้อ 8 กับ 10 วางแผนมาให้ผมก่อน" แล้วอนุมัติแผน · พรอมต์ที่ส่งให้ sub-agent:

~~~~text
You are the fork writing Phase A (A1–A4) documents for problem 8 ReceiptRush (track B). Execute directly, don't delegate.

Write exactly these 5 files in Thai (same language/style as the instructor example) into C:\src\cwn-track-b\hw\docs\ :
USER-STORIES.md · REQUIREMENTS.md · DESIGN.md · TEST-DATA.md · BUGS-SECRET.md

Sources (read them; you already have the central README and problems/08_receiptrush.md in context):
- Format/depth template: C:\src\Teaching_CWN2026\05_Final_Homework\example\B_beandoctor\docs\*.md (same track B). Match its structure and depth, but every fact must come from ReceiptRush (problems/08_receiptrush.md) and the central README — never carry BeanDoctor facts (bean leaves, its thresholds, its R1–R4) over.
- Useful domain reference (same CORD-v2 dataset): C:\src\Teaching_CWN2026\03_week03\03_Agent_Team_End_to_End\02_receipt_desk\docs\ — skim only.
- Interview = problems/08_receiptrush.md section 1.1. Every user story quotes the interview line it comes from.

Grading rows you must satisfy exactly (README "เกณฑ์คะแนน" A1–A4):
- A1: ≥15 stories (aim 18–20), each with Must/Should/Could, user is one of the 3 roles (เลขานุการ staff1/staff2 · หัวหน้าฝ่ายบุคคล reviewer1 · เจ้าหน้าที่ไอที admin1).
- A2a: BR has all 16 rules G1–G12 + R1–R4; every rule with a number has 3 boundary points that match the problem/README boundary tables exactly (R1 499,999/500,000/500,001; R2 both sides at T=100,000: diff 999/1,000/1,001 under and over, rule |S−T|×100 > T compared in integers; R3 I=0/1/2; R4 T null(t0)/1/2; G1 30/31/0; G2 5 MiB exact/+1 byte; G3 5/6; G4 3/4/no-normal; G5 2 fails then ok / 3 fails / attempts≤3; G6 P+n 199/200/201 + Retry-After formula max(60, ceil((P+n−200)/8)×60); G8 9/10/11 chars; G10 red <80.0: 79.9/80.0/80.1).
- A2b: NFR ≥6 including SLO TTFT p95 ≤2,000 ms, speed p5 ≥15.0 tok/s, error rate <1%, quality target total_exact_pct ≥85.0 and ≥5.0 points over baseline (base model without adapter), max_tokens 512, plus 30-item batch final within 60 s, /api/health within 600 s, API key, failover, data privacy (receipts internal).
- A2c: table User Story → Requirement; every Must story maps to ≥1 FR/BR/NFR.
- A3a: DESIGN.md has 4 Mermaid diagrams that GitHub renders: Architecture (flowchart), ER (erDiagram), Sequence (sequenceDiagram), State (stateDiagram-v2 for QUEUED→PROCESSING→OK/WARN/ALERT/INVALID/ERROR + override). Keep Mermaid syntax conservative (no Thai inside erDiagram attribute names; quote labels with special chars).
- A3b: API contract Dispatcher ↔ NGINX for track B: OpenAI-compatible POST /v1/chat/completions via NGINX :8080 (Authorization: Bearer, model name, image as data URL, system prompt, temperature 0, max_tokens 512, logprobs true, top_logprobs 1, stream for benchmark/SSE), response fields, how answer {total,n_items,sum_items,conf_pct} is derived from raw.text and logprobs of the `total` value tokens (conf = exp(sum logprob), conf_pct = floor(conf×100)), parse failure/truncation → answer null → counts as failure for G5, X-Upstream, X-Request-Id, 60 s timeout. Plus Outbox/Dispatcher design that states how G3, G4, G5, G6 are implemented (FOR UPDATE SKIP LOCKED, urgent streak counter, attempts, 429 Retry-After). Include the amount-normalisation rule (strip every non-digit, empty → null).
- A3c: section "ข้อกำหนดของเว็บเพื่อการตรวจ" with all 5 parts (การเปิดระบบ · บัญชีทดสอบ · ตัวประมวลผลจำลองและ API ทดสอบ · หน้าเว็บและ data-testid · สิ่งที่ชุดทดสอบของผู้สอนตรวจ V1–V17), every data-testid and data-* attribute from the README.
- A4: TEST-DATA.md lists mock filenames for every R1–R4 boundary point (i<I>_s<S>_t<T>.jpg, t0 = total null, conf_pct 90) + G-rule test data + the 18 minimum test cases of problem section 9 (TC-R1-1..3, TC-R2-1..6, TC-R3-1..3, TC-R4-1..3, TC-PRI-1, TC-PRI-2, TC-MOCK-1) + poison/fail2 items. BUGS-SECRET.md: exactly 3 bugs active only when BUG_MODE=1, chosen from R1–R4 and G3–G6, each wrong exactly at a boundary; for each give rule, correct behaviour, buggy behaviour, which boundary file/test exposes it. Pick bugs that the instructor's V-suite will catch (V17 needs ≥3 rules failing).

Placeholders: student tag = `<STUDENT_TAG>` (format hw-<N>b-<nonce6>, filled later). Port 3430, services web/db/nginx/mock-ai-0/mock-ai-1, upstream ports 8001 / 8002.

Self-check before finishing (run it, don't eyeball): a small Python script that counts stories and Must/Should/Could tags, checks each of the 16 rule IDs appears in REQUIREMENTS.md, counts ```mermaid blocks in DESIGN.md (=4, one of each type), and greps every R boundary filename from problems/08_receiptrush.md section 5 appears in TEST-DATA.md. Fix until it passes. Do not commit or create git repos.

Report back (short): files + line counts, story count (Must/Should/Could), NFR count, the 3 chosen bugs, self-check output, and any ambiguity you found in the problem text.
~~~~

## ระยะ B

### B1 · แตกงานเป็นบล็อก (`plan/blocks.json`)

ผู้ใช้สั่ง "เริ่มเลย" ให้ทำระยะ B · Claude Code (Claude Opus 5.5) เขียน `plan/blocks.json` ตามกติกาแตกบล็อกของสกิล `dag-planner` (บล็อกแรก = โครงโปรเจกต์ · บล็อกสุดท้าย = รวม + ทดสอบ `exclusive` · ≥ 4 สกิล · `review` ≥ 1) และข้อกำหนดของผู้ใช้เรื่องบัญชี: `yolo1` (Claude Max) ตัวหลัก · `yolo2` (Claude Pro) ตัวรอง · `cyolo1` (Codex แพลนฟรี) ให้งานน้อยที่สุด

### B2 · DAG · Gantt · What-if

~~~~bash
dagplan.py dag cwn-b-receiptrush --blocks - < blocks.json
dagplan.py plan cwn-b-receiptrush --accounts yolo1,yolo2:15,cyolo1
dagplan.py plan cwn-b-whatif-nocyolo --blocks /workspace/plans/cwn-b-receiptrush/blocks.json --accounts yolo1,yolo2:15
dagplan.py export cwn-b-receiptrush
~~~~

### B3 · พรอมต์ของแต่ละบล็อก ที่ agent-team รันจริง

สร้างโดย `dagplan.py export cwn-b-receiptrush` จาก `plan/blocks.json` · รันด้วย `team.py run graph.json --workers yolo1,yolo2,cyolo1 --worker-token-budget cyolo1=600000,yolo2=1500000`

#### B01

`{"id": "B01", "depends_on": [], "difficulty": 2, "timeout": 900, "account": "yolo"}`

~~~~text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ ReceiptRush (ข้อ 8 · แทร็ก B · ป้ายเครื่อง hw-3b-x8wala · nonce x8waladvy29q · SEED 1507384246) ให้ครบตามเอกสาร /workspace/cwn-b/hw/docs/ (USER-STORIES · REQUIREMENTS · DESIGN · TEST-DATA · BUGS-SECRET) และโจทย์ /workspace/cwn-b/spec/08_receiptrush.md + /workspace/cwn-b/spec/README.md: เว็บ Next.js + PostgreSQL (Outbox + Dispatcher) พอร์ต 3430 โหมดจำลองผ่าน NGINX least_conn + mock-ai-0/1 ที่ตอบแบบ vLLM (OpenAI Chat Completions + logprobs) และชุด AI ที่รันบนเครื่องเช่า 2 GPU: เทรน LoRA ของ Qwen/Qwen3-VL-2B-Instruct แบบ DDP 2 GPU (torchrun) บน CORD-v2 split train 800 ใบ เลือก checkpoint ด้วย validation 100 ใบ ไม่เกิน 60 นาที, Serving vLLM 2 replica พอร์ต 8001/8002 หลัง NGINX :8080 แบบ c1/c2/c3, สคริปต์วัดชุดลับ (Baseline = โมเดลตั้งต้นไม่ใส่ adapter) · loadgen แบบ stream วัด TTFT · failover และ Live Training Dashboard · โค้ดอ้างอิงที่ใช้ต่อยอดได้: /workspace/cwn-b/ref/receipt_desk/app (CORD + LoRA DDP + Next.js ชุดเดียวกัน) · /workspace/cwn-b/ref/sitesafe_web (Outbox + Dispatcher + rules) · /workspace/cwn-b/ref/lab2_vlm · /workspace/cwn-b/ref/lab7_llm_serving_lb · /workspace/cwn-b/ref/lab4_ddp · ห้ามใช้ split test ของ CORD-v2 · ห้ามใส่ค่า API key หรือ token จริงในไฟล์ใด
คุณรับผิดชอบบล็อก B01 (1 ใน 14 บล็อก): โครงโปรเจกต์ Docker Compose · .env.example · Next.js scaffold
รายละเอียดงาน: อ่าน DESIGN.md หัวข้อ 1.1 และ 4 (ส่วนที่ 1) แล้วสร้างโฟลเดอร์ web/ nginx/ mock-ai/ dashboard/ logs/ ai/train ai/serve ai/eval ai/loadgen · ต้องเปิดระบบได้ด้วย cp .env.example .env && docker compose up -d --build && curl http://127.0.0.1:3430/api/health · NGINX mount access log ออกมาที่ logs/nginx_access.log · Next.js 15 + TypeScript + Tailwind · ต้นแบบ /workspace/cwn-b/ref/receipt_desk/app/docker-compose.yml
ไฟล์ผลที่ต้องเขียน: /workspace/plans/cwn-b-receiptrush/app/docker-compose.yml (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/cwn-b-receiptrush/app)
เกณฑ์เสร็จ (ต้องตรวจได้): docker-compose.yml มี service web (127.0.0.1:3430) · db (PostgreSQL 16) · nginx · mock-ai-0 · mock-ai-1 และมี .env.example ครบตาม DESIGN.md หัวข้อ 4 ส่วนที่ 1 (AI_MODE=mock · AI_BASE_URL=http://nginx:8080 · AI_API_KEY=hw-mock-key · AI_MODEL=receiptrush-vlm · ENABLE_TEST_API=1 · TEST_KEY=hw-test-key · BUG_MODE=0 · MOCK_DELAY_MS=200 · STUDENT_TAG=hw-3b-x8wala) · web/package.json · web/Dockerfile · web/tsconfig.json · web/next.config.mjs · logs/.gitkeep
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ docker-compose.yml
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
~~~~

#### B02

`{"id": "B02", "depends_on": [], "difficulty": 2, "timeout": 900, "type": "debate", "accounts": ["yolo", "cyolo"], "judge": "yolo", "judge_difficulty": 2}`

~~~~text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ ReceiptRush (ข้อ 8 · แทร็ก B · ป้ายเครื่อง hw-3b-x8wala · nonce x8waladvy29q · SEED 1507384246) ให้ครบตามเอกสาร /workspace/cwn-b/hw/docs/ (USER-STORIES · REQUIREMENTS · DESIGN · TEST-DATA · BUGS-SECRET) และโจทย์ /workspace/cwn-b/spec/08_receiptrush.md + /workspace/cwn-b/spec/README.md: เว็บ Next.js + PostgreSQL (Outbox + Dispatcher) พอร์ต 3430 โหมดจำลองผ่าน NGINX least_conn + mock-ai-0/1 ที่ตอบแบบ vLLM (OpenAI Chat Completions + logprobs) และชุด AI ที่รันบนเครื่องเช่า 2 GPU: เทรน LoRA ของ Qwen/Qwen3-VL-2B-Instruct แบบ DDP 2 GPU (torchrun) บน CORD-v2 split train 800 ใบ เลือก checkpoint ด้วย validation 100 ใบ ไม่เกิน 60 นาที, Serving vLLM 2 replica พอร์ต 8001/8002 หลัง NGINX :8080 แบบ c1/c2/c3, สคริปต์วัดชุดลับ (Baseline = โมเดลตั้งต้นไม่ใส่ adapter) · loadgen แบบ stream วัด TTFT · failover และ Live Training Dashboard · โค้ดอ้างอิงที่ใช้ต่อยอดได้: /workspace/cwn-b/ref/receipt_desk/app (CORD + LoRA DDP + Next.js ชุดเดียวกัน) · /workspace/cwn-b/ref/sitesafe_web (Outbox + Dispatcher + rules) · /workspace/cwn-b/ref/lab2_vlm · /workspace/cwn-b/ref/lab7_llm_serving_lb · /workspace/cwn-b/ref/lab4_ddp · ห้ามใช้ split test ของ CORD-v2 · ห้ามใส่ค่า API key หรือ token จริงในไฟล์ใด
คุณรับผิดชอบบล็อก B02 (1 ใน 14 บล็อก): ตัดสินค่าเทรน LoRA แบบ DDP และขนาดภาพให้ทัน 60 นาทีและ TTFT p95 ≤ 2000 ms
รายละเอียดงาน: อ่าน /workspace/cwn-b/spec/08_receiptrush.md หัวข้อ 2-3, 6-8 · ข้อมูล: CORD-v2 train 800 ใบ · validation 100 ใบ · ใบเสร็จร้านอาหารอินโดนีเซีย ภาพขนาดปนกันตั้งแต่ราว 228x336 ถึง 3024x4032 · GPU RTX 3090/4090 24 GB × 2 · ผลจากบทเรียน LAB 2 (Qwen3-VL-2B + LoRA บน CORD · 2 epoch · GPU 1 ใบ RTX 4090): ยอดรวมตรง 88.4% → 100% · เทรน 9.2 นาที · VRAM สูงสุด 8.6 GB · adapter 34.9 MB · ต้องใช้ image_size เดียวกันตอนเทรน วัดผล และยิงโหลด · max_tokens 512 · temperature 0
ผลของบล็อกนี้คือเนื้อหาของไฟล์ /workspace/plans/cwn-b-receiptrush/app/ai/train/DECISION.md — ตอบเป็นเนื้อหาไฟล์ฉบับเต็มในคำตอบ ไม่ต้องเขียนไฟล์เอง (ระบบบันทึกคำตอบที่ถูกลงไฟล์นี้ให้)
เกณฑ์เสร็จ (ต้องตรวจได้): ระบุค่าเดียวของ image_size (ด้านยาว) · max_pixels · LoRA r/alpha/dropout/target modules · learning rate · epochs · per-device batch × grad accum บน 2 GPU · วิธีเลือก checkpoint ด้วย validation พร้อมเหตุผล 3 ข้อที่อ้างเวลาเทรน ≤ 60 นาที · TTFT p95 ≤ 2000 ms · และ total_exact_pct ≥ 85.0 และ ≥ Baseline + 5
ห้ามแก้หรือลบไฟล์ใด ๆ ใน app/
ตอบเนื้อหาไฟล์ฉบับเต็มเท่านั้น
~~~~

#### B03

`{"id": "B03", "depends_on": ["B01"], "difficulty": 2, "timeout": 1200, "account": "yolo"}`

~~~~text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ ReceiptRush (ข้อ 8 · แทร็ก B · ป้ายเครื่อง hw-3b-x8wala · nonce x8waladvy29q · SEED 1507384246) ให้ครบตามเอกสาร /workspace/cwn-b/hw/docs/ (USER-STORIES · REQUIREMENTS · DESIGN · TEST-DATA · BUGS-SECRET) และโจทย์ /workspace/cwn-b/spec/08_receiptrush.md + /workspace/cwn-b/spec/README.md: เว็บ Next.js + PostgreSQL (Outbox + Dispatcher) พอร์ต 3430 โหมดจำลองผ่าน NGINX least_conn + mock-ai-0/1 ที่ตอบแบบ vLLM (OpenAI Chat Completions + logprobs) และชุด AI ที่รันบนเครื่องเช่า 2 GPU: เทรน LoRA ของ Qwen/Qwen3-VL-2B-Instruct แบบ DDP 2 GPU (torchrun) บน CORD-v2 split train 800 ใบ เลือก checkpoint ด้วย validation 100 ใบ ไม่เกิน 60 นาที, Serving vLLM 2 replica พอร์ต 8001/8002 หลัง NGINX :8080 แบบ c1/c2/c3, สคริปต์วัดชุดลับ (Baseline = โมเดลตั้งต้นไม่ใส่ adapter) · loadgen แบบ stream วัด TTFT · failover และ Live Training Dashboard · โค้ดอ้างอิงที่ใช้ต่อยอดได้: /workspace/cwn-b/ref/receipt_desk/app (CORD + LoRA DDP + Next.js ชุดเดียวกัน) · /workspace/cwn-b/ref/sitesafe_web (Outbox + Dispatcher + rules) · /workspace/cwn-b/ref/lab2_vlm · /workspace/cwn-b/ref/lab7_llm_serving_lb · /workspace/cwn-b/ref/lab4_ddp · ห้ามใช้ split test ของ CORD-v2 · ห้ามใส่ค่า API key หรือ token จริงในไฟล์ใด
คุณรับผิดชอบบล็อก B03 (1 ใน 14 บล็อก): PostgreSQL schema · migration · seed บัญชีทดสอบ
รายละเอียดงาน: อ่าน DESIGN.md หัวข้อ 1.2 (ER) · 1.4 (State) · 3 · ตาราง items ต้องมี status · original_status (เขียนครั้งเดียว) · seq · attempts · urgent · วันที่ส่งตาม Asia/Bangkok · x_request_id · x_upstream · raw · answer (total · n_items · sum_items · conf_pct) · ตารางตาม ER: users · sessions · batches · items · item_overrides (เพิ่มอย่างเดียว) · upstream_stats · system_state (dispatcher_paused · urgent_streak · last_dispatch_seq) · ต้นแบบ /workspace/cwn-b/ref/sitesafe_web/db/
ไฟล์ผลที่ต้องเขียน: /workspace/plans/cwn-b-receiptrush/app/web/db/schema.sql (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/cwn-b-receiptrush/app)
เกณฑ์เสร็จ (ต้องตรวจได้): web/db/schema.sql · web/db/migrate.ts · web/db/seed.ts · web/lib/db.ts ครบทุกตารางตาม ER ใน DESIGN.md หัวข้อ 1.2 และ seed หน่วยงาน U1/U2 กับบัญชีทดสอบตาม DESIGN.md หัวข้อ 4 ส่วนที่ 2 แบบรันซ้ำได้
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- /workspace/plans/cwn-b-receiptrush/app/docker-compose.yml (ผลของ B01: โครงโปรเจกต์ Docker Compose · .env.example · Next.js scaffold)
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ web/db/schema.sql
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
~~~~

#### B04

`{"id": "B04", "depends_on": ["B01"], "difficulty": 2, "timeout": 1200, "type": "review", "worker": "yolo", "reviewer": "cyolo", "max_rounds": 2, "review_difficulty": 2}`

เกณฑ์ของผู้ตรวจ (`criteria`):

~~~~text
web/lib/rules.ts เป็นที่เดียวของ R1-R4 + G7 + G1-G3 + G6 Retry-After + G8 + G9 + G10 และ BUG_MODE=1 ฝัง 3 บั๊กตาม BUGS-SECRET.md · web/lib/answer.ts ทำตาม DESIGN.md หัวข้อ 2.4 ครบ 8 ข้อ (ตัด code fence 1 ชั้น · norm ยอดเงิน · sum_items · conf_pct จาก logprobs ของค่า total ตัวสุดท้าย) · web/tests/*.test.ts ครอบทุกแถวของตารางค่าขอบในโจทย์และ Test Case ขั้นต่ำหัวข้อ 9 แล้ว npm test ผ่านครบเมื่อ BUG_MODE=0 · ไฟล์ /workspace/plans/cwn-b-receiptrush/app/web/lib/rules.ts มีอยู่จริงและตรงโจทย์ (เปิดไฟล์ตรวจเอง)
~~~~

~~~~text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ ReceiptRush (ข้อ 8 · แทร็ก B · ป้ายเครื่อง hw-3b-x8wala · nonce x8waladvy29q · SEED 1507384246) ให้ครบตามเอกสาร /workspace/cwn-b/hw/docs/ (USER-STORIES · REQUIREMENTS · DESIGN · TEST-DATA · BUGS-SECRET) และโจทย์ /workspace/cwn-b/spec/08_receiptrush.md + /workspace/cwn-b/spec/README.md: เว็บ Next.js + PostgreSQL (Outbox + Dispatcher) พอร์ต 3430 โหมดจำลองผ่าน NGINX least_conn + mock-ai-0/1 ที่ตอบแบบ vLLM (OpenAI Chat Completions + logprobs) และชุด AI ที่รันบนเครื่องเช่า 2 GPU: เทรน LoRA ของ Qwen/Qwen3-VL-2B-Instruct แบบ DDP 2 GPU (torchrun) บน CORD-v2 split train 800 ใบ เลือก checkpoint ด้วย validation 100 ใบ ไม่เกิน 60 นาที, Serving vLLM 2 replica พอร์ต 8001/8002 หลัง NGINX :8080 แบบ c1/c2/c3, สคริปต์วัดชุดลับ (Baseline = โมเดลตั้งต้นไม่ใส่ adapter) · loadgen แบบ stream วัด TTFT · failover และ Live Training Dashboard · โค้ดอ้างอิงที่ใช้ต่อยอดได้: /workspace/cwn-b/ref/receipt_desk/app (CORD + LoRA DDP + Next.js ชุดเดียวกัน) · /workspace/cwn-b/ref/sitesafe_web (Outbox + Dispatcher + rules) · /workspace/cwn-b/ref/lab2_vlm · /workspace/cwn-b/ref/lab7_llm_serving_lb · /workspace/cwn-b/ref/lab4_ddp · ห้ามใช้ split test ของ CORD-v2 · ห้ามใส่ค่า API key หรือ token จริงในไฟล์ใด
คุณรับผิดชอบบล็อก B04 (1 ใน 14 บล็อก): กติกา R1-R4 · G1-G12 · BUG_MODE · ตัวแปลงคำตอบ + conf จาก logprobs · unit test
รายละเอียดงาน: อ่าน REQUIREMENTS.md (BR ทุกข้อพร้อมค่าขอบ 3 จุด) · BUGS-SECRET.md · DESIGN.md หัวข้อ 2.4 และ 3.4 · /workspace/cwn-b/spec/08_receiptrush.md หัวข้อ 2, 4-5 · R1: T ≥ 500,000 WARN · R2: |S − T| × 100 > T อย่างน้อย WARN · R3: I = 0 ALERT · R4: T เป็น null หรือ ≤ 0 INVALID · G7 INVALID > ALERT > WARN > OK · G10 สีแดงเมื่ออัตราปกติ < 80.0 · ตัวแยกชื่อไฟล์จำลอง i<I>_s<S>_t<T> (t0 = null) · ห้ามมีคำใบ้เรื่องบั๊กในชื่อตัวแปรหรือคอมเมนต์ · ต้นแบบ /workspace/cwn-b/ref/sitesafe_web/lib/rules.ts
ไฟล์ผลที่ต้องเขียน: /workspace/plans/cwn-b-receiptrush/app/web/lib/rules.ts (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/cwn-b-receiptrush/app)
เกณฑ์เสร็จ (ต้องตรวจได้): web/lib/rules.ts เป็นที่เดียวของ R1-R4 + G7 + G1-G3 + G6 Retry-After + G8 + G9 + G10 และ BUG_MODE=1 ฝัง 3 บั๊กตาม BUGS-SECRET.md · web/lib/answer.ts ทำตาม DESIGN.md หัวข้อ 2.4 ครบ 8 ข้อ (ตัด code fence 1 ชั้น · norm ยอดเงิน · sum_items · conf_pct จาก logprobs ของค่า total ตัวสุดท้าย) · web/tests/*.test.ts ครอบทุกแถวของตารางค่าขอบในโจทย์และ Test Case ขั้นต่ำหัวข้อ 9 แล้ว npm test ผ่านครบเมื่อ BUG_MODE=0
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- /workspace/plans/cwn-b-receiptrush/app/docker-compose.yml (ผลของ B01: โครงโปรเจกต์ Docker Compose · .env.example · Next.js scaffold)
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ web/lib/rules.ts
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
~~~~

#### B05

`{"id": "B05", "depends_on": ["B01"], "difficulty": 2, "timeout": 1200, "account": "yolo"}`

~~~~text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ ReceiptRush (ข้อ 8 · แทร็ก B · ป้ายเครื่อง hw-3b-x8wala · nonce x8waladvy29q · SEED 1507384246) ให้ครบตามเอกสาร /workspace/cwn-b/hw/docs/ (USER-STORIES · REQUIREMENTS · DESIGN · TEST-DATA · BUGS-SECRET) และโจทย์ /workspace/cwn-b/spec/08_receiptrush.md + /workspace/cwn-b/spec/README.md: เว็บ Next.js + PostgreSQL (Outbox + Dispatcher) พอร์ต 3430 โหมดจำลองผ่าน NGINX least_conn + mock-ai-0/1 ที่ตอบแบบ vLLM (OpenAI Chat Completions + logprobs) และชุด AI ที่รันบนเครื่องเช่า 2 GPU: เทรน LoRA ของ Qwen/Qwen3-VL-2B-Instruct แบบ DDP 2 GPU (torchrun) บน CORD-v2 split train 800 ใบ เลือก checkpoint ด้วย validation 100 ใบ ไม่เกิน 60 นาที, Serving vLLM 2 replica พอร์ต 8001/8002 หลัง NGINX :8080 แบบ c1/c2/c3, สคริปต์วัดชุดลับ (Baseline = โมเดลตั้งต้นไม่ใส่ adapter) · loadgen แบบ stream วัด TTFT · failover และ Live Training Dashboard · โค้ดอ้างอิงที่ใช้ต่อยอดได้: /workspace/cwn-b/ref/receipt_desk/app (CORD + LoRA DDP + Next.js ชุดเดียวกัน) · /workspace/cwn-b/ref/sitesafe_web (Outbox + Dispatcher + rules) · /workspace/cwn-b/ref/lab2_vlm · /workspace/cwn-b/ref/lab7_llm_serving_lb · /workspace/cwn-b/ref/lab4_ddp · ห้ามใช้ split test ของ CORD-v2 · ห้ามใส่ค่า API key หรือ token จริงในไฟล์ใด
คุณรับผิดชอบบล็อก B05 (1 ใน 14 บล็อก): mock-ai-0/1 แบบ vLLM (ไม่ stream และ stream + logprobs) และ NGINX โหมดจำลอง
รายละเอียดงาน: upstream mock-ai-0:8001 และ mock-ai-1:8002 · add_header X-Request-Id และ X-Upstream always · access_log ไปที่ /var/log/nginx/nginx_access.log (mount ออกเป็น logs/) · ใช้ Node.js http ไม่ต้องมี dependency · ต้นแบบ /workspace/cwn-b/ref/lab7_llm_serving_lb/fake_llm.py (การ stream) และ /workspace/cwn-b/ref/receipt_desk/app/ai/nginx/nginx.conf
ไฟล์ผลที่ต้องเขียน: /workspace/plans/cwn-b-receiptrush/app/mock-ai/server.js (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/cwn-b-receiptrush/app)
เกณฑ์เสร็จ (ต้องตรวจได้): mock-ai/server.js + mock-ai/Dockerfile ตอบ POST /v1/chat/completions (ไม่ stream และ stream:true แบบ SSE พร้อม usage) และ GET /v1/models ตาม DESIGN.md หัวข้อ 2.2-2.3 และ 4 ส่วนที่ 3 สร้าง items/total จากชื่อไฟล์ใน X-Item-Filename แบบ i<I>_s<S>_t<T> พร้อม logprobs 3 token ตาม DESIGN.md หัวข้อ 4 ส่วนที่ 3 (conf_pct = 90 ทุกรายการ) · รองรับ poison · fail2 (X-Item-Attempt) · MOCK_DELAY_MS · mock ไม่ตรวจ Bearer และ nginx/nginx.conf ตรวจ Authorization: Bearer hw-mock-key (ไม่มีหรือผิด → 401 ไม่ส่งต่อ) ใช้ least_conn + max_fails=1 fail_timeout=30s + proxy_next_upstream error timeout non_idempotent + proxy_buffering off + client_max_body_size 32m + log_format hw ลงท้าย hw-3b-x8wala
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- /workspace/plans/cwn-b-receiptrush/app/docker-compose.yml (ผลของ B01: โครงโปรเจกต์ Docker Compose · .env.example · Next.js scaffold)
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ mock-ai/server.js
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
~~~~

#### B09

`{"id": "B09", "depends_on": ["B01"], "difficulty": 3, "timeout": 1800, "account": "yolo"}`

~~~~text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ ReceiptRush (ข้อ 8 · แทร็ก B · ป้ายเครื่อง hw-3b-x8wala · nonce x8waladvy29q · SEED 1507384246) ให้ครบตามเอกสาร /workspace/cwn-b/hw/docs/ (USER-STORIES · REQUIREMENTS · DESIGN · TEST-DATA · BUGS-SECRET) และโจทย์ /workspace/cwn-b/spec/08_receiptrush.md + /workspace/cwn-b/spec/README.md: เว็บ Next.js + PostgreSQL (Outbox + Dispatcher) พอร์ต 3430 โหมดจำลองผ่าน NGINX least_conn + mock-ai-0/1 ที่ตอบแบบ vLLM (OpenAI Chat Completions + logprobs) และชุด AI ที่รันบนเครื่องเช่า 2 GPU: เทรน LoRA ของ Qwen/Qwen3-VL-2B-Instruct แบบ DDP 2 GPU (torchrun) บน CORD-v2 split train 800 ใบ เลือก checkpoint ด้วย validation 100 ใบ ไม่เกิน 60 นาที, Serving vLLM 2 replica พอร์ต 8001/8002 หลัง NGINX :8080 แบบ c1/c2/c3, สคริปต์วัดชุดลับ (Baseline = โมเดลตั้งต้นไม่ใส่ adapter) · loadgen แบบ stream วัด TTFT · failover และ Live Training Dashboard · โค้ดอ้างอิงที่ใช้ต่อยอดได้: /workspace/cwn-b/ref/receipt_desk/app (CORD + LoRA DDP + Next.js ชุดเดียวกัน) · /workspace/cwn-b/ref/sitesafe_web (Outbox + Dispatcher + rules) · /workspace/cwn-b/ref/lab2_vlm · /workspace/cwn-b/ref/lab7_llm_serving_lb · /workspace/cwn-b/ref/lab4_ddp · ห้ามใช้ split test ของ CORD-v2 · ห้ามใส่ค่า API key หรือ token จริงในไฟล์ใด
คุณรับผิดชอบบล็อก B09 (1 ใน 14 บล็อก): เตรียม CORD-v2 · เทรน LoRA แบบ DDP 2 GPU · วัด validation
รายละเอียดงาน: ค่าเริ่มต้นชั่วคราว: image_size 1024 · LoRA r 16 · lr 2e-4 · epochs 2 (บล็อก B14 จะตั้งค่าเริ่มต้นจริงตามคำตัดสินของ B02) · อ่าน /workspace/cwn-b/spec/08_receiptrush.md หัวข้อ 2-3, 6 · /workspace/cwn-b/spec/README.md หัวข้อ ระยะ M และ รูปแบบของไฟล์ผล · ทุกบรรทัดของ train-log.csv และ val-log.csv มีช่อง tag = hw-3b-x8wala · ไฟล์ผลเขียนลง ~/hw/results/train/ (ตั้งได้ด้วย env RESULTS_DIR) · ข้อควรระวังจาก README: transformers รุ่น 5 ที่มากับ vLLM ต้องใช้ warmup_steps แทน warmup_ratio และห้ามตั้ง HF_HUB_OFFLINE=1 ตอนเทรน · ต้นแบบ /workspace/cwn-b/ref/receipt_desk/app/ai/train/train_lora.py (มี DDP อยู่แล้ว) · /workspace/cwn-b/ref/lab2_vlm/train.py · /workspace/cwn-b/ref/lab4_ddp/train.py
ไฟล์ผลที่ต้องเขียน: /workspace/plans/cwn-b-receiptrush/app/ai/train/train_lora.py (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/cwn-b-receiptrush/app)
เกณฑ์เสร็จ (ต้องตรวจได้): ai/train/prepare_data.py (ดาวน์โหลด naver-clova-ix/cord-v2 ด้วย HF_TOKEN จาก env · ใช้เฉพาะ train 800 + validation 100 · เขียน split.json · DATA-CARD.md · prompt.md) · ai/train/train_lora.py (torchrun --nproc_per_node 2 · seed 1507384246 ทุกไลบรารีและทุก rank · ค่าทุกตัวรับจาก argument · หยุดเองก่อนเกิน TIME_BUDGET_MIN · เขียน train-log.csv · val-log.csv · curves.png · train-config.json (gpus: 2) · model-card.json · adapter/) · ai/train/eval_val.py (val_predictions.jsonl + total_exact_pct ด้วยตัวแปลงเดียวกับ DESIGN.md หัวข้อ 2.4) · รัน --dry-run บน CPU ได้
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- /workspace/plans/cwn-b-receiptrush/app/docker-compose.yml (ผลของ B01: โครงโปรเจกต์ Docker Compose · .env.example · Next.js scaffold)
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ ai/train/train_lora.py
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
~~~~

#### B13

`{"id": "B13", "depends_on": ["B01"], "difficulty": 1, "timeout": 900, "account": "cyolo"}`

~~~~text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ ReceiptRush (ข้อ 8 · แทร็ก B · ป้ายเครื่อง hw-3b-x8wala · nonce x8waladvy29q · SEED 1507384246) ให้ครบตามเอกสาร /workspace/cwn-b/hw/docs/ (USER-STORIES · REQUIREMENTS · DESIGN · TEST-DATA · BUGS-SECRET) และโจทย์ /workspace/cwn-b/spec/08_receiptrush.md + /workspace/cwn-b/spec/README.md: เว็บ Next.js + PostgreSQL (Outbox + Dispatcher) พอร์ต 3430 โหมดจำลองผ่าน NGINX least_conn + mock-ai-0/1 ที่ตอบแบบ vLLM (OpenAI Chat Completions + logprobs) และชุด AI ที่รันบนเครื่องเช่า 2 GPU: เทรน LoRA ของ Qwen/Qwen3-VL-2B-Instruct แบบ DDP 2 GPU (torchrun) บน CORD-v2 split train 800 ใบ เลือก checkpoint ด้วย validation 100 ใบ ไม่เกิน 60 นาที, Serving vLLM 2 replica พอร์ต 8001/8002 หลัง NGINX :8080 แบบ c1/c2/c3, สคริปต์วัดชุดลับ (Baseline = โมเดลตั้งต้นไม่ใส่ adapter) · loadgen แบบ stream วัด TTFT · failover และ Live Training Dashboard · โค้ดอ้างอิงที่ใช้ต่อยอดได้: /workspace/cwn-b/ref/receipt_desk/app (CORD + LoRA DDP + Next.js ชุดเดียวกัน) · /workspace/cwn-b/ref/sitesafe_web (Outbox + Dispatcher + rules) · /workspace/cwn-b/ref/lab2_vlm · /workspace/cwn-b/ref/lab7_llm_serving_lb · /workspace/cwn-b/ref/lab4_ddp · ห้ามใช้ split test ของ CORD-v2 · ห้ามใส่ค่า API key หรือ token จริงในไฟล์ใด
คุณรับผิดชอบบล็อก B13 (1 ใน 14 บล็อก): สคริปต์สร้างภาพทดสอบโหมดจำลองตาม TEST-DATA
รายละเอียดงาน: อ่าน /workspace/cwn-b/hw/docs/TEST-DATA.md · เขียนให้สั้นที่สุดที่ทำงานได้ · สร้าง PNG ด้วย zlib + struct · ไม่แก้ไฟล์อื่น
ไฟล์ผลที่ต้องเขียน: /workspace/plans/cwn-b-receiptrush/app/scripts/make_fixtures.py (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/cwn-b-receiptrush/app)
เกณฑ์เสร็จ (ต้องตรวจได้): scripts/make_fixtures.py สร้างไฟล์ PNG และ JPEG ขนาดเล็กลง fixtures/ ตามชื่อไฟล์ทุกแถวใน TEST-DATA.md (รูปแบบ i<I>_s<S>_t<T> และกรณีพิเศษ poison · fail2 · ไฟล์ไม่ใช่ภาพ · ไฟล์เกิน 5 MB) รันซ้ำได้ และใช้ Python stdlib เท่านั้น
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- /workspace/plans/cwn-b-receiptrush/app/docker-compose.yml (ผลของ B01: โครงโปรเจกต์ Docker Compose · .env.example · Next.js scaffold)
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ scripts/make_fixtures.py
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
~~~~

#### B10

`{"id": "B10", "depends_on": ["B01"], "difficulty": 3, "timeout": 1200, "account": "yolo"}`

~~~~text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ ReceiptRush (ข้อ 8 · แทร็ก B · ป้ายเครื่อง hw-3b-x8wala · nonce x8waladvy29q · SEED 1507384246) ให้ครบตามเอกสาร /workspace/cwn-b/hw/docs/ (USER-STORIES · REQUIREMENTS · DESIGN · TEST-DATA · BUGS-SECRET) และโจทย์ /workspace/cwn-b/spec/08_receiptrush.md + /workspace/cwn-b/spec/README.md: เว็บ Next.js + PostgreSQL (Outbox + Dispatcher) พอร์ต 3430 โหมดจำลองผ่าน NGINX least_conn + mock-ai-0/1 ที่ตอบแบบ vLLM (OpenAI Chat Completions + logprobs) และชุด AI ที่รันบนเครื่องเช่า 2 GPU: เทรน LoRA ของ Qwen/Qwen3-VL-2B-Instruct แบบ DDP 2 GPU (torchrun) บน CORD-v2 split train 800 ใบ เลือก checkpoint ด้วย validation 100 ใบ ไม่เกิน 60 นาที, Serving vLLM 2 replica พอร์ต 8001/8002 หลัง NGINX :8080 แบบ c1/c2/c3, สคริปต์วัดชุดลับ (Baseline = โมเดลตั้งต้นไม่ใส่ adapter) · loadgen แบบ stream วัด TTFT · failover และ Live Training Dashboard · โค้ดอ้างอิงที่ใช้ต่อยอดได้: /workspace/cwn-b/ref/receipt_desk/app (CORD + LoRA DDP + Next.js ชุดเดียวกัน) · /workspace/cwn-b/ref/sitesafe_web (Outbox + Dispatcher + rules) · /workspace/cwn-b/ref/lab2_vlm · /workspace/cwn-b/ref/lab7_llm_serving_lb · /workspace/cwn-b/ref/lab4_ddp · ห้ามใช้ split test ของ CORD-v2 · ห้ามใส่ค่า API key หรือ token จริงในไฟล์ใด
คุณรับผิดชอบบล็อก B10 (1 ใน 14 บล็อก): GPU Serving: vLLM 2 replica + LoRA · NGINX c1/c2/c3 · serve.sh
รายละเอียดงาน: อ่าน DESIGN.md หัวข้อ 2.5-2.6 · /workspace/cwn-b/spec/README.md หัวข้อ ตาราง 2 แทร็ก · การวัด Serving · รูปแบบล็อก NGINX · ขนาดภาพสูงสุดของ vLLM ตั้งได้ด้วย env (B14 ตั้งค่าตามคำตัดสินของ B02) · ต้นแบบ /workspace/cwn-b/ref/lab7_llm_serving_lb/ (cluster.sh · nginx.conf · node.sh) และ /workspace/cwn-b/ref/lab2_vlm/serve.sh
ไฟล์ผลที่ต้องเขียน: /workspace/plans/cwn-b-receiptrush/app/ai/serve/serve.sh (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/cwn-b-receiptrush/app)
เกณฑ์เสร็จ (ต้องตรวจได้): ai/serve/serve.sh รองรับ up <baseline|c1|c2|c3> · stop · status · kill-port 8002 โดยรัน vLLM ของ Qwen/Qwen3-VL-2B-Instruct (CUDA_VISIBLE_DEVICES=0 พอร์ต 8001 · =1 พอร์ต 8002 · --enable-lora ชื่อ receiptrush-vlm · logprobs เปิด · c1 --max-num-seqs 1) และตรวจ nvidia-smi ว่าไม่มี VLLM::EngineCore ค้างก่อนเปิดแบบถัดไป · ai/serve/nginx.conf · nginx_c1.conf · nginx_c2.conf ตาม DESIGN.md หัวข้อ 2.5-2.6 (Bearer จากไฟล์ include ที่ไม่ commit · ล็อกที่ ~/hw/results/serving/ ไฟล์เดียวต่อเนื่อง)
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- /workspace/plans/cwn-b-receiptrush/app/docker-compose.yml (ผลของ B01: โครงโปรเจกต์ Docker Compose · .env.example · Next.js scaffold)
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ ai/serve/serve.sh
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
~~~~

#### B07

`{"id": "B07", "depends_on": ["B03", "B04"], "difficulty": 3, "timeout": 1800, "account": "yolo"}`

~~~~text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ ReceiptRush (ข้อ 8 · แทร็ก B · ป้ายเครื่อง hw-3b-x8wala · nonce x8waladvy29q · SEED 1507384246) ให้ครบตามเอกสาร /workspace/cwn-b/hw/docs/ (USER-STORIES · REQUIREMENTS · DESIGN · TEST-DATA · BUGS-SECRET) และโจทย์ /workspace/cwn-b/spec/08_receiptrush.md + /workspace/cwn-b/spec/README.md: เว็บ Next.js + PostgreSQL (Outbox + Dispatcher) พอร์ต 3430 โหมดจำลองผ่าน NGINX least_conn + mock-ai-0/1 ที่ตอบแบบ vLLM (OpenAI Chat Completions + logprobs) และชุด AI ที่รันบนเครื่องเช่า 2 GPU: เทรน LoRA ของ Qwen/Qwen3-VL-2B-Instruct แบบ DDP 2 GPU (torchrun) บน CORD-v2 split train 800 ใบ เลือก checkpoint ด้วย validation 100 ใบ ไม่เกิน 60 นาที, Serving vLLM 2 replica พอร์ต 8001/8002 หลัง NGINX :8080 แบบ c1/c2/c3, สคริปต์วัดชุดลับ (Baseline = โมเดลตั้งต้นไม่ใส่ adapter) · loadgen แบบ stream วัด TTFT · failover และ Live Training Dashboard · โค้ดอ้างอิงที่ใช้ต่อยอดได้: /workspace/cwn-b/ref/receipt_desk/app (CORD + LoRA DDP + Next.js ชุดเดียวกัน) · /workspace/cwn-b/ref/sitesafe_web (Outbox + Dispatcher + rules) · /workspace/cwn-b/ref/lab2_vlm · /workspace/cwn-b/ref/lab7_llm_serving_lb · /workspace/cwn-b/ref/lab4_ddp · ห้ามใช้ split test ของ CORD-v2 · ห้ามใส่ค่า API key หรือ token จริงในไฟล์ใด
คุณรับผิดชอบบล็อก B07 (1 ใน 14 บล็อก): Next.js API routes: auth · submit · results · override · report · telemetry · test API
รายละเอียดงาน: อ่าน REQUIREMENTS.md (FR และ BR) · DESIGN.md หัวข้อ 3-4 · ใช้ pg advisory lock กัน race ของ G6 · วันที่ตาม Asia/Bangkok · ต้นแบบ /workspace/cwn-b/ref/sitesafe_web/app/api/ และ /workspace/cwn-b/ref/receipt_desk/app/web/app/api/
ไฟล์ผลที่ต้องเขียน: /workspace/plans/cwn-b-receiptrush/app/web/app/api/batches/route.ts (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/cwn-b-receiptrush/app)
เกณฑ์เสร็จ (ต้องตรวจได้): ครบทุก route ตาม DESIGN.md หัวข้อ 3-4: /api/health ตอบ 200 · auth login/logout/me · POST /api/batches (G1-G3 · G2 ตรวจ JPEG/PNG และ ≤ 5,242,880 ไบต์ · G6 HTTP 429 + Retry-After) · results · override (G8) · report + CSV (G9-G11) · telemetry · test API ที่ต้องมี X-Test-Key และเปิดเฉพาะ ENABLE_TEST_API=1 · RBAC ตาม G12 ทุก route
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- /workspace/plans/cwn-b-receiptrush/app/web/db/schema.sql (ผลของ B03: PostgreSQL schema · migration · seed บัญชีทดสอบ)
- /workspace/plans/cwn-b-receiptrush/app/web/lib/rules.ts (ผลของ B04: กติกา R1-R4 · G1-G12 · BUG_MODE · ตัวแปลงคำตอบ + conf จาก logprobs · unit test)
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ web/app/api/batches/route.ts
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
~~~~

#### B06

`{"id": "B06", "depends_on": ["B03", "B04", "B05"], "difficulty": 3, "timeout": 1800, "account": "yolo"}`

~~~~text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ ReceiptRush (ข้อ 8 · แทร็ก B · ป้ายเครื่อง hw-3b-x8wala · nonce x8waladvy29q · SEED 1507384246) ให้ครบตามเอกสาร /workspace/cwn-b/hw/docs/ (USER-STORIES · REQUIREMENTS · DESIGN · TEST-DATA · BUGS-SECRET) และโจทย์ /workspace/cwn-b/spec/08_receiptrush.md + /workspace/cwn-b/spec/README.md: เว็บ Next.js + PostgreSQL (Outbox + Dispatcher) พอร์ต 3430 โหมดจำลองผ่าน NGINX least_conn + mock-ai-0/1 ที่ตอบแบบ vLLM (OpenAI Chat Completions + logprobs) และชุด AI ที่รันบนเครื่องเช่า 2 GPU: เทรน LoRA ของ Qwen/Qwen3-VL-2B-Instruct แบบ DDP 2 GPU (torchrun) บน CORD-v2 split train 800 ใบ เลือก checkpoint ด้วย validation 100 ใบ ไม่เกิน 60 นาที, Serving vLLM 2 replica พอร์ต 8001/8002 หลัง NGINX :8080 แบบ c1/c2/c3, สคริปต์วัดชุดลับ (Baseline = โมเดลตั้งต้นไม่ใส่ adapter) · loadgen แบบ stream วัด TTFT · failover และ Live Training Dashboard · โค้ดอ้างอิงที่ใช้ต่อยอดได้: /workspace/cwn-b/ref/receipt_desk/app (CORD + LoRA DDP + Next.js ชุดเดียวกัน) · /workspace/cwn-b/ref/sitesafe_web (Outbox + Dispatcher + rules) · /workspace/cwn-b/ref/lab2_vlm · /workspace/cwn-b/ref/lab7_llm_serving_lb · /workspace/cwn-b/ref/lab4_ddp · ห้ามใช้ split test ของ CORD-v2 · ห้ามใส่ค่า API key หรือ token จริงในไฟล์ใด
คุณรับผิดชอบบล็อก B06 (1 ใน 14 บล็อก): Outbox Dispatcher: G4 4:1 · G5 ลองซ้ำ 3 ครั้ง · upstream_stats
รายละเอียดงาน: อ่าน DESIGN.md หัวข้อ 1.3, 1.4, 2, 3 และ REQUIREMENTS.md G3-G6 · รันเป็น loop ใน process ของ web (ไม่เพิ่ม service) หยุด/เริ่มได้ผ่าน system_state.dispatcher_paused · X-Upstream อาจมีหลายที่อยู่คั่นด้วยจุลภาค ให้บันทึกตามที่ได้รับ · AI_MODE=gpu ส่งไปที่ AI_BASE_URL (NGINX :8080 ของเครื่องเช่า) พร้อม Bearer จาก env · system prompt อ่านจาก PROMPT_FILE (ชุดเดียวกับ results/train/prompt.md) · ต้นแบบ /workspace/cwn-b/ref/sitesafe_web/dispatcher/index.ts
ไฟล์ผลที่ต้องเขียน: /workspace/plans/cwn-b-receiptrush/app/web/dispatcher/index.ts (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/cwn-b-receiptrush/app)
เกณฑ์เสร็จ (ต้องตรวจได้): web/dispatcher/index.ts หยิบงานด้วย FOR UPDATE SKIP LOCKED ตาม G4 (ด่วน 4 : ปกติ 1) กำหนด seq ครั้งแรกเท่านั้น ส่งคำขอตาม DESIGN.md หัวข้อ 2.2 (ภาพย่อด้านยาวเป็น IMAGE_SIZE · header X-Item-Id/X-Item-Filename/X-Item-Attempt) ลองซ้ำตาม G5 ไม่เกิน 3 ครั้ง แปลงคำตอบด้วย lib/answer.ts ตัดสินด้วย lib/rules.ts บันทึก X-Request-Id/X-Upstream ตามที่ NGINX ส่ง และอัปเดต upstream_stats ให้ /telemetry
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- /workspace/plans/cwn-b-receiptrush/app/web/db/schema.sql (ผลของ B03: PostgreSQL schema · migration · seed บัญชีทดสอบ)
- /workspace/plans/cwn-b-receiptrush/app/web/lib/rules.ts (ผลของ B04: กติกา R1-R4 · G1-G12 · BUG_MODE · ตัวแปลงคำตอบ + conf จาก logprobs · unit test)
- /workspace/plans/cwn-b-receiptrush/app/mock-ai/server.js (ผลของ B05: mock-ai-0/1 แบบ vLLM (ไม่ stream และ stream + logprobs) และ NGINX โหมดจำลอง)
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ web/dispatcher/index.ts
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
~~~~

#### B11

`{"id": "B11", "depends_on": ["B10"], "difficulty": 3, "timeout": 1200, "account": "yolo"}`

~~~~text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ ReceiptRush (ข้อ 8 · แทร็ก B · ป้ายเครื่อง hw-3b-x8wala · nonce x8waladvy29q · SEED 1507384246) ให้ครบตามเอกสาร /workspace/cwn-b/hw/docs/ (USER-STORIES · REQUIREMENTS · DESIGN · TEST-DATA · BUGS-SECRET) และโจทย์ /workspace/cwn-b/spec/08_receiptrush.md + /workspace/cwn-b/spec/README.md: เว็บ Next.js + PostgreSQL (Outbox + Dispatcher) พอร์ต 3430 โหมดจำลองผ่าน NGINX least_conn + mock-ai-0/1 ที่ตอบแบบ vLLM (OpenAI Chat Completions + logprobs) และชุด AI ที่รันบนเครื่องเช่า 2 GPU: เทรน LoRA ของ Qwen/Qwen3-VL-2B-Instruct แบบ DDP 2 GPU (torchrun) บน CORD-v2 split train 800 ใบ เลือก checkpoint ด้วย validation 100 ใบ ไม่เกิน 60 นาที, Serving vLLM 2 replica พอร์ต 8001/8002 หลัง NGINX :8080 แบบ c1/c2/c3, สคริปต์วัดชุดลับ (Baseline = โมเดลตั้งต้นไม่ใส่ adapter) · loadgen แบบ stream วัด TTFT · failover และ Live Training Dashboard · โค้ดอ้างอิงที่ใช้ต่อยอดได้: /workspace/cwn-b/ref/receipt_desk/app (CORD + LoRA DDP + Next.js ชุดเดียวกัน) · /workspace/cwn-b/ref/sitesafe_web (Outbox + Dispatcher + rules) · /workspace/cwn-b/ref/lab2_vlm · /workspace/cwn-b/ref/lab7_llm_serving_lb · /workspace/cwn-b/ref/lab4_ddp · ห้ามใช้ split test ของ CORD-v2 · ห้ามใส่ค่า API key หรือ token จริงในไฟล์ใด
คุณรับผิดชอบบล็อก B11 (1 ใน 14 บล็อก): สคริปต์วัดชุดลับ · loadgen stream วัด TTFT · failover · สรุปผล
รายละเอียดงาน: อ่าน /workspace/cwn-b/spec/README.md หัวข้อ ค่าที่ได้จาก nonce · การวัดคุณภาพบนชุดวัดผลลับ · การวัด Serving · รูปแบบของไฟล์ผล · Failover (คำขอที่ค้างตอนหยุด upstream นับเป็นช่วง [30, 40)) · ตัวแปลงคำตอบภาษา Python ต้องให้ผลเหมือน DESIGN.md หัวข้อ 2.4 ทุกข้อ · ห้ามส่งภาพชุดลับไปที่อื่นนอกจาก NGINX บนเครื่องเช่า · ไฟล์ผลเขียนลง ~/hw/results/quality/ และ ~/hw/results/serving/ · ต้นแบบ /workspace/cwn-b/ref/lab7_llm_serving_lb/loadgen.py และ /workspace/cwn-b/ref/receipt_desk/app/ai/train/evaluate.py
ไฟล์ผลที่ต้องเขียน: /workspace/plans/cwn-b-receiptrush/app/ai/loadgen/loadgen.py (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/cwn-b-receiptrush/app)
เกณฑ์เสร็จ (ต้องตรวจได้): ai/eval/eval_hidden.py (อ่าน manifest.csv · เรียงตาม ORDER จาก nonce x8waladvy29q · ยิงผ่าน NGINX :8080 พร้อมกัน 4 คำขอ ทั้ง Baseline และ receiptrush-vlm · เขียน baseline_predictions.jsonl และ predictions.jsonl ตาม schema · บันทึก X-Request-Id/X-Upstream จาก header จริง) · ai/loadgen/loadgen.py (stream:true + include_usage · t_first = chunk แรกที่มีข้อความคำตอบ · ไล่ N = 1..512 · ผู้ใช้ u ครั้งที่ j ใช้ ORDER[(u+j) % len] · loadgen_raw.jsonl + summary.json · percentile แบบ nearest-rank) · ai/loadgen/failover.py (failover_timeline.json · นับ stream_broken) · ทั้งหมดรันกับ mock-ai ได้โดยไม่ต้องมี GPU
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- /workspace/plans/cwn-b-receiptrush/app/ai/serve/serve.sh (ผลของ B10: GPU Serving: vLLM 2 replica + LoRA · NGINX c1/c2/c3 · serve.sh)
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ ai/loadgen/loadgen.py
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
~~~~

#### B12

`{"id": "B12", "depends_on": ["B09"], "difficulty": 2, "timeout": 1200, "account": "yolo"}`

~~~~text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ ReceiptRush (ข้อ 8 · แทร็ก B · ป้ายเครื่อง hw-3b-x8wala · nonce x8waladvy29q · SEED 1507384246) ให้ครบตามเอกสาร /workspace/cwn-b/hw/docs/ (USER-STORIES · REQUIREMENTS · DESIGN · TEST-DATA · BUGS-SECRET) และโจทย์ /workspace/cwn-b/spec/08_receiptrush.md + /workspace/cwn-b/spec/README.md: เว็บ Next.js + PostgreSQL (Outbox + Dispatcher) พอร์ต 3430 โหมดจำลองผ่าน NGINX least_conn + mock-ai-0/1 ที่ตอบแบบ vLLM (OpenAI Chat Completions + logprobs) และชุด AI ที่รันบนเครื่องเช่า 2 GPU: เทรน LoRA ของ Qwen/Qwen3-VL-2B-Instruct แบบ DDP 2 GPU (torchrun) บน CORD-v2 split train 800 ใบ เลือก checkpoint ด้วย validation 100 ใบ ไม่เกิน 60 นาที, Serving vLLM 2 replica พอร์ต 8001/8002 หลัง NGINX :8080 แบบ c1/c2/c3, สคริปต์วัดชุดลับ (Baseline = โมเดลตั้งต้นไม่ใส่ adapter) · loadgen แบบ stream วัด TTFT · failover และ Live Training Dashboard · โค้ดอ้างอิงที่ใช้ต่อยอดได้: /workspace/cwn-b/ref/receipt_desk/app (CORD + LoRA DDP + Next.js ชุดเดียวกัน) · /workspace/cwn-b/ref/sitesafe_web (Outbox + Dispatcher + rules) · /workspace/cwn-b/ref/lab2_vlm · /workspace/cwn-b/ref/lab7_llm_serving_lb · /workspace/cwn-b/ref/lab4_ddp · ห้ามใช้ split test ของ CORD-v2 · ห้ามใส่ค่า API key หรือ token จริงในไฟล์ใด
คุณรับผิดชอบบล็อก B12 (1 ใน 14 บล็อก): Live Training Dashboard 1280x720 และสคริปต์จับภาพทุก 20 วินาที
รายละเอียดงาน: อ่าน /workspace/cwn-b/spec/README.md หัวข้อ ระบบหลักฐาน (timelapse · ขนาดไฟล์สูงสุด) · ใช้ Python stdlib หรือ FastAPI ที่ติดตั้งอยู่แล้ว · จับภาพด้วย Playwright headless หรือ chromium --screenshot · ทำงานได้เมื่อไม่มี GPU (แสดงว่าไม่พบ GPU)
ไฟล์ผลที่ต้องเขียน: /workspace/plans/cwn-b-receiptrush/app/dashboard/server.py (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/cwn-b-receiptrush/app)
เกณฑ์เสร็จ (ต้องตรวจได้): dashboard/server.py เสิร์ฟหน้า 1280x720 ที่อ่าน train-log.csv · val-log.csv · nvidia-smi สดของ GPU ทั้ง 2 ใบและแสดงตามที่ README หัวข้อ timelapse กำหนด (มุมจอมีนาฬิกา UTC วินาที · nonce · sha สั้นของ commit ล่าสุดใน ~/evidence · phase ปัจจุบันจาก ~/hw/PHASE) และ dashboard/capture.sh จับภาพทุก 20 วินาทีเป็น JPEG ≤ 150 KB แล้วรวมเป็นวิดีโอด้วย ffmpeg
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- /workspace/plans/cwn-b-receiptrush/app/ai/train/train_lora.py (ผลของ B09: เตรียม CORD-v2 · เทรน LoRA แบบ DDP 2 GPU · วัด validation)
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ dashboard/server.py
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
~~~~

#### B08

`{"id": "B08", "depends_on": ["B07"], "difficulty": 3, "timeout": 1800, "account": "yolo"}`

~~~~text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ ReceiptRush (ข้อ 8 · แทร็ก B · ป้ายเครื่อง hw-3b-x8wala · nonce x8waladvy29q · SEED 1507384246) ให้ครบตามเอกสาร /workspace/cwn-b/hw/docs/ (USER-STORIES · REQUIREMENTS · DESIGN · TEST-DATA · BUGS-SECRET) และโจทย์ /workspace/cwn-b/spec/08_receiptrush.md + /workspace/cwn-b/spec/README.md: เว็บ Next.js + PostgreSQL (Outbox + Dispatcher) พอร์ต 3430 โหมดจำลองผ่าน NGINX least_conn + mock-ai-0/1 ที่ตอบแบบ vLLM (OpenAI Chat Completions + logprobs) และชุด AI ที่รันบนเครื่องเช่า 2 GPU: เทรน LoRA ของ Qwen/Qwen3-VL-2B-Instruct แบบ DDP 2 GPU (torchrun) บน CORD-v2 split train 800 ใบ เลือก checkpoint ด้วย validation 100 ใบ ไม่เกิน 60 นาที, Serving vLLM 2 replica พอร์ต 8001/8002 หลัง NGINX :8080 แบบ c1/c2/c3, สคริปต์วัดชุดลับ (Baseline = โมเดลตั้งต้นไม่ใส่ adapter) · loadgen แบบ stream วัด TTFT · failover และ Live Training Dashboard · โค้ดอ้างอิงที่ใช้ต่อยอดได้: /workspace/cwn-b/ref/receipt_desk/app (CORD + LoRA DDP + Next.js ชุดเดียวกัน) · /workspace/cwn-b/ref/sitesafe_web (Outbox + Dispatcher + rules) · /workspace/cwn-b/ref/lab2_vlm · /workspace/cwn-b/ref/lab7_llm_serving_lb · /workspace/cwn-b/ref/lab4_ddp · ห้ามใช้ split test ของ CORD-v2 · ห้ามใส่ค่า API key หรือ token จริงในไฟล์ใด
คุณรับผิดชอบบล็อก B08 (1 ใน 14 บล็อก): หน้าเว็บทุกหน้า พร้อม data-testid และ build-stamp
รายละเอียดงาน: data-testid เป็นสัญญากับชุดทดสอบของผู้สอน (หมวด V · K14) ต้องตรงตัวอักษรทุกตัว · RBAC redirect/403 ตาม G12 · หน้า results แสดงได้ ≥ 300 แถวในหน้าเดียว · ต้นแบบ /workspace/cwn-b/ref/sitesafe_web/app/ และ components/
ไฟล์ผลที่ต้องเขียน: /workspace/plans/cwn-b-receiptrush/app/web/app/results/page.tsx (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/cwn-b-receiptrush/app)
เกณฑ์เสร็จ (ต้องตรวจได้): ครบทุกหน้าใน DESIGN.md หัวข้อ 4 ส่วนที่ 4 มี data-testid และ data-* ตรงตามตารางทุกตัว และทุกหน้ามี build-stamp แสดง STUDENT_TAG · AI_MODE · commit แบบสั้น · เวลา UTC ของเซิร์ฟเวอร์ (โหมด gpu แสดง instance id ของ Vast.ai)
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- /workspace/plans/cwn-b-receiptrush/app/web/app/api/batches/route.ts (ผลของ B07: Next.js API routes: auth · submit · results · override · report · telemetry · test API)
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ web/app/results/page.tsx
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
~~~~

#### B14

`{"id": "B14", "depends_on": ["B02", "B06", "B08", "B11", "B12"], "difficulty": 3, "timeout": 2400, "account": "yolo"}`

~~~~text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ ReceiptRush (ข้อ 8 · แทร็ก B · ป้ายเครื่อง hw-3b-x8wala · nonce x8waladvy29q · SEED 1507384246) ให้ครบตามเอกสาร /workspace/cwn-b/hw/docs/ (USER-STORIES · REQUIREMENTS · DESIGN · TEST-DATA · BUGS-SECRET) และโจทย์ /workspace/cwn-b/spec/08_receiptrush.md + /workspace/cwn-b/spec/README.md: เว็บ Next.js + PostgreSQL (Outbox + Dispatcher) พอร์ต 3430 โหมดจำลองผ่าน NGINX least_conn + mock-ai-0/1 ที่ตอบแบบ vLLM (OpenAI Chat Completions + logprobs) และชุด AI ที่รันบนเครื่องเช่า 2 GPU: เทรน LoRA ของ Qwen/Qwen3-VL-2B-Instruct แบบ DDP 2 GPU (torchrun) บน CORD-v2 split train 800 ใบ เลือก checkpoint ด้วย validation 100 ใบ ไม่เกิน 60 นาที, Serving vLLM 2 replica พอร์ต 8001/8002 หลัง NGINX :8080 แบบ c1/c2/c3, สคริปต์วัดชุดลับ (Baseline = โมเดลตั้งต้นไม่ใส่ adapter) · loadgen แบบ stream วัด TTFT · failover และ Live Training Dashboard · โค้ดอ้างอิงที่ใช้ต่อยอดได้: /workspace/cwn-b/ref/receipt_desk/app (CORD + LoRA DDP + Next.js ชุดเดียวกัน) · /workspace/cwn-b/ref/sitesafe_web (Outbox + Dispatcher + rules) · /workspace/cwn-b/ref/lab2_vlm · /workspace/cwn-b/ref/lab7_llm_serving_lb · /workspace/cwn-b/ref/lab4_ddp · ห้ามใช้ split test ของ CORD-v2 · ห้ามใส่ค่า API key หรือ token จริงในไฟล์ใด
คุณรับผิดชอบบล็อก B14 (1 ใน 14 บล็อก): รวมระบบ · รันโหมดจำลองด้วย docker compose · smoke test
รายละเอียดงาน: อ่าน {{file:B02}} แล้วตั้งค่าเริ่มต้นของ image_size · max_pixels · LoRA · lr · epochs · batch ใน ai/train/train_lora.py · ai/serve/ · web (IMAGE_SIZE) ให้ตรงคำตัดสิน · แก้ไฟล์ของบล็อกอื่นได้เพื่อให้ระบบรวมกันทำงาน · ใช้ scripts/make_fixtures.py ถ้ามี ถ้าไม่มีให้สร้างภาพทดสอบเอง · ไล่ตรวจตาม DESIGN.md หัวข้อ 4 ส่วนที่ 5 (V1-V17) ข้อที่ตรวจได้ด้วย curl หรือสคริปต์ · ห้าม commit .env · ปิด container ด้วย docker compose down -v เมื่อจบ
ไฟล์ผลที่ต้องเขียน: /workspace/plans/cwn-b-receiptrush/app/TEST.md (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/cwn-b-receiptrush/app)
เกณฑ์เสร็จ (ต้องตรวจได้): cp .env.example .env && docker compose up -d --build ผ่านจริง · GET http://127.0.0.1:3430/api/health ตอบ 200 · npm test ผ่าน · smoke test ส่งชุดไฟล์จำลองครอบ R1-R4/G7 และ urgent/G4 · หยุด mock-ai-1 แล้วงานยังไม่เป็น ERROR · logs/nginx_access.log มีทั้ง 2 upstream ในรูปแบบ log_format hw · loadgen รันกับ mock ผ่าน NGINX ได้ · บันทึกคำสั่งและผลจริงลง TEST.md
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- {{file:B02}} (ผลของ B02: ตัดสินค่าเทรน LoRA แบบ DDP และขนาดภาพให้ทัน 60 นาทีและ TTFT p95 ≤ 2000 ms)
- /workspace/plans/cwn-b-receiptrush/app/web/dispatcher/index.ts (ผลของ B06: Outbox Dispatcher: G4 4:1 · G5 ลองซ้ำ 3 ครั้ง · upstream_stats)
- /workspace/plans/cwn-b-receiptrush/app/web/app/results/page.tsx (ผลของ B08: หน้าเว็บทุกหน้า พร้อม data-testid และ build-stamp)
- /workspace/plans/cwn-b-receiptrush/app/ai/loadgen/loadgen.py (ผลของ B11: สคริปต์วัดชุดลับ · loadgen stream วัด TTFT · failover · สรุปผล)
- /workspace/plans/cwn-b-receiptrush/app/dashboard/server.py (ผลของ B12: Live Training Dashboard 1280x720 และสคริปต์จับภาพทุก 20 วินาที)
บล็อกนี้เป็นบล็อกรวมระบบ/ทดสอบสุดท้าย (รันคนเดียว) แก้ไฟล์ของบล็อกอื่นได้เท่าที่จำเป็นเพื่อรวมและทดสอบ
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
~~~~
