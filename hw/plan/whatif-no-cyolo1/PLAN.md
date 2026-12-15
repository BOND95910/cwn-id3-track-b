# PLAN · cwn-b-receiptrush

**โจทย์:** สร้างระบบ ReceiptRush (ข้อ 8 · แทร็ก B · ป้ายเครื่อง hw-3b-x8wala · nonce x8waladvy29q · SEED 1507384246) ให้ครบตามเอกสาร /workspace/cwn-b/hw/docs/ (USER-STORIES · REQUIREMENTS · DESIGN · TEST-DATA · BUGS-SECRET) และโจทย์ /workspace/cwn-b/spec/08_receiptrush.md + /workspace/cwn-b/spec/README.md: เว็บ Next.js + PostgreSQL (Outbox + Dispatcher) พอร์ต 3430 โหมดจำลองผ่าน NGINX least_conn + mock-ai-0/1 ที่ตอบแบบ vLLM (OpenAI Chat Completions + logprobs) และชุด AI ที่รันบนเครื่องเช่า 2 GPU: เทรน LoRA ของ Qwen/Qwen3-VL-2B-Instruct แบบ DDP 2 GPU (torchrun) บน CORD-v2 split train 800 ใบ เลือก checkpoint ด้วย validation 100 ใบ ไม่เกิน 60 นาที, Serving vLLM 2 replica พอร์ต 8001/8002 หลัง NGINX :8080 แบบ c1/c2/c3, สคริปต์วัดชุดลับ (Baseline = โมเดลตั้งต้นไม่ใส่ adapter) · loadgen แบบ stream วัด TTFT · failover และ Live Training Dashboard · โค้ดอ้างอิงที่ใช้ต่อยอดได้: /workspace/cwn-b/ref/receipt_desk/app (CORD + LoRA DDP + Next.js ชุดเดียวกัน) · /workspace/cwn-b/ref/sitesafe_web (Outbox + Dispatcher + rules) · /workspace/cwn-b/ref/lab2_vlm · /workspace/cwn-b/ref/lab7_llm_serving_lb · /workspace/cwn-b/ref/lab4_ddp · ห้ามใช้ split test ของ CORD-v2 · ห้ามใส่ค่า API key หรือ token จริงในไฟล์ใด

วางแผนเมื่อ 15/12/2026 12:37 · MAX_AGENTS 6 · บัญชี yolo1, yolo2 · ตัวปรับเวลา k {"yolo": 0.7979, "*": 0.7979}

> แผนนี้ยังไม่ได้รันจริง — KC-QUEST เลือกบัญชีจากโควตา แล้วจำลองเวลาตาม dependency

## 1) โควตาของแต่ละบัญชี

| บัญชี | แพลน | ใช้ไป 5 ชม. | ใช้ไปสัปดาห์ | headroom | รีเซ็ต/หมดอายุ (ชม.) | U | slot | ที่มา |
|---|---|---|---|---|---|---|---|---|
| yolo1 | default | 16% | 5% | **84%** | 92.4 | 0.206 | 3 | team.py quota |
| yolo2 | default | 85% | 0% | **15%** | 168.0 | 0.125 | 1 | สมมติ (--accounts) |


## 2) DAG + สกิล + บัญชี

![DAG](dag.png)

**สายวิกฤต:** B01 → B03 → B07 → B08 → B14 · ยาว 9.6M tok

## 3) ตารางแจกงาน (เหตุผล KC-QUEST ทุกบล็อก)

| บล็อก | สกิล | ชื่อ | ขนาด · c | รอ | rank | บัญชี (บทบาท) | เริ่ม–จบ (นาที) | เหตุผล KC-QUEST |
|---|---|---|---|---|---|---|---|---|
| **B01** | 🧠 yolo | โครงโปรเจกต์ Docker Compose · .env.example · Next.js scaffold | S · 0.6 | – | 9.6 | yolo1 (ทำ) | 0.0–4.0 | ทำ: yolo1 35.6 (U=0.206 F=0.002 S=0.824 S=1.0 L=0.0) · 0.60M ≈ 5ชม. 1.56% / สัปดาห์ 0.2% · อันดับ 2 yolo2 22.1 |
| **B03** | 🧠 yolo | PostgreSQL schema · migration · seed บัญชีทดสอบ | M · 1.5 | B01 | 9 | yolo1 (ทำ) | 4.0–14.0 | ทำ: yolo1 34.2 (U=0.206 F=0.005 S=0.785 S=0.938 L=0.0) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% · อันดับ 2 yolo2 20.8 |
| B05 | 🧠 yolo | mock-ai-0/1 แบบ vLLM (ไม่ stream และ stream + logprobs) และ NGINX โหมดจำลอง | M · 1.5 | B01 | 6 | yolo1 (ทำ) | 4.0–14.0 | ทำ: yolo1 21.1 (U=0.206 F=0.005 S=0.668 S=0.625 L=0.667) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% · อันดับ 2 yolo2 16.1 |
| B09 | 🧠 yolo | เตรียม CORD-v2 · เทรน LoRA แบบ DDP 2 GPU · วัด validation | L · 3 | B01 | 6 | yolo1 (ทำ) | 4.0–23.9 | ทำ: yolo1 25.1 (U=0.206 F=0.01 S=0.707 S=0.625 L=0.333) · 3.00M ≈ 5ชม. 7.8% / สัปดาห์ 0.98% · อันดับ 2 yolo2 15.7 |
| B10 | 🧠 yolo | GPU Serving: vLLM 2 replica + LoRA · NGINX c1/c2/c3 · serve.sh | M · 1.5 | B01 | 4.5 | yolo2 (ทำ) | 4.0–14.0 | ทำ: yolo2 13.8 (U=0.125 F=0.005 S=0.111 S=0.469 L=0.0) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% |
| B11 | 🧠 yolo | สคริปต์วัดชุดลับ · loadgen stream วัด TTFT · failover · สรุปผล | M · 1.5 | B10 | 3 | yolo1 (ทำ) | 14.0–23.9 | ทำ: yolo1 19.1 (U=0.206 F=0.005 S=0.629 S=0.312 L=0.333) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% · อันดับ 2 yolo2 10.9 |
| B12 | 🧠 yolo | Live Training Dashboard 1280x720 และสคริปต์จับภาพทุก 20 วินาที | M · 1.5 | B09 | 3 | yolo1 (ทำ) | 23.9–33.9 | ทำ: yolo1 21.9 (U=0.206 F=0.005 S=0.59 S=0.312 L=0.0) · 1.50M ≈ 5ชม. 3.9% / สัปดาห์ 0.49% · อันดับ 2 yolo2 10.9 |
| B04 | 🔍 review | กติกา R1-R4 · G1-G12 · BUG_MODE · ตัวแปลงคำตอบ + conf จาก logprobs · unit test | M · 1.5 | B01 | 9 | ❌ | unassigned | ไม่มีบัญชีชุดไหนปิดบล็อกนี้ได้ (แบ่งให้เล็กลง / เพิ่มบัญชี / ลด n) |
| **B07** | 🧠 yolo | Next.js API routes: auth · submit · results · override · report · telemetry · test API | L · 3 | B03, B04 | 7.5 | ❌ | blocked | รอบล็อกที่ไม่มีบัญชีรับ |
| B06 | 🧠 yolo | Outbox Dispatcher: G4 4:1 · G5 ลองซ้ำ 3 ครั้ง · upstream_stats | L · 3 | B03, B04, B05 | 4.5 | ❌ | blocked | รอบล็อกที่ไม่มีบัญชีรับ |
| **B08** | 🧠 yolo | หน้าเว็บทุกหน้า พร้อม data-testid และ build-stamp | L · 3 | B07 | 4.5 | ❌ | blocked | รอบล็อกที่ไม่มีบัญชีรับ |
| B02 | ⚖️ debate | ตัดสินค่าเทรน LoRA แบบ DDP และขนาดภาพให้ทัน 60 นาทีและ TTFT p95 ≤ 2000 ms | S · 0.6 | – | 2.1 | ❌ | unassigned | ไม่มีบัญชีชุดไหนปิดบล็อกนี้ได้ (แบ่งให้เล็กลง / เพิ่มบัญชี / ลด n) |
| **B14** | 🧠 yolo | รวมระบบ · รันโหมดจำลองด้วย docker compose · smoke test | M · 1.5 | B02, B06, B08, B11, B12 | 1.5 | ❌ | blocked | รอบล็อกที่ไม่มีบัญชีรับ |
| B13 | ⚙️ cyolo | สคริปต์สร้างภาพทดสอบโหมดจำลองตาม TEST-DATA | S · 0.6 | B01 | 0.6 | ❌ | unassigned | ไม่มีบัญชีชุดไหนปิดบล็อกนี้ได้ (แบ่งให้เล็กลง / เพิ่มบัญชี / ลด n) |

## 4) Gantt แผน

![Gantt](gantt-plan.png)

## 5) รอบแจกงาน

| นาทีที่ | บล็อกที่เริ่ม |
|---|---|
| 0 | B01→yolo1 |
| 4 | B03→yolo1, B09→yolo1, B05→yolo1, B10→yolo2 |
| 14 | B11→yolo1 |
| 23.9 | B12→yolo1 |

## 6) สรุป

- บล็อก 14 · แจกได้ 7 · agent พร้อมกันสูงสุด 4/6
- เวลาประมาณ 33.9 นาที (แท่ง Gantt) · ไฟล์ผลของทีม: `/workspace/plans/cwn-b-whatif-nocyolo/app/`
- ⚠ บล็อกที่ไม่มีบัญชีรับ: B02, B04, B13, B06, B07, B08, B14 → แบ่งให้เล็กลง / เพิ่มบัญชี / ลด n

ต่อไป: `dagplan.py export cwn-b-whatif-nocyolo` → `dagplan.py run cwn-b-whatif-nocyolo` → `dagplan.py report cwn-b-whatif-nocyolo`
