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

## ระยะ D

### D1 · Test Charter และสำรวจเว็บ (`test/CHARTERS.md` · `test/EXPLORATION.md`)

ผู้ใช้สั่ง `/show-me-your-work ทำไปเรื่อยๆจนถึง step ที่ต้องเช่า gpu เลย แล้วลอง spawn agent ใหม่มาตรวจแล้วให้คะแนนทีละขั้นด้วย เดี๋ยวผมมาดูผลตอนเย็น` · Claude Code (Claude Opus 5.5) ทำ D1 เองในเซสชันหลัก ไม่ได้ส่งพรอมต์แยกให้ agent อื่น · ลำดับงาน: เขียนผลที่คาดของทุก charter จาก `docs/` ก่อนเปิดเว็บ → เปิดเว็บโหมดจำลอง → สำรวจด้วย `playwright-cli` → บันทึกผลที่พบเทียบผลที่คาดใน `EXPLORATION.md`

### D2 · D3 · Test Plan และตรวจไขว้โดย CLI อีกค่าย (agent-team)

งาน `review`: ผู้เขียน `yolo` (Claude) · ผู้ตรวจ `cyolo` (Codex) · พรอมต์และเกณฑ์ด้านล่างคัดจาก `graph.json` ของแต่ละรัน

#### D2 · รัน `cwn-b-d23-20261215-143422`

`{"id": "D2", "depends_on": [], "difficulty": 3, "timeout": 2400, "type": "review", "worker": "yolo", "reviewer": "cyolo", "max_rounds": 2, "review_difficulty": 2}`

เกณฑ์ของผู้ตรวจ (`criteria`):

~~~~text
ผู้ตรวจไขว้ Test Plan (D3) · เปิดไฟล์ /workspace/cwn-b-d/test/TEST-PLAN.md เองแล้วเทียบกับ /workspace/cwn-b-d/docs/REQUIREMENTS.md · /workspace/cwn-b-d/spec/08_receiptrush.md หัวข้อ 5 และ 9 · /workspace/cwn-b-d/spec/README.md หัวข้อ กติกากลาง และเกณฑ์ D2a–D2d
ตรวจ: (1) แถว `| TC-` ≥ 30 · (2) Test Case ขั้นต่ำหัวข้อ 9 ครบทุกรหัสและผลที่คาดตรงโจทย์ · (3) ค่าขอบและผลที่คาดของ R1–R4 และ G1–G12 ตรงเอกสาร · (4) ทุก FR และ BR มี Test Case ใน Traceability · (5) Exit Criteria เป็นตัวเลข ≥ 2 ข้อ · (6) ทุก Test Case ทำได้จริงในโหมดจำลองและผลที่คาดตรวจได้
รายงานทุกข้อที่พบเป็นรายการ: ระดับ (สูง/กลาง/ต่ำ) · ตำแหน่ง (รหัส TC หรือหัวข้อ) · ปัญหา · วิธีแก้ที่เสนอ · ข้อที่ทำให้เสียคะแนน D2 หรือผลที่คาดผิดจากโจทย์ให้เป็นระดับสูง · อนุมัติเมื่อไม่เหลือข้อระดับสูง
~~~~

~~~~text
เป้าหมาย: เขียน Test Plan ระยะ D2 ของระบบ ReceiptRush (ข้อ 8 · แทร็ก B) ให้ผ่านเกณฑ์ D2a–D2d ของ /workspace/cwn-b-d/spec/README.md แล้วให้ CLI อีกค่ายตรวจไขว้ (D3) · ห้ามเปิดหรือค้นหาไฟล์ BUGS-SECRET.md (ไม่มีใน workspace นี้และห้ามหาจากที่อื่น) · ห้ามใส่ key หรือ token จริง
คุณเป็นผู้เขียน Test Plan · workspace = /workspace/cwn-b-d (อ่านได้ทุกไฟล์ในนี้ เขียนได้เฉพาะ /workspace/cwn-b-d/test/TEST-PLAN.md)
อ่านก่อนเขียน:
- /workspace/cwn-b-d/docs/USER-STORIES.md · REQUIREMENTS.md (FR และ BR G1–G12 · R1–R4 พร้อมค่าขอบ) · DESIGN.md (หัวข้อ ข้อกำหนดของเว็บเพื่อการตรวจ: บัญชี · API ทดสอบ · data-testid · data-* · V1–V17) · TEST-DATA.md
- /workspace/cwn-b-d/spec/08_receiptrush.md หัวข้อ 5 (กติกาและตารางค่าขอบ) และหัวข้อ 9 (Test Case ขั้นต่ำ)
- /workspace/cwn-b-d/spec/README.md หัวข้อ กติกากลาง · ระยะ D · เกณฑ์คะแนน D2a–D2d และ D4a (GIF ≤ 20 วินาทีต่อ Test Case)
- /workspace/cwn-b-d/test/CHARTERS.md และ /workspace/cwn-b-d/test/EXPLORATION.md (ผลสำรวจเว็บจริง · หัวข้อ สิ่งที่ส่งต่อให้ Test Plan)
เขียน /workspace/cwn-b-d/test/TEST-PLAN.md (ภาษาไทย) ให้มี:
1. ขอบเขต · สภาพแวดล้อม (โหมดจำลอง http://127.0.0.1:3430 · AI_MODE=mock · BUG_MODE=0 · reset ด้วย POST /api/test/reset ก่อนทุก Test Case · บัญชีทดสอบ) · ข้อมูลทดสอบ (ชื่อไฟล์จำลองตาม TEST-DATA.md)
2. ตาราง Test Case อย่างน้อย 40 ข้อ (ขั้นต่ำของเกณฑ์คือ 30) แต่ละแถวขึ้นต้น `| TC-` คอลัมน์: รหัส · ชื่อ · อ้างอิง (FR/BR/US) · ระดับ (Must/Should) · ขั้นตอน (ทำผ่านหน้าเว็บด้วย data-testid · ใช้ API ทดสอบได้เฉพาะการเตรียมข้อมูล) · ข้อมูล · ผลที่คาด (ตรวจได้ด้วย data-testid หรือ data-* หรือ HTTP status)
   - ต้องมี Test Case ขั้นต่ำของหัวข้อ 9 ในไฟล์โจทย์ **ครบทุกข้อ ใช้รหัสเดิมตรงตัว** และผลที่คาดตรงตารางในโจทย์
   - Test Case ของกติกากลาง G1–G12 ทุกข้อที่มีค่าขอบให้ครบ 3 จุด (เช่น G1 0/30/31 · G2 5,242,880/5,242,881/ไม่ใช่ภาพ · G3 5/6 · G6 200/201 + Retry-After · G8 9/10/11 ตัวอักษรใช้ข้อความภาษาอังกฤษ · G10 ต่ำกว่า/เท่ากับ/สูงกว่าเกณฑ์ 0.1)
   - ทุก Test Case ทำซ้ำได้และให้ผลแน่นอนในโหมดจำลอง และส่วนที่ทำผ่านเบราว์เซอร์ใช้เวลาไม่เกิน 15 วินาที (เพื่อให้ GIF ≤ 20 วินาที) · งานเตรียมข้อมูลที่ยาว (เช่นคิว 200 รายการของ G6) ทำผ่าน API ก่อนเริ่มบันทึก
3. ตาราง Traceability: ทุก FR ใน REQUIREMENTS.md และทุก BR (G1–G12 · R1–R4) → รหัส Test Case อย่างน้อย 1 ข้อ · และ User Story ที่เป็น Must → Test Case
4. Exit Criteria เป็นเงื่อนไขตัวเลขอย่างน้อย 2 ข้อ (เช่น ร้อยละของ Test Case ระดับ Must ที่ผ่าน · จำนวนข้อบกพร่องรุนแรงสูงที่ยังเปิด · เวลาประมวลผลชุด 30 รายการ)
5. ตารางนับ: จำนวน Test Case ทั้งหมด · ระดับ Must · Should (นับจากแถว `| TC-` จริง)
เมื่อแก้ตามผลตรวจ ให้แก้ในไฟล์เดิมและเพิ่มหัวข้อ "ประวัติการแก้" ท้ายไฟล์: รอบ · ข้อที่ผู้ตรวจแจ้ง · ระดับ · แก้อย่างไร
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัด: path ที่เขียน · จำนวน Test Case

ข้อที่ผู้ตรวจไขว้มักจับได้ (แก้ไว้ก่อนส่ง):
- ค่าขอบทุกจุดในหัวข้อ 3 ของ TEST-DATA.md ต้องมี Test Case ใช้ค่าตรงตัว ไม่ปัดหรือประมาณ: G5 คำตอบจบที่ 59 · 60 · 61 วินาทีพอดี (ตั้ง MOCK_DELAY_MS ใน .env แล้วสร้าง mock-ai ใหม่ หรืออ้าง unit test ของ Dispatcher ตาม TEST-DATA) · G6 ที่ P = 200 ชุดปกติ 7 · 8 · 9 ใบ และ P + n = 200 / 201
- Test Case ที่ใช้ไฟล์ผลจากระยะ M (เช่น train-config.json · model-card.json) ต้องทำซ้ำได้จากไฟล์ที่ commit แล้ว และระบุว่ารันหลังระยะ M
- Traceability ต้องครบทุก FR-xx ใน REQUIREMENTS.md และทุก User Story ระดับ Must ใน USER-STORIES.md (ตรวจด้วยการนับ ไม่ใช่กะประมาณ)
- ใช้สิ่งที่ส่งต่อจาก EXPLORATION.md: data-upstream อาจเป็นรายการ 2 ค่าเมื่อ failover · ไม่มีไฟล์ _good (ใช้ i2_s21000_t21000_01.jpg) · ผู้ไม่มีสิทธิ์ถูกพากลับ /login · เตรียมข้อมูลผ่าน API ให้ส่วนเบราว์เซอร์ ≤ 15 วินาที
~~~~

### D4 · D5 · Playwright ทุก Test Case และล่าบั๊กแบบไม่เปิด `BUGS-SECRET.md` (sub-agent)

Claude Code (Claude Opus 5.5) ส่งงานให้ sub-agent 1 ตัว (`general-purpose`) · พรอมต์ที่ส่ง:

~~~~text
Read your full instructions from this file and follow them exactly: <scratchpad>/brief_d45_b.md

Two more rules on top of that file:
- Never print or copy the values of keys or tokens from .env (TEST_KEY is given in the brief as `hw-test-key`; use that). Delete .env when you shut the stack down.
- Do not stop or touch any Docker container whose name does not start with `cwn-b-e2e` (other projects run on this machine).
~~~~

ไฟล์คำสั่งที่พรอมต์อ้างถึง:

~~~~markdown
You are doing phases D4 and D5 of a graded homework for ONE web system, on this Windows machine (Git Bash + PowerShell, Docker Desktop, Node, Python, ffmpeg and `playwright-cli` installed; Playwright browsers in %LOCALAPPDATA%\ms-playwright). Work directly; do not spawn agents.

## System under test
- Repo: C:/src/cwn-track-b · web system in C:/src/cwn-track-b/hw/app (Next.js + PostgreSQL + NGINX + 2 mock AI services, docker compose).
- Start: `cd C:/src/cwn-track-b/hw/app && cp .env.example .env && docker compose -p cwn-b-e2e up -d --build` then wait for `GET http://127.0.0.1:3430/api/health` = 200. Stop at the end: `docker compose -p cwn-b-e2e down -v` and delete `.env` and `logs/*.log`.
- Test API (header `X-Test-Key: hw-test-key`): `POST /api/test/reset` (clears data, keeps users), `POST /api/test/dispatcher {"paused":true|false}`. Accounts: staff1 · staff2 · reviewer1 · admin1, password `Hw-test-pass`.
- `docker compose -p cwn-b-e2e stop mock-ai-1` is allowed when a Test Case needs it (start it again after).

## Black-box rule (graded: the bug hunt must be honest)
You may read ONLY: C:/src/cwn-track-b/hw/test/** · C:/src/cwn-track-b/hw/docs/USER-STORIES.md · REQUIREMENTS.md · DESIGN.md · TEST-DATA.md · C:/src/cwn-track-b/hw/app/docker-compose.yml · C:/src/cwn-track-b/hw/app/.env.example · the README at C:/src/Teaching_CWN2026/05_Final_Homework/README.md (sections: ระยะ D, เกณฑ์คะแนน D, เพดานขนาดไฟล์).
Do NOT open or grep anything else: in particular never read hw/docs/BUGS-SECRET.md, hw/app/web/** source, hw/app/TEST.md, hw/app/scripts/**, hw/results/**, hw/agent-team/**, hw/plan/**, hw/PROMPTS.md, C:/src/cwn-rehearsal/**, C:/src/cwn-t0/**. If you are unsure whether a file is allowed, it is not.
Upload files already exist (133 files); only if that folder is missing run `python scripts/make_fixtures.py` inside C:/src/cwn-track-b/hw/app (do not open the script). Use the files in C:/src/cwn-track-b/hw/app/fixtures/ (names follow TEST-DATA.md; there is no `_good` file, use `i2_s21000_t21000_01.jpg` as the control, see EXPLORATION.md). You may list that folder and read file sizes; you may also create extra files the plan needs inside hw/test/e2e/.

## D4 · Playwright for every Test Case
Plan-specific notes (read before writing specs):
- Unit-level Test Cases (the plan says `npm test -- -t <TC id>`: TC-G5-3..6, TC-G9-4, TC-AMT-1, TC-PARSE-4, TC-CONF-1): unit tests with those ids already exist in hw/app/web. You may RUN `npm test -- -t <TC id>` in C:/src/cwn-track-b/hw/app/web (node_modules installed) but not open files there. Wrap each in a Playwright `test()` that runs it with child_process, asserts exit code 0 and exactly 1 passed test, then shows the command and its output in the page (`page.setContent('<pre>…</pre>')`) so the video/GIF records the evidence.
- TC-M-1 and TC-M-2 run after phase M (GPU training, not done yet): write them, then `test.skip` with reason `รอระยะ M`; they count as ยังไม่รัน, no GIF.
- TC-G5-7/8 need `MOCK_DELAY_MS` changed and the mocks recreated: run them in a separate pass as the plan says, then put `MOCK_DELAY_MS=200` back and recreate again. If AI calls fail right after recreating the mocks, restart NGINX (`docker compose -p cwn-b-e2e restart nginx`; container IPs can change) and record that the plan's step misses it.
- A test whose browser part is longer than 20 s (TC-G5-8 is about 3 minutes): speed the GIF up with ffmpeg `setpts` rather than cutting it, and print the speed factor in TEST-REPORT.md.
1. Read C:/src/cwn-track-b/hw/test/TEST-PLAN.md. Every row starting `| TC-` is one Test Case.
2. Create C:/src/cwn-track-b/hw/test/e2e/ : package.json (@playwright/test, pin a version whose chromium matches the installed browsers or run `npx playwright install chromium`), playwright.config.ts (baseURL http://127.0.0.1:3430 · workers 1 · retries 0 · video 'on' · viewport 1280x800 as the plan says · reporter list + json to e2e/results.json), one or more spec files. One `test()` per Test Case, title starts with the TC id (e.g. `TC-R1-1 ...`). `beforeEach` resets through the test API. Long data setup (e.g. 200 queued items) goes through the API before the browser part. Assertions use data-testid / data-* / HTTP status exactly as the plan says.
3. Run the whole suite with BUG_MODE=0. A failure is classified as exactly one of: เว็บผิด (web is wrong vs the docs) · แผนผิด (the plan's expectation contradicts the docs) · สคริปต์ผิด (your script). Fix script bugs and re-run; never weaken an assertion to get green. Plan mistakes: do not edit TEST-PLAN.md, record them.
4. Convert each test's video to C:/src/cwn-track-b/hw/evidence/gif/<TC-id>.gif: GIF 10 fps, width 960 px, length ≤ 20 s, size ≤ 3 MB (ffmpeg palettegen/paletteuse; trim or lower colours if over). Every Test Case must have its GIF. Total of all GIFs ≤ 90 MB.
5. Write C:/src/cwn-track-b/hw/test/TEST-REPORT.md (Thai): date, environment, counts (total/pass/fail), one row per Test Case: id · result · GIF path · failure class + one-line reason for each failure. Generate the table from e2e/results.json with a small script you save in e2e/ (so the numbers are not hand-typed). Exit Criteria from TEST-PLAN.md: state met / not met with the numbers.

## D5 · Bug hunt
1. Restart only the web service with BUG_MODE=1: `BUG_MODE=1 docker compose -p cwn-b-e2e up -d web`, confirm with `docker compose -p cwn-b-e2e exec -T web printenv BUG_MODE` = 1.
2. Run the same suite unchanged (no videos needed: `--config` override or env to turn video off is fine). Save the JSON report and console output to C:/src/cwn-track-b/hw/test/evidence/bughunt/ (results.json + run.txt).
3. Write C:/src/cwn-track-b/hw/test/BUG-HUNT.md (Thai): which Test Cases failed only under BUG_MODE=1 (compare with the BUG_MODE=0 run), which business rule each failure points to, and your conclusion "จับได้ N ข้อจาก 3" with the TC ids. State plainly that BUGS-SECRET.md was not opened. For any rule you think you could not catch, say why and which Test Case should be added.
4. Restore BUG_MODE=0 (`docker compose -p cwn-b-e2e up -d web`) before shutting down.

## Report back (short)
Counts for BUG_MODE=0 (pass/fail by class) and BUG_MODE=1 (failing TC ids, your N of 3), GIF count and largest GIF size, and any plan mistakes you found. Do not commit; the caller commits.
~~~~

## ระยะ M · C · E (เซสชันหลัก)

Claude Code (Claude Opus 5.5) ทำระยะ M · C · E ในเซสชันหลักตามพรอมต์ของผู้ใช้ด้านล่าง (ข้อความเต็ม · เวลา UTC จาก transcript) · ขั้นย่อยบนเครื่องเช่าทำตามแผนใน repository นี้ ไม่ได้มีพรอมต์แยกต่อขั้น · คำตอบของ AI อยู่ใน `results/answers/M1-M4.md` · `C1-C5.md` · `E1-E3.md`

### ก่อนเช่าเครื่อง (ใช้ร่วมกันทั้ง 2 ข้อ: ลงชื่อเข้า Vast · ตรวจการเบลอสำหรับวิดีโอย้อนตรวจ · ขั้นที่เหลือ · ทำไม M4 ต้องดูด้วยตา)

#### 2026-12-18 06:28:43 UTC · พรอมต์ของผู้ใช้

~~~~text
ทำข้อ 2 ก่อน ต้องทำอะไรบ้าง
~~~~

#### 2026-12-18 06:37:02 UTC · พรอมต์ของผู้ใช้

~~~~text
เปิดเวปให้ผมเลย เดี๋ยว Login ให้
~~~~

#### 2026-12-18 06:38:16 UTC · พรอมต์ของผู้ใช้

~~~~text
login แล้ว ทำต่อเลย
~~~~

#### 2026-12-18 06:40:52 UTC · พรอมต์ของผู้ใช้

~~~~text
ทำไมต้องให้ผมดูเองนะ ตรวจให่เลยไม่ได้หรอ
~~~~

#### 2026-12-18 06:47:30 UTC · พรอมต์ของผู้ใช้

~~~~text
หรือจริงๆต้องทำหลังจากเติมเครดิต และเช้า gpu แล้ว
~~~~

#### 2026-12-18 06:49:18 UTC · พรอมต์ของผู้ใช้

~~~~text
เหลือ step อะไรอีกบ้าง แล้วนอกจากเติมเครดิต แล้วยังต้องรออะไรเพิ่มอีกบ้าง
~~~~

#### 2026-12-18 06:50:53 UTC · พรอมต์ของผู้ใช้

~~~~text
แปลหน่อย
~~~~

#### 2026-12-18 06:53:58 UTC · พรอมต์ของผู้ใช้

~~~~text
ทำไม M4 ถึงดูให้ผมไม่ได้
~~~~

### M1–M4 · เทรน · วัดผล · เทียบ Baseline

#### 2026-12-21 04:29:37 UTC · พรอมต์ของผู้ใช้

~~~~text
เริ่มทำข้อ 8 เลย
~~~~

#### 2026-12-21 05:30:19 UTC · คำถามของ AI (AskUserQuestion) และคำตอบที่ผู้ใช้เลือก

~~~~text
Item 8: the C1 run (10 items through the web, 05:08Z, in phase serve) passed and E2E.md is on the box (10/10 request_ids, both GPUs). But the gpu-e2e video was deleted when the next Playwright run (gpu-load) cleaned the test-results folder, so gpu-e2e.gif can't be made from it. README step 6 says gpu-e2e.gif is recorded in phase serve. How do you want to re-record it?
- Serve again after failover (Recommended): After failover finishes (c3 is up again), write serve to PHASE, re-run the C1 scene, regenerate E2E.md to match the GIF, then teardown. Phase order becomes serve → load → failover → serve → teardown. I'll note why in SERVING.md. About 3 min more of machine time.
- Re-record now, during load: Re-run the scene now while c3 load runs. PHASE stays in order, but the GIF's build-stamp time falls in the load window, not serve. E2E.md stays from the first run. I'll note it.
- No new GIF: Keep E2E.md from serve with no gpu-e2e.gif. C1b (1 point, eye check) is lost.
~~~~

คำตอบของผู้ใช้:

~~~~text
Your questions have been answered: "Item 8: the C1 run (10 items through the web, 05:08Z, in phase serve) passed and E2E.md is on the box (10/10 request_ids, both GPUs). But the gpu-e2e video was deleted when the next Playwright run (gpu-load) cleaned the test-results folder, so gpu-e2e.gif can't be made from it. README step 6 says gpu-e2e.gif is recorded in phase serve. How do you want to re-record it?"="Serve again after failover (Recommended)". You can now continue with these answers in mind.
~~~~

#### 2026-12-21 06:14:49 UTC · พรอมต์ของผู้ใช้

~~~~text
ถึงไหนละ
~~~~

#### 2026-12-21 06:34:02 UTC · พรอมต์ของผู้ใช้

~~~~text
ดูจากไหน sub total/grand total หรอ แล้ว tunai/kembalian คืออะไร default ค่าให้ผมหน่อย หรือบอกหน่อยว่าต้องดู field ไหนบ้าง
~~~~

#### 2026-12-21 06:51:49 UTC · พรอมต์ของผู้ใช้

~~~~text
ดูเสร็จแล้ว นี่ผลสรุป


<pasted_content id="e07e">
44454bdc | 198000 | T-wrong | B-ok | เลือกบรรทัดผิด (เช่น subtotal / cash / change) | 
1c725c41 | 156000 | T-wrong | B-ok | เลือกบรรทัดผิด (เช่น subtotal / cash / change) | 
7dd49cb0 | 36000 | T-wrong | B-wrong | อ่านตัวเลขผิด | 
de7d9ce6 | 51300 | T-ok | B-wrong |  | 
288da034 | 60500 | T-wrong | B-wrong | อ่านตัวเลขผิด | 
47a205bb | 21000 | T-ok | B-wrong |  | 
37b7993d | 61799 | T-ok | B-wrong |  | 
5b3f687d | 3112800 | T-ok | B-ok |  | 
c47e751e | 24500 | T-ok | B-ok |  | 
c3ccdd3f | 68000 | T-ok | B-ok |  | 
50a65be9 | 95000 | T-wrong | B-wrong | รูปแบบเงิน/จุด/จุลภาค | 
b8ad358c | 1565938 | T-ok | B-ok |  | 
283e5ddd | 113886 | T-ok | B-ok |  | 
0fda3745 | 23000 | T-ok | B-ok |  | 
b334cc13 | 8999 | T-ok | B-ok |  | 
2d508c3e | 28000 | T-ok | B-ok |  | 
5938abae | 40150 | T-ok | B-ok |  | 
973edab7 | 138000 | T-ok | B-ok |  | 
7c47c9d5 | 250690 | T-ok | B-ok |  | 
7c8e573f | 377859 | T-ok | B-ok |  | 
</pasted_content id="e07e">
~~~~

#### 2026-12-21 06:52:42 UTC · คำถามของ AI (AskUserQuestion) และคำตอบที่ผู้ใช้เลือก

~~~~text
On receipts 44454bdc (198,000) and 1c725c41 (156,000), where the trained model answered total = null: is there a SEPARATE line labelled with a total word (Total / Grand Total / Jumlah / Total Bayar) below the item line, or is the amount only on the single item's own line (maybe followed by Tunai/Kembali)?
- Both have a Total line: Each receipt prints a separate Total/Grand Total line with that amount. Keep all 5 ids in M4b.
- Neither has a Total line: The amount appears only on the item line (and/or Tunai/Kembali). Drop these 2 from M4b; claim only 7dd49cb0, 288da034, 50a65be9.
- One has, one doesn't: Tell me which one in the notes; I'll keep only the one with a Total line.
- Not sure: Drop both to be safe and claim the other 3 (still meets the minimum of 3).
~~~~

คำตอบของผู้ใช้:

~~~~text
Your questions have been answered: "On receipts 44454bdc (198,000) and 1c725c41 (156,000), where the trained model answered total = null: is there a SEPARATE line labelled with a total word (Total / Grand Total / Jumlah / Total Bayar) below the item line, or is the amount only on the single item's own line (maybe followed by Tunai/Kembali)?"="Both have a Total line". You can now continue with these answers in mind.
~~~~

### C1–C5 · Deploy · Serving · Failover

ระยะ C ทำในรอบเช่าเครื่องเดียวกับระยะ M ตามพรอมต์ 2026-12-21 04:29 (`เริ่มทำข้อ 8 เลย`) · คำตอบของรอบนั้นอยู่ใน `M1-M4.md` · ด้านล่างคือพรอมต์ที่ใช้เฉพาะระยะ C

#### 2026-12-21 03:57:23 UTC · พรอมต์ที่ Claude Code ส่งให้ sub-agent (`fork` · Port GPU scenes to item 8)

~~~~text
You are the fork. Task: give item 8 (C:\src\cwn-track-b, ReceiptRush) a GPU-scene Playwright spec equivalent to item 10's `C:\src\cwn-track-a\hw\test\e2e\90-gpu-scenes.spec.ts` (gpu-e2e · gpu-load · gpu-failover, README ขั้นที่ 6), and rehearse it in mock mode, so nothing about the scenes is written on the GPU clock tomorrow.

Scope and rules:
- Write only under `C:\src\cwn-track-b\hw\test\e2e\` (new spec file, plus small additive helper changes if needed; keep existing tests' behaviour unchanged). Do NOT touch hw/app/dashboard/capture.sh or hw/app/ai/loadgen/* (I am editing those). Do NOT commit — leave changes in the working tree; I will review and commit.
- Adapt to item 8's own web: its helpers (receiptrush.spec.ts / helpers.ts), testids, submit flow, result-row attributes, /telemetry rows, build-stamp, upstream ports per the README two-track table (track B), and its telemetry down rule (hw/app/web/lib/telemetry.ts ~:14, :88; nginx fail_timeout in hw/app/ai/serve/nginx.conf ~:40). Read item 8's problem file in C:\src\Teaching_CWN2026\05_Final_Homework\problems\ for what the scenes must show.
- Failover clock: `failover.py run` now prints `failover t0_utc=<iso> t0_ms=<epoch ms>` from on_start (same t0 as failover_timeline.json). Make the scene take FAILOVER_T0 (epoch ms) and, so the operator need not race to launch it, also FAILOVER_T0_FILE: a local file the scene polls until it contains `t0_ms=<n>` (operator pipes `ssh box tail -f <log> | grep --line-buffered t0_ms > file`). Keep item 10's proven timing (seed at t+3 s, quiet, reload loop 24–48 s, seed again from t+34) unless item 8's rules require otherwise; say why if you change it.
- Write the operator commands for each scene (env vars, which phase, how to make the GIFs with item 8's make-gifs.mjs, output names evidence/gif/gpu-*.gif) as a header comment, like item 10's.
- Rehearse each of the 3 scenes against item 8's mock stack (`cd hw/app && cp .env.example .env && docker compose -p cwn-b-e2e up -d --build`); relax only what mock mode cannot satisfy (e.g. build-stamp `gpu` / instance id) via an explicit env switch such as GPU_SCENE_MOCK=1, and say exactly which assertions it relaxes. For the failover rehearsal fake the t0 (write a t0 file yourself) and stop one mock upstream group at t+30 the way the mock stack allows; if group-level failover cannot be reproduced in mock mode, rehearse the timing/polling path and say what stays unproven. Make one GIF per scene and look at its last frame.
- Hidden set: never use or open anything under C:\src\cwn-t0\; for the gpu-e2e rehearsal point HIDDEN_DIR at repo fixture images. Never open .env contents, C:\src\cwn-final.env or C:\src\cwn-secrets\.
- After every stack run: `docker compose -p cwn-b-e2e down -v`, delete hw/app/.env and hw/app/logs/*.log. Do not stop any container you did not start (app-web-1 / egov-eservice stays up). Do not overwrite existing results*.json files; name rehearsal outputs results-gpu-*-mock.json and put rehearsal GIFs in the scratchpad, not in hw/evidence/gif/.
- Run item 8's existing unit/e2e checks that your helper changes could affect, and show the spec still skips cleanly without GPU_SCENE.

Report back: files changed (diffstat), the operator commands, rehearsal results per scene (pass/fail, timeline note, GIF path + what the last frame shows), what mock mode could not prove, and anything in item 8's web that would make a scene fail on the GPU day.
~~~~

#### 2026-12-21 07:16:07 UTC · พรอมต์ของผู้ใช้

~~~~text
เปิด gif ให้ผมหน่อย และผมต้องดูอะไร
~~~~

#### 2026-12-21 07:21:01 UTC · พรอมต์ของผู้ใช้

~~~~text
ดูครบหมดแล้ว ผ่านหมด
~~~~

### E1–E3 · ปิดงาน · ตรวจก่อนส่ง · ส่งมอบ

#### 2026-12-21 08:04:20 UTC · พรอมต์ของผู้ใช้

~~~~text
export bill เลย
~~~~

#### 2026-12-21 08:08:54 UTC · พรอมต์ของผู้ใช้

~~~~text
ทำเลย ให้ fable ตรวจและให้คะแนนข้อ 8 ด้วย แก้อะไรเพิ่มตามได้บ้าง
~~~~

#### 2026-12-21 08:10:05 UTC · พรอมต์ที่ Claude Code ส่งให้ sub-agent (model `fable` · Fable grades item 8 submission)

~~~~text
You are grading a student's final-homework submission, read-only, as a strict instructor would. Output a score sheet plus a prioritized list of what can still be fixed before the deadline (Wed 2026-12-23). Today is Mon 2026-12-21 ~08:10Z.

## What is being graded
- Course README with the full rubric: `C:\src\Teaching_CWN2026\05_Final_Homework\README.md`. Rubric table starts around the heading with codes like M1…M4c, C1a…C5, E1…, plus web/test/doc items; hw_checker checks K1–K15 are around line 902. Read the whole rubric yourself; do not assume which items exist.
- Problem file for this item (item 8, "ReceiptRush", track B, Qwen3-VL-2B + LoRA, CORD-v2): `C:\src\Teaching_CWN2026\05_Final_Homework\problems\08_receiptrush.md`.
- Student repo: `C:\src\cwn-track-b` (git). Branch `main` is LOCAL ONLY on purpose (HEAD a6d0612; origin/main is an old 3-file commit) — grade the local `main` as if it will be pushed. Work is under `hw/` (app/, docs/, plan/, test/, results/, evidence/, PROMPTS.md).
- Evidence branch already pushed: `origin/evidence-live` (read with `git -C C:\src\cwn-track-b show origin/evidence-live:<path>` / `git ls-tree`). It holds heartbeat.jsonl (715 lines, recorder 1.0-rc1), timelapse, vast_instance_start/end.json, instances_empty.txt, vast_backcheck.mp4, vast_billing.csv.
- The GPU rental is over and the machine is destroyed: nothing that needs the GPU can be re-run. Fixable now = docs, reports, web/mock-mode code, tests, test reports, PROMPTS.md, Release/tag steps, commit conventions.

## Hard rules (must follow)
- Read-only: do not edit, commit, push, tag, or create files anywhere except your final report text. Do not run `docker`, `vastai`, or anything that starts services. `git fetch` is fine; nothing that writes to a remote.
- Do NOT open/view any image or video that may contain hidden-set receipts: anything under `C:\src\cwn-t0\`, `C:\src\cwn-run-b\m4\`, `C:\src\cwn-track-b\hw\evidence\gif\gpu-*.gif`, timelapse frames/mp4 on evidence-live. Text/JSON/CSV/MD files are fine. Never send repo content to any external service.
- Do not read `C:\src\cwn-final.env` or anything in `C:\src\cwn-secrets\`, and never print key/token values.
- The hidden-set answer key is NOT available to you or the student. You cannot compute hidden-set scores (C2b/C2c via K9); estimate their risk from what is in the repo and say it is an estimate.

## Context you should verify, not trust
The student's notes claim the following deviations; judge their score impact independently:
- results/serving/SERVING.md section 5 lists: failover runs 2–3 only for the GIF (run 1 is the scored one); gpu-load.gif recorded while the web sent 98-byte mock images (HTTP 400, rows "down", counters still rose); a second `serve` window after failover to re-record gpu-e2e.gif (E2E_serve1.md kept); NGINX logs moved from results/train/serving/ to results/serving/ mid-run with mv + reload.
- Validation: baseline 93.0 vs trained 98.0 (+5.0, exactly the C2b minimum on validation). Hidden set: the two models give the same total on 93/100.
- M4b in results/train/COMPARE.md lists 5 hidden ids from the student's own eye check.
- Release `hw-final` with `adapter.tar.gz`, tag, push of main, PROMPTS.md completion and the Google Form are not done yet (planned before the deadline). TC-M-1/2 have not been run yet and TEST-REPORT has not been regenerated after the GPU run.

## What to produce
1. Score table: every rubric code that applies to item 8 → max points · your estimate · verdict (PASS / RISK / FAIL / NOT YET DONE) · the evidence (file:line, or the command and its output) that decides it. Recompute where you can (e.g. M4a from val_predictions.jsonl, C3b/C4b from loadgen_raw.jsonl vs summary.json if the formula is in the README, cost.md vs vast_billing.csv, K-check items you can evaluate from files). Mark clearly which numbers you recomputed vs only read.
2. Total: estimated score as a range, and the points at risk.
3. Fix list, ordered by points recoverable per effort: what to change, in which file, why (rubric line), and how to verify. Separate "can do now" from "needs the user" (e.g. eye checks, account actions).
4. Anything that looks like a hard fail or integrity flag (K1–K15 FAIL conditions, secrets or personal info in files, phase/timing inconsistencies) — put these first, with evidence.
Be concrete and cite evidence for every claim; say "not verified" when you could not check something. Keep the report under ~1,500 words.
~~~~

#### 2026-12-21 08:36:16 UTC · พรอมต์ของผู้ใช้

~~~~text
ลบ token แล้ว
~~~~

#### 2026-12-21 08:55:21 UTC · พรอมต์ของผู้ใช้

~~~~text
รวม 2 ข้อได้ กี่คะแนน แล้วโดนหักตรงไหนบ้าง
ส่วน 3 ข้อนี้ทำได้เลย
- push main ทั้ง 2 repo, ติด tag hw-final และสร้าง Release ข้อ 8 แนบ adapter.tar.gz
- PROMPTS.md ระยะ M/C/E และคำตอบของทั้ง 2 ข้อ
- ยืนยันวิธีกรอก hw_final_commit (แบบเดียวกับข้อ 10)
ข้อนี้ให้ดูอะไร
- ดูด้วยตา: vast_backcheck.mp4 และภาพ timelapse 3 ภาพ เทียบ loss และ util กับล็อก
~~~~
