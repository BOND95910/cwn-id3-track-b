# PLAN · cwn-b-receiptrush

**โจทย์:** สร้างระบบ ReceiptRush (ข้อ 8 · แทร็ก B · ป้ายเครื่อง hw-3b-x8wala · nonce x8waladvy29q · SEED 1507384246) ให้ครบตามเอกสาร /workspace/cwn-b/hw/docs/ (USER-STORIES · REQUIREMENTS · DESIGN · TEST-DATA · BUGS-SECRET) และโจทย์ /workspace/cwn-b/spec/08_receiptrush.md + /workspace/cwn-b/spec/README.md: เว็บ Next.js + PostgreSQL (Outbox + Dispatcher) พอร์ต 3430 โหมดจำลองผ่าน NGINX least_conn + mock-ai-0/1 ที่ตอบแบบ vLLM (OpenAI Chat Completions + logprobs) และชุด AI ที่รันบนเครื่องเช่า 2 GPU: เทรน LoRA ของ Qwen/Qwen3-VL-2B-Instruct แบบ DDP 2 GPU (torchrun) บน CORD-v2 split train 800 ใบ เลือก checkpoint ด้วย validation 100 ใบ ไม่เกิน 60 นาที, Serving vLLM 2 replica พอร์ต 8001/8002 หลัง NGINX :8080 แบบ c1/c2/c3, สคริปต์วัดชุดลับ (Baseline = โมเดลตั้งต้นไม่ใส่ adapter) · loadgen แบบ stream วัด TTFT · failover และ Live Training Dashboard · โค้ดอ้างอิงที่ใช้ต่อยอดได้: /workspace/cwn-b/ref/receipt_desk/app (CORD + LoRA DDP + Next.js ชุดเดียวกัน) · /workspace/cwn-b/ref/sitesafe_web (Outbox + Dispatcher + rules) · /workspace/cwn-b/ref/lab2_vlm · /workspace/cwn-b/ref/lab7_llm_serving_lb · /workspace/cwn-b/ref/lab4_ddp · ห้ามใช้ split test ของ CORD-v2 · ห้ามใส่ค่า API key หรือ token จริงในไฟล์ใด

วางแผนเมื่อ 15/12/2026 12:36 · MAX_AGENTS 6 · บัญชี cyolo1, yolo1, yolo2 · ตัวปรับเวลา k {"yolo": 0.7979, "*": 0.7979}

> แผนนี้ยังไม่ได้รันจริง — KC-QUEST เลือกบัญชีจากโควตา แล้วจำลองเวลาตาม dependency

## 1) โควตาของแต่ละบัญชี

| บัญชี | แพลน | ใช้ไป 5 ชม. | ใช้ไปสัปดาห์ | headroom | รีเซ็ต/หมดอายุ (ชม.) | U | slot | ที่มา |
|---|---|---|---|---|---|---|---|---|
| cyolo1 | default | 0% | 0% | **100%** | 168.0 | 0.125 | 3 | team.py quota |
| yolo1 | default | 16% | 5% | **84%** | 92.4 | 0.206 | 3 | team.py quota |
| yolo2 | default | 85% | 0% | **15%** | 168.0 | 0.125 | 1 | สมมติ (--accounts) |


## 2) DAG + สกิล + บัญชี

![DAG](dag.png)

**สายวิกฤต:** B01 → B03 → B07 → B08 → B14 · ยาว 9.6M tok

## 3) ตารางแจกงาน (เหตุผล KC-QUEST ทุกบล็อก)

| บล็อก | สกิล | ชื่อ | ขนาด · c | รอ | rank | บัญชี (บทบาท) | เริ่ม–จบ (นาที) | เหตุผล KC-QUEST |
|---|---|---|---|---|---|---|---|---|
| **B01** | 🧠 yolo | โครงโปรเจกต์ Docker Compose · .env.example · Next.js scaffold | S · 0.6 | – | 9.6 | yolo1 (ทำ) | 0.0–4.0 | ทำ: yolo1 32.1 (U=0.206 F=0.002 S=0.809 S=1.0 L=0.333) · 0.60M ≈ 5ชม. 1.56% / สัปดาห์ 0.2% |
| B02 | ⚖️ debate | ตัดสินค่าเทรน LoRA แบบ DDP และขนาดภาพให้ทัน 60 นาทีและ TTFT p95 ≤ 2000 ms | S · 0.6 | – | 2.1 | yolo1 (ตอบ), cyolo1 (ตอบ), yolo2 (ตัดสิน) | 0.0–7.2 | ตอบ: yolo1 23.9 (U=0.206 F=0.002 S=0.824 S=0.219 L=0.0) · 0.60M ≈ 5ชม. 1.56% / สัปดาห์ 0.2% · อันดับ 2 yolo2 10.3 <br> ตอบ: cyolo1 22.1 (U=0.125 F=0.002 S=0.984 S=0.153 L=0.0) · 0.60M ≈ 5ชม. 1.56% / สัปดาห์ 0.2% <br> ตัดสิน: yolo2 10.5 (U=0.125 F=0.001 S=0.145 S=0.219 L=0.0) · 0.18M ≈ 5ชม. 0.47% / สัปดาห์ 0.06% |
| **B03** | 🧠 yolo | PostgreSQL schema · migration · seed บัญชีทดสอบ | M · 1.5 | B01 | 9 | yolo1 (ทำ) | 4.0–14.0 | ทำ: yolo1 30.6 (U=0.206 F=0.005 S=0.77 S=0.938 L=0.333) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% |
| B04 | 🔍 review | กติกา R1-R4 · G1-G12 · BUG_MODE · ตัวแปลงคำตอบ + conf จาก logprobs · unit test | M · 1.5 | B01 | 9 | yolo1 (ทำ), cyolo1 (ตรวจ) | 4.0–18.5 | ทำ: yolo1 26.7 (U=0.206 F=0.005 S=0.731 S=0.938 L=0.667) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% <br> ตรวจ: cyolo1 26.1 (U=0.125 F=0.001 S=0.973 S=0.657 L=0.333) · 0.45M ≈ 5ชม. 1.17% / สัปดาห์ 0.15% |
| B05 | 🧠 yolo | mock-ai-0/1 แบบ vLLM (ไม่ stream และ stream + logprobs) และ NGINX โหมดจำลอง | M · 1.5 | B01 | 6 | yolo2 (ทำ) | 7.2–17.2 | ทำ: yolo2 16.1 (U=0.125 F=0.005 S=0.106 S=0.625 L=0.0) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% |
| B09 | 🧠 yolo | เตรียม CORD-v2 · เทรน LoRA แบบ DDP 2 GPU · วัด validation | L · 3 | B01 | 6 | yolo1 (ทำ) | 7.2–27.1 | ทำ: yolo1 20.9 (U=0.206 F=0.01 S=0.653 S=0.625 L=0.667) · 3.00M ≈ 5ชม. 7.8% / สัปดาห์ 0.98% · อันดับ 2 yolo2 15.6 |
| B13 | ⚙️ cyolo | สคริปต์สร้างภาพทดสอบโหมดจำลองตาม TEST-DATA | S · 0.6 | B01 | 0.6 | cyolo1 (ทำ) | 7.2–13.2 | ทำ: cyolo1 16.7 (U=0.125 F=0.002 S=0.957 S=0.043 L=0.333) · 0.60M ≈ 5ชม. 1.56% / สัปดาห์ 0.2% |
| B10 | 🧠 yolo | GPU Serving: vLLM 2 replica + LoRA · NGINX c1/c2/c3 · serve.sh | M · 1.5 | B01 | 4.5 | yolo1 (ทำ) | 14.0–23.9 | ทำ: yolo1 17.9 (U=0.206 F=0.005 S=0.614 S=0.469 L=0.667) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% |
| **B07** | 🧠 yolo | Next.js API routes: auth · submit · results · override · report · telemetry · test API | L · 3 | B03, B04 | 7.5 | yolo1 (ทำ) | 18.5–38.4 | ทำ: yolo1 21.5 (U=0.206 F=0.011 S=0.536 S=0.781 L=0.667) · 3.00M ≈ 5ชม. 7.8% / สัปดาห์ 0.98% |
| B06 | 🧠 yolo | Outbox Dispatcher: G4 4:1 · G5 ลองซ้ำ 3 ครั้ง · upstream_stats | L · 3 | B03, B04, B05 | 4.5 | yolo1 (ทำ) | 23.9–43.9 | ทำ: yolo1 15.7 (U=0.206 F=0.011 S=0.458 S=0.469 L=0.667) · 3.00M ≈ 5ชม. 7.8% / สัปดาห์ 0.98% |
| B11 | 🧠 yolo | สคริปต์วัดชุดลับ · loadgen stream วัด TTFT · failover · สรุปผล | M · 1.5 | B10 | 3 | yolo2 (ทำ) | 23.9–33.9 | ทำ: yolo2 10.8 (U=0.125 F=0.005 S=0.067 S=0.312 L=0.0) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% |
| B12 | 🧠 yolo | Live Training Dashboard 1280x720 และสคริปต์จับภาพทุก 20 วินาที | M · 1.5 | B09 | 3 | yolo1 (ทำ) | 27.1–37.1 | ทำ: yolo1 12.6 (U=0.206 F=0.005 S=0.419 S=0.312 L=0.667) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% |
| **B08** | 🧠 yolo | หน้าเว็บทุกหน้า พร้อม data-testid และ build-stamp | L · 3 | B07 | 4.5 | yolo1 (ทำ) | 38.4–58.3 | ทำ: yolo1 17.3 (U=0.206 F=0.011 S=0.341 S=0.469 L=0.333) · 3.00M ≈ 5ชม. 7.8% / สัปดาห์ 0.98% |
| **B14** | 🧠 yolo | รวมระบบ · รันโหมดจำลองด้วย docker compose · smoke test | M · 1.5 | B02, B06, B08, B11, B12 | 1.5 | yolo1 (ทำ) | 58.3–68.3 | ทำ: yolo1 15.2 (U=0.206 F=0.005 S=0.302 S=0.156 L=0.0) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% |

## 4) Gantt แผน

![Gantt](gantt-plan.png)

## 5) รอบแจกงาน

| นาทีที่ | บล็อกที่เริ่ม |
|---|---|
| 0 | B02→yolo1+cyolo1+yolo2, B01→yolo1 |
| 4 | B03→yolo1, B04→yolo1+cyolo1 |
| 7.2 | B13→cyolo1, B09→yolo1, B05→yolo2 |
| 14 | B10→yolo1 |
| 18.5 | B07→yolo1 |
| 23.9 | B06→yolo1, B11→yolo2 |
| 27.1 | B12→yolo1 |
| 38.4 | B08→yolo1 |
| 58.3 | B14→yolo1 |

## 6) สรุป

- บล็อก 14 · แจกได้ 14 · agent พร้อมกันสูงสุด 6/6
- เวลาประมาณ 68.3 นาที (แท่ง Gantt) · ไฟล์ผลของทีม: `/workspace/plans/cwn-b-receiptrush/app/`

ต่อไป: `dagplan.py export cwn-b-receiptrush` → `dagplan.py run cwn-b-receiptrush` → `dagplan.py report cwn-b-receiptrush`

---

## 7) หมายเหตุการเลือกบัญชี

- ใช้ `--accounts yolo1,yolo2:15,cyolo1` เหมือนข้อ 10: `yolo2` (Claude Pro) โควตาสัปดาห์ใช้ไปแล้ว 51% และเล็กกว่า `yolo1` (Claude Max) มาก จึงตั้งให้เหลือ 15% (ค่าสมมติ) ให้ `yolo1` เป็นตัวหลัก
- `cyolo1` เป็น Codex แพลนฟรี ได้เฉพาะบทบาทที่เกณฑ์บังคับให้ต้องเป็น CLI คนละค่าย: ฝั่ง Codex ของ `debate` (B02) · ผู้ตรวจของ `review` (B04) · บล็อก `cyolo` 1 บล็อกขนาด S difficulty 1 ที่ไม่มีบล็อกใดรอ (B13 สร้างภาพทดสอบ)
- รันข้อนี้คนละวันกับข้อ 10 เพื่อไม่ให้ `cyolo1` รับงาน 2 ข้อพร้อมกัน · จำกัดโทเค็นด้วย `--worker-token-budget cyolo1=600000,yolo2=1500000`

## 8) บล็อกที่เสี่ยงที่สุดพร้อมเหตุผล

**B04 · กติกา + ตัวแปลงคำตอบ + conf จาก logprobs (`review` · yolo1 ทำ · cyolo1 ตรวจ)**

1. **อยู่บนแกนของเว็บทั้งหมด:** B06 (Dispatcher) และ B07 (API) รอ B04 แล้ว B08 และ B14 รอต่ออีกทอด ถ้า B04 ล้ม บล็อกฝั่งเว็บอีก 4 บล็อกเป็น `blocked` เพราะ agent-team ไม่ retry
2. **ตรรกะละเอียดที่สุดของข้อนี้:** นอกจาก R1-R4 ยังมีการตัด code fence · `norm` ยอดเงิน · หาช่วงตัวอักษรของค่า `total` ตัวสุดท้ายแล้วรวม logprob ของ token ที่ซ้อนช่วง ผิด 1 จุดทำให้ `conf_pct` และสถานะผิดทั้งระบบ และตัวแปลงฝั่ง Python ของ B11 ต้องให้ผลตรงกัน
3. **ผู้ตรวจเป็นบัญชีฟรีบัญชีเดียวของฝั่ง Codex:** ถ้า `cyolo1` ติด limit ระหว่างวนตรวจ ไม่มีบัญชี Codex อื่นรับต่อ

**ทางลด:** B04 เริ่มที่นาทีที่ 4 จึงรู้ผลเร็ว · ตรวจ `team.py check` ก่อนรัน · ถ้าล้มให้ `team.py run --resume <run_id>` หลังโควตากลับมาหรือหลังล็อกอิน `cyolo2`

**อันดับ 2 · B09 เทรน LoRA แบบ DDP:** ต้องจบใน 60 นาทีบนเครื่องเช่าและเป็นบล็อกเดียวที่ทดสอบจริงบนเครื่องเราไม่ได้ (มีแค่ `--dry-run` บน CPU) ข้อผิดพลาดของ DDP หรือ transformers รุ่น 5 จะโผล่ตอนเช่าเครื่องแล้ว

## 9) What-if: `cyolo1` โควตาหมดก่อนเริ่ม

รัน `dagplan.py plan cwn-b-whatif-nocyolo --accounts yolo1,yolo2:15` (ตัด `cyolo1` ออก) · ผลเต็มอยู่ใน `whatif-no-cyolo1/PLAN.md` และ `whatif-no-cyolo1/gantt-plan.png`

| ผล | บล็อก |
| --- | --- |
| ทำได้ (7) | B01 · B03 · B05 · B09 · B10 · B11 · B12 |
| แจกไม่ได้ เพราะต้องใช้ Codex (3) | B02 `debate` · B04 `review` · B13 `cyolo` |
| ติดรอ (4) | B06 · B07 · B08 · B14 |

- ฝั่ง AI ทั้งหมด (B09-B12) และ mock-ai (B05) ยังเดินต่อได้ เพราะไม่ได้รอบล็อกที่ต้องใช้ Codex
- B13 ไม่มีบล็อกใดรอ จึงเสียแค่สคริปต์สร้างภาพทดสอบ (B14 สร้างภาพเองได้)
- **ถ้าเกิดจริง:** ล็อกอิน `cyolo2` แล้ว `--resume` หรือรอโควตารีเซ็ต
