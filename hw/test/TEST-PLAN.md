# TEST PLAN · ReceiptRush (ข้อ 8 · แทร็ก B) · ระยะ D2

- ผู้เขียน: Claude Code (Claude Opus 5.5 · บัญชี yolo1) · วันที่ 2026-12-15 (Asia/Bangkok) · ผู้ตรวจไขว้ (D3): CLI อีกค่าย บันทึกผลใน `test/PLAN-REVIEW.md`
- อ้างอิง: `docs/REQUIREMENTS.md` (FR-01–FR-16 · G1–G12 · R1–R4) · `docs/USER-STORIES.md` (US-01–US-22) · `docs/DESIGN.md` ส่วนที่ 3–4 · `docs/TEST-DATA.md` · โจทย์ `problems/08_receiptrush.md` (ชุดโจทย์ของผู้สอน ไม่อยู่ใน repository นี้) หัวข้อ 4 · 5 · 9 · `README.md` ของชุดโจทย์ (กติกากลาง · ระยะ D · D2a–D2d · D4a) · `test/CHARTERS.md` · `test/EXPLORATION.md`
- หลักของแผน: ทุก Test Case ทำซ้ำได้และให้ผลแน่นอนในโหมดจำลอง · ผลที่คาดตรวจได้ด้วย `data-testid` · `data-*` หรือ HTTP status เท่านั้น · ค่าขอบใช้ค่าตรงตัวตาม `TEST-DATA.md` ไม่ปัดหรือประมาณ

---

## 1. ขอบเขต

| เรื่อง | อยู่ในแผน | ไม่อยู่ในแผน (เหตุผล) |
|---|---|---|
| หน้าเว็บ | `/login` · `/submit` · `/results` · กล่องแก้ผล · `/report` (+ CSV) · `/telemetry` · `build-stamp` ทุกหน้า | — |
| กติกา | R1–R4 ค่าขอบ 3 จุด · G7 · รูปแบบจำลอง · G1–G12 ทุกจุดขอบของ `TEST-DATA.md` หัวข้อ 3 | — |
| Dispatcher | Outbox · ลำดับ G4 · ลองซ้ำ G5 (E2E กับ `fail2` / `poison` + unit test เวลา 59 · 60 · 61 วินาที) · เพดาน G6 · กระจายงาน 2 upstream · Failover โหมดจำลอง | — |
| ตัวแปลงคำตอบ | unit test ของ `norm` · ตัวแปลง JSON · `conf_pct` (`TEST-DATA.md` หัวข้อ 2) | — |
| ความปลอดภัย | สิทธิ์ 4 บัญชี × 4 หน้า · API แก้ผล · API ภาพใบเสร็จ · Bearer ที่ NGINX · Test API ต้องมี `X-Test-Key` | — |
| ผลระยะ M | ตรวจไฟล์ที่ commit แล้ว (`results/train/train-config.json` · `split.json` · `model-card.json`) **รันหลังระยะ M เท่านั้น** | ความแม่นของโมเดลบนชุดวัดผลลับ (C2 · NFR-05) และ Serving benchmark (NFR-01–03 · US-21) วัดในระยะ C บน GPU จริง ไม่ใช่โหมดจำลอง |
| `BUG_MODE=1` | ชุด TC เดียวกันนี้รันซ้ำในระยะ D5 | การเปิดหรือค้นหา `BUGS-SECRET.md` (ห้าม) |

## 2. สภาพแวดล้อม

| รายการ | ค่า |
|---|---|
| เว็บ | `hw/app` โหมดจำลอง · `cd hw/app && cp .env.example .env && docker compose up -d --build` · service `web` · `db` · `nginx` · `mock-ai-0` · `mock-ai-1` |
| URL | `http://127.0.0.1:3430` (พอร์ต 3440 ใช้เฉพาะการสำรวจ D1 ตาม `EXPLORATION.md`) |
| ค่าใน `.env` | `AI_MODE=mock` · `BUG_MODE=0` · `ENABLE_TEST_API=1` · `MOCK_DELAY_MS=200` · `STUDENT_TAG=hw-3b-x8wala` · ค่า `TEST_KEY` และ `AI_API_KEY` อ่านจาก `.env` ตอนรัน (แผนนี้ไม่เขียนค่า key ใด ๆ ลงไฟล์) |
| บัญชี | `staff1` (U1) · `staff2` (U2) · `reviewer1` (ทุกแผนก) · `admin1` (เฉพาะ `/telemetry`) · รหัสผ่าน `Hw-test-pass` (ค่าเฉพาะโหมดจำลองตามโจทย์) · รหัสผิดที่ใช้ทดสอบ `Wrong-pass` |
| เครื่องมือ | Playwright (Chromium · viewport 1280 × 800 · บันทึกวิดีโอแล้วแปลงเป็น GIF ≤ 20 วินาที ≤ 3 MB ต่อ TC ลง `evidence/gif/TC-*.gif`) · unit test ของโปรเจกต์ใน `hw/app` (ตั้งชื่อ test ตามรหัส TC ให้กรองรันทีละข้อได้ · GIF บันทึกหน้าจอ terminal) |
| เวลา | ห้ามรันในช่วง 23:59–00:01 Asia/Bangkok (กัน `report-date` เปลี่ยนวันกลางข้อ) |
| ก่อนทุก TC | `RESET` (ดูข้อ 2.1) แล้วตรวจ `GET /api/health` = `200` `{"status":"ok"}` |

### 2.1 ขั้นย่อที่ใช้ในตาราง

| ขั้นย่อ | ความหมาย | ส่วนที่บันทึก GIF |
|---|---|---|
| `RESET` | `POST /api/test/reset` header `X-Test-Key: $TEST_KEY` → `200` (ล้างรายการ · `data-seq` ถัดไปคือ 1 · Dispatcher ทำงาน · `data-count` เป็น 0) | ไม่บันทึก (เตรียม) |
| `PAUSE` / `RESUME` | `POST /api/test/dispatcher` body `{"paused":true}` / `{"paused":false}` | ไม่บันทึก (เตรียม) |
| `SEED(u, ไฟล์, ด่วน?)` | เตรียมข้อมูลผ่าน API: `POST /api/auth/login` ของบัญชี `u` → `POST /api/batches` multipart (ช่องไฟล์และ `urgent` แบบเดียวกับที่หน้า `/submit` ส่ง) ชุดละ ≤ 30 ไฟล์ → ต้องได้ `201` ทุกชุด · ใช้ภาพฐาน 800 × 1200 ภาพเดียวแล้วตั้งชื่อไฟล์ตอน multipart (mock อ่านเฉพาะชื่อไฟล์) | ไม่บันทึก (เตรียม) |
| `WAITQ` | รอจนทุกแถวมี `data-status` เป็นสถานะสุดท้าย (`OK` `WARN` `ALERT` `INVALID` `ERROR`) โดยอ่าน `/results` ด้วย request context ของ Playwright (cookie ของ `reviewer1`) เพดาน 60 วินาที | ไม่บันทึก (เตรียม) |
| `LOGIN(u)` | เปิด `/login` → กรอก `login-username` · `login-password` → คลิก `login-submit` | บันทึก |
| `UP(ไฟล์ · ด่วน?)` | เปิด `/submit` → `setInputFiles` ที่ `submit-files` (ตรวจ `files.length` เท่าจำนวนที่ตั้งใจก่อนกด ตามบทเรียน C2 ของ `EXPLORATION.md`) → ติ๊ก `submit-urgent` ถ้าด่วน → คลิก `submit-send` · จับคำตอบ `POST /api/batches` ที่หน้าเว็บส่งเอง (`page.waitForResponse`) เพื่อตรวจ status และ header | บันทึก |
| `FINAL(n)` | ที่ `/results` รอจน `result-row` n แถวมีสถานะสุดท้าย (timeout 10 วินาที) | บันทึก |
| `ROWS` | จำนวน `result-row` ที่ `/results` | บันทึก |
| สถานะสุดท้าย | `OK` · `WARN` · `ALERT` · `INVALID` · `ERROR` | — |

- กติกาเวลา: ส่วนที่บันทึก (เบราว์เซอร์) ของทุก TC ใช้ไม่เกิน **15 วินาที** · งานยาว (คิว 198–200 ใบของ G6 · 134–136 ใบของ G10 · 300 ใบของ TC-RES-2 · การรอ 59/61 วินาทีของ TC-G5-7/8 · การหยุด `mock-ai-1`) ทำในขั้นเตรียมก่อนเริ่มบันทึก
- TC ชนิด **unit** และ **terminal** (TC-AMT · TC-PARSE · TC-CONF · TC-G5-3–6 · TC-G9-4 · TC-SEC-1 · TC-ENV-1/2 · TC-M-1/2) ไม่ใช้เบราว์เซอร์ · GIF คือการบันทึก terminal ขณะรันคำสั่งของข้อนั้น (≤ 15 วินาที)
- ลำดับรัน: TC-FO-1 รันเป็นข้อสุดท้าย (หยุด `mock-ai-1`) · TC-G5-7/8 รันแยกรอบเพราะต้องแก้ `MOCK_DELAY_MS` แล้วคืนค่า 200

## 3. ข้อมูลทดสอบ

ไฟล์ทั้งหมดสร้างแบบ deterministic ด้วย `hw/app/scripts/make_fixtures.py` (ตาม `EXPLORATION.md` · `TEST-DATA.md` หัวข้อ 4) ภาพ JPG/PNG จริง 800 × 1200 · ไฟล์ใหญ่ไม่ commit · ชื่อไฟล์คือข้อมูล (รูปแบบจำลอง `i<I>_s<S>_t<T>[_ต่อท้าย]` · `t0` = `total` เป็น `null` · `conf_pct` = 90)

| กลุ่ม | ไฟล์ | ใช้ใน |
|---|---|---|
| R1–R4 · G7 · Mock | `i2_s499999_t499999.jpg` · `i2_s500000_t500000.jpg` · `i2_s500001_t500001.jpg` · `i2_s99001_t100000.jpg` · `i2_s99000_t100000.jpg` · `i2_s98999_t100000.jpg` · `i2_s100999_t100000.jpg` · `i2_s101000_t100000.jpg` · `i2_s101001_t100000.jpg` · `i0_s0_t21000.jpg` · `i1_s21000_t21000.jpg` · `i2_s21000_t21000.jpg` · `i2_s21000_t0.jpg` · `i1_s1_t1.jpg` · `i1_s2_t2.jpg` · `i0_s0_t600000.jpg` · `i0_s0_t0.jpg` · `lunch.jpg` · `i2_s500000_t500000_a.jpg` | TC-R* · TC-PRI-* · TC-MOCK-* · G8 |
| ไฟล์พื้นฐาน OK | `i2_s21000_t21000_01.jpg` … `_31.jpg` (**ไม่มีไฟล์ `_good`** ตาม `EXPLORATION.md` ข้อส่งต่อ 3 → ใช้ `_01` แทน) · `i2_s21000_t21000_ok.jpg` (คู่ของ G2) | G1 · G5 · PERF · RES |
| G2 | `i2_s21000_t21000_u5mb.png` **5,242,879** ไบต์ · `i2_s21000_t21000_5mb.png` **5,242,880** ไบต์ · `i2_s21000_t21000_o5mb.png` **5,242,881** ไบต์ (PNG ที่ถูกต้อง เติม chunk `tEXt` ให้ได้ขนาดพอดี) · `fake.jpg` (ข้อความ ASCII `not a real jpeg`) · `receipt.pdf` (ขึ้นต้น `%PDF-1.4`) | TC-G2-* |
| G3 | `i2_s21000_t21000_u1.jpg` … `_u6.jpg` | TC-G3-* · TC-G6-7 |
| G4 | ปกติ `i2_s21000_t21000_n01.jpg` … `_n10.jpg` · ด่วน `_u01.jpg` … `_u10.jpg` | TC-G4-* |
| G5 | `i2_s21000_t21000_01.jpg` · `i2_s21000_t21000_fail2.jpg` · `i2_s21000_t21000_poison.jpg` | TC-G5-* · TC-G9-1 · TC-RES-3 |
| G6 | คิวเตรียม `i2_s21000_t21000_q001.jpg` … `_q200.jpg` (ผ่าน API) · ชุดที่ส่งทางหน้าเว็บ `i2_s21000_t21000_p01.jpg` … `_p09.jpg` | TC-G6-* |
| G9 · G10 | OK `i2_s21000_t21000_k001.jpg` … `_k109.jpg` · WARN `i2_s500000_t500000_w01.jpg` … `_w27.jpg` · INVALID `i2_s21000_t0.jpg` · ERROR `i2_s21000_t21000_poison.jpg` | TC-G9-* · TC-G10-* · TC-G11-1 · TC-RPT-1 |
| V15 · V16 · NFR-07 | `i2_s21000_t21000_lb01.jpg` … `_lb30.jpg` · `_fo01.jpg` … `_fo20.jpg` · `_r001.jpg` … `_r300.jpg` | TC-LB-1 · TC-FO-1 · TC-RES-2 |
| เหตุผลแก้ผล (G8) | `"  fix total  "` (หลังตัดช่องว่าง **9** code point) · `" fix totals "` (**10**) · `"fixed total"` (**11**) · `"แก้แล้ว"` (**7**) · `"ยอดอ่านผิด"` (**10** code point · 8 grapheme) — นับด้วย `[...s.trim()].length` | TC-G8-* · TC-G10-4 |
| unit test | สตับ NGINX ที่ตอบ HTTP 200 คำตอบถูกเมื่อครบ 59,000 · 60,000 · 61,000 ms ของนาฬิกาจำลอง · สตับที่ตอบ 500 ครั้งที่ 1 แล้ว 200 ครั้งที่ 2 · ข้อมูลเข้าของตัวแปลงตาม `TEST-DATA.md` หัวข้อ 2 | TC-G5-3–6 · TC-AMT · TC-PARSE · TC-CONF |

## 4. ตาราง Test Case

รูปแบบคอลัมน์เหมือนกันทุกกลุ่ม · ระดับ **Must** = ต้องผ่านเพื่อออกจากระยะ D · **Should** = ควรผ่าน (ดู Exit Criteria)

### 4.1 Test Case ขั้นต่ำของโจทย์หัวข้อ 9 (รหัสเดิมตรงตัว) และรูปแบบจำลอง

ขั้นตอนร่วมของ 4.1: `RESET` → `LOGIN(staff1)` → `UP(ไฟล์ 1 ใบ)` → `FINAL(1)` (ใช้เวลาบันทึก ≈ 5 วินาที)

| รหัส | ชื่อ | อ้างอิง | ระดับ | ขั้นตอน | ข้อมูล | ผลที่คาด |
|---|---|---|---|---|---|---|
| TC-R1-1 | R1 ต่ำกว่าเส้น T = 499,999 | R1 · FR-05 · FR-07 · US-08 | Must | ขั้นตอนร่วม 4.1 | `i2_s499999_t499999.jpg` | POST `201` · แถวเดียว `data-status="OK"` · `data-original-status="OK"` · `data-attempts="1"` |
| TC-R1-2 | R1 เท่ากับเส้น T = 500,000 | R1 · FR-07 · US-08 | Must | ขั้นตอนร่วม 4.1 | `i2_s500000_t500000.jpg` | `data-status="WARN"` |
| TC-R1-3 | R1 สูงกว่าเส้น T = 500,001 | R1 · FR-07 · US-08 | Must | ขั้นตอนร่วม 4.1 | `i2_s500001_t500001.jpg` | `data-status="WARN"` |
| TC-R2-1 | R2 ด้านขาด ต่าง 999 | R2 · FR-07 · US-09 | Must | ขั้นตอนร่วม 4.1 | `i2_s99001_t100000.jpg` | `data-status="OK"` |
| TC-R2-2 | R2 ด้านขาด ต่าง 1,000 (1% พอดี) | R2 · FR-07 · US-09 | Must | ขั้นตอนร่วม 4.1 | `i2_s99000_t100000.jpg` | `data-status="OK"` |
| TC-R2-3 | R2 ด้านขาด ต่าง 1,001 | R2 · FR-07 · US-09 | Must | ขั้นตอนร่วม 4.1 | `i2_s98999_t100000.jpg` | `data-status="WARN"` |
| TC-R2-4 | R2 ด้านเกิน ต่าง 999 | R2 · FR-07 · US-09 | Must | ขั้นตอนร่วม 4.1 | `i2_s100999_t100000.jpg` | `data-status="OK"` |
| TC-R2-5 | R2 ด้านเกิน ต่าง 1,000 (1% พอดี) | R2 · FR-07 · US-09 | Must | ขั้นตอนร่วม 4.1 | `i2_s101000_t100000.jpg` | `data-status="OK"` |
| TC-R2-6 | R2 ด้านเกิน ต่าง 1,001 | R2 · FR-07 · US-09 | Must | ขั้นตอนร่วม 4.1 | `i2_s101001_t100000.jpg` | `data-status="WARN"` |
| TC-R3-1 | R3 ต่ำกว่าเส้น I = 0 | R3 · G7 · FR-07 · US-10 | Must | ขั้นตอนร่วม 4.1 | `i0_s0_t21000.jpg` | `data-status="ALERT"` (เข้า R2 ด้วย แต่ G7 ให้ `ALERT`) |
| TC-R3-2 | R3 เท่ากับเส้น I = 1 | R3 · FR-07 · US-10 | Must | ขั้นตอนร่วม 4.1 | `i1_s21000_t21000.jpg` | `data-status="OK"` |
| TC-R3-3 | R3 สูงกว่าเส้น I = 2 | R3 · FR-07 · US-10 | Must | ขั้นตอนร่วม 4.1 | `i2_s21000_t21000.jpg` | `data-status="OK"` |
| TC-R4-1 | R4 ต่ำกว่าเส้น T = `null` | R4 · FR-05 · FR-07 · US-11 | Must | ขั้นตอนร่วม 4.1 | `i2_s21000_t0.jpg` | `data-status="INVALID"` · `data-attempts="1"` (ไม่ใช่ `ERROR`: `answer` ไม่เป็น `null`) |
| TC-R4-2 | R4 เท่ากับเส้น T = 1 | R4 · FR-07 · US-11 | Must | ขั้นตอนร่วม 4.1 | `i1_s1_t1.jpg` | `data-status="OK"` |
| TC-R4-3 | R4 สูงกว่าเส้น T = 2 | R4 · FR-07 · US-11 | Must | ขั้นตอนร่วม 4.1 | `i1_s2_t2.jpg` | `data-status="OK"` |
| TC-PRI-1 | G7 เข้า R1 · R2 · R3 | G7 · R1 · R2 · R3 · FR-07 · US-12 | Must | ขั้นตอนร่วม 4.1 | `i0_s0_t600000.jpg` | `data-status="ALERT"` |
| TC-PRI-2 | G7 เข้า R3 · R4 | G7 · R3 · R4 · FR-07 · US-12 | Must | ขั้นตอนร่วม 4.1 | `i0_s0_t0.jpg` | `data-status="INVALID"` |
| TC-MOCK-1 | ชื่อไฟล์ไม่ตรงรูปแบบ | FR-14 · FR-07 · US-07 | Must | ขั้นตอนร่วม 4.1 | `lunch.jpg` | `data-status="OK"` (ค่าตั้งต้น `i2_s21000_t21000`) · `data-item="lunch.jpg"` |
| TC-MOCK-2 | ข้อความต่อท้ายชื่อไฟล์ | FR-14 · R1 | Should | ขั้นตอนร่วม 4.1 | `i2_s500000_t500000_a.jpg` | `data-status="WARN"` |

### 4.2 การยืนยันตัวตนและสิทธิ์ (FR-01 · FR-02 · G12)

| รหัส | ชื่อ | อ้างอิง | ระดับ | ขั้นตอน | ข้อมูล | ผลที่คาด |
|---|---|---|---|---|---|---|
| TC-AUTH-1 | เข้าสู่ระบบครบ 4 บัญชี | FR-01 · US-01 · V1 | Must | `RESET` → ทีละบัญชี: `LOGIN(u)` → ตรวจหน้าปลายทาง → ล้าง cookie | `staff1` · `staff2` · `reviewer1` · `admin1` / `Hw-test-pass` | ทั้ง 4 บัญชีออกจาก `/login` ได้ · `login-error` ไม่แสดง · `staff*` เปิด `/submit` ได้ · `reviewer1` เปิด `/results` ได้ · `admin1` เปิด `/telemetry` ได้ |
| TC-AUTH-2 | รหัสผ่านผิด | FR-01 · US-01 · V1 | Must | `RESET` → `LOGIN(staff1)` ด้วยรหัสผิด · จับคำตอบ `POST /api/auth/login` → เปิด `/results` โดยตรง | `staff1` / `Wrong-pass` | `POST /api/auth/login` = `401` · `login-error` มีข้อความ (ตอนสำรวจ: `ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง`) · URL ยังเป็น `/login` · เปิด `/results` แล้วถูกพากลับ `/login` |
| TC-G12-1 | สิทธิ์ `staff1` | G12 · FR-02 · FR-08 · US-01 · US-14 | Must | `RESET` → `SEED(staff1, 2 ไฟล์ _01 _02)` + `SEED(staff2, 1 ไฟล์ _03)` → `WAITQ` → `LOGIN(staff1)` → เปิด `/submit` · `/results` · `/report` · `/telemetry` ตามลำดับ | ไฟล์พื้นฐาน OK | `/submit` แสดง `submit-files` · `/results` `ROWS` = 2 และทุกแถว `data-unit="U1"` · ไม่มี `override-open` (นับได้ 0) · `/report` และ `/telemetry` → URL เป็น `/login` (พากลับพร้อมข้อความ `ไม่มีสิทธิ์` ตาม `EXPLORATION.md`) |
| TC-G12-2 | สิทธิ์ `staff2` ไม่เห็นใบของ U1 | G12 · FR-02 · US-01 · V14 | Must | เตรียมเหมือน TC-G12-1 → `LOGIN(staff2)` → เปิด `/results` · `/report` · `/telemetry` | เหมือน TC-G12-1 | `ROWS` = 1 · `data-unit="U2"` · ไม่มีแถว `data-unit="U1"` · ไม่มี `override-open` · `/report` `/telemetry` → `/login` |
| TC-G12-3 | สิทธิ์ `reviewer1` | G12 · FR-02 · US-14 · US-15 · US-16 | Must | เตรียมเหมือน TC-G12-1 → `LOGIN(reviewer1)` → เปิด `/results` · `/report` · `/submit` · `/telemetry` | เหมือน TC-G12-1 | `/results` `ROWS` = 3 (U1 2 + U2 1) · `override-open` 3 ปุ่ม · `/report` มี `report-row` 2 แถว (`data-unit` U1 · U2) · `/submit` และ `/telemetry` → `/login` |
| TC-G12-4 | สิทธิ์ `admin1` และ API ที่ห้าม | G12 · FR-02 · FR-12 · US-18 · V14 | Must | เตรียมเหมือน TC-G12-1 → `LOGIN(admin1)` → เปิด `/telemetry` · `/submit` · `/results` · `/report` → ใช้ cookie ของ `admin1` (request context ของหน้าเดียวกัน) เรียก `POST /api/batches` 1 ไฟล์ และ `POST /api/items/<id>/override` (`<id>` จากคำตอบ `201` ของ `SEED`) | `i2_s21000_t21000_04.jpg` · เหตุผล `"fixed total"` | `/telemetry` แสดง `telemetry-pending` และ `upstream-row` 2 แถว · ไม่มี `result-row` และไม่มีชื่อไฟล์ใบเสร็จในหน้า · `/submit` `/results` `/report` → `/login` · API ส่งชุด = `403` · API แก้ผล = `403` |
| TC-G12-5 | ภาพใบเสร็จเปิดได้เฉพาะผู้มีสิทธิ์ | FR-08 · G12 · US-20 · NFR-09 | Must | `RESET` → `SEED(staff1, _01)` → `WAITQ` → `LOGIN(staff1)` → `/results` อ่าน `src` ของภาพย่อในแถว → ขอ URL นั้นด้วย (ก) cookie `staff1` (ข) context ใหม่ที่ไม่ล็อกอิน (ค) cookie `staff2` (ง) cookie `admin1` | `i2_s21000_t21000_01.jpg` | (ก) `200` content-type `image/jpeg` · (ข) `401` หรือพากลับ `/login` · (ค) `403` · (ง) `403` |

### 4.3 การส่งชุด (G1 · G2 · G3 · FR-03)

ขั้นตอนร่วมของ 4.3: `RESET` → `LOGIN(staff1)` → `UP(ไฟล์ · ด่วน?)` → `/results` นับ `ROWS` · ชุดที่ถูกปฏิเสธต้องไม่เพิ่มแถวใด (atomic)

| รหัส | ชื่อ | อ้างอิง | ระดับ | ขั้นตอน | ข้อมูล | ผลที่คาด |
|---|---|---|---|---|---|---|
| TC-G1-1 | G1 ขอบล่าง 0 ไฟล์ | G1 · FR-03 · US-02 | Must | ขั้นตอนร่วม 4.3 โดยไม่แนบไฟล์แล้วคลิก `submit-send` | 0 ไฟล์ | `submit-error` มีข้อความ (ตอนสำรวจ: `ส่งได้ครั้งละ 1-30 ใบ`) · ถ้ามีคำขอไป API ต้องได้ `422` · `ROWS` = 0 |
| TC-G1-2 | G1 ขอบล่าง 1 ไฟล์ | G1 · FR-03 · US-02 | Should | ขั้นตอนร่วม 4.3 | `_01` | POST `201` · `submit-error` ว่าง · `ROWS` = 1 |
| TC-G1-3 | G1 ขอบล่าง 2 ไฟล์ | G1 · FR-03 · US-02 | Should | ขั้นตอนร่วม 4.3 | `_01` `_02` | POST `201` · `ROWS` = 2 |
| TC-G1-4 | G1 ขอบบน 29 ไฟล์ | G1 · FR-03 · US-02 | Should | ขั้นตอนร่วม 4.3 | `_01` … `_29` | POST `201` · `ROWS` = 29 |
| TC-G1-5 | G1 ขอบบน 30 ไฟล์ | G1 · FR-03 · US-02 · V7 | Must | ขั้นตอนร่วม 4.3 | `_01` … `_30` | POST `201` · `submit-error` ว่าง · `ROWS` = 30 · ทุกแถว `data-urgent="false"` |
| TC-G1-6 | G1 ขอบบน 31 ไฟล์ | G1 · FR-03 · US-02 · V7 | Must | ขั้นตอนร่วม 4.3 | `_01` … `_31` | POST `422` · `submit-error` มีข้อความ · `ROWS` = 0 |
| TC-G2-1 | G2 ขนาด 5,242,879 ไบต์ (PNG) | G2 · FR-03 · US-03 | Must | ขั้นตอนร่วม 4.3 | `_u5mb.png` (5,242,879) + `_ok.jpg` | POST `201` · `ROWS` = 2 · สถานะสุดท้ายทั้งคู่ `OK` (รับทั้ง PNG และ JPG) |
| TC-G2-2 | G2 ขนาด 5,242,880 ไบต์ (พอดี 5 MB) | G2 · FR-03 · US-03 · V7 | Must | ขั้นตอนร่วม 4.3 | `_5mb.png` (5,242,880) + `_ok.jpg` | POST `201` · `ROWS` = 2 |
| TC-G2-3 | G2 ขนาด 5,242,881 ไบต์ (เกิน 1 ไบต์) | G2 · FR-03 · US-03 · V7 | Must | ขั้นตอนร่วม 4.3 | `_o5mb.png` (5,242,881) + `_ok.jpg` | POST `422` · `submit-error` มีชื่อ `i2_s21000_t21000_o5mb.png` · `ROWS` = 0 (ไฟล์คู่ก็ไม่ถูกบันทึก) |
| TC-G2-4 | G2 ไฟล์ข้อความตั้งชื่อ `.jpg` | G2 · FR-03 · US-03 | Must | ขั้นตอนร่วม 4.3 | `fake.jpg` + `_ok.jpg` | POST `422` · `submit-error` มี `fake.jpg` · `ROWS` = 0 |
| TC-G2-5 | G2 ไฟล์ PDF | G2 · FR-03 · US-03 | Must | ขั้นตอนร่วม 4.3 | `receipt.pdf` + `_ok.jpg` | POST `422` · `submit-error` มี `receipt.pdf` · `ROWS` = 0 |
| TC-G3-1 | G3 ด่วน 4 ใบ | G3 · FR-03 · US-04 | Must | ขั้นตอนร่วม 4.3 ติ๊ก `submit-urgent` | `_u1` … `_u4` | POST `201` · `ROWS` = 4 · ทุกแถว `data-urgent="true"` |
| TC-G3-2 | G3 ด่วน 5 ใบ | G3 · FR-03 · US-04 · V8 | Must | ขั้นตอนร่วม 4.3 ติ๊ก `submit-urgent` | `_u1` … `_u5` | POST `201` · `ROWS` = 5 · ทุกแถว `data-urgent="true"` |
| TC-G3-3 | G3 ด่วน 6 ใบ | G3 · FR-03 · US-04 · V8 | Must | ขั้นตอนร่วม 4.3 ติ๊ก `submit-urgent` | `_u1` … `_u6` | POST `422` · `submit-error` มีข้อความ (ตอนสำรวจ: `ชุดด่วนส่งได้ไม่เกิน 5 ใบ`) · `ROWS` = 0 |

### 4.4 Outbox · ลำดับ G4 · ลองซ้ำ G5

| รหัส | ชื่อ | อ้างอิง | ระดับ | ขั้นตอน | ข้อมูล | ผลที่คาด |
|---|---|---|---|---|---|---|
| TC-Q-1 | Outbox บันทึก `QUEUED` เมื่อ Dispatcher หยุด | FR-04 · US-02 | Must | `RESET` → `PAUSE` → `LOGIN(staff1)` → `UP(3 ไฟล์)` → `/results` (หลังบันทึก: `RESUME`) | `_01` `_02` `_03` | POST `201` · `ROWS` = 3 · ทุกแถว `data-status="QUEUED"` · `data-seq=""` (ว่าง) · `data-attempts="0"` |
| TC-G4-1 | G4 ลำดับ 4 : 1 เมื่อมีปกติรอ | G4 · FR-04 · US-05 · V9 | Must | `RESET` → `PAUSE` → `SEED(staff1, ปกติ n01–n10)` → `SEED(staff1, ด่วน u01–u05)` → `SEED(staff1, ด่วน u06–u10)` → `RESUME` → `WAITQ` → บันทึก: `LOGIN(staff1)` → `/results` อ่าน `data-seq` `data-urgent` `data-item` ทั้ง 20 แถว เรียงตาม `data-seq` | `_n01`–`_n10` · `_u01`–`_u10` | `data-seq` = 1–20 ไม่ซ้ำ · รูปแบบ `data-urgent` ตามลำดับ = `UUUUNUUUUNUUNNNNNNNN` · seq 5 = `_n01` · seq 10 = `_n02` · seq 13–20 = `_n03`–`_n10` · ด่วนเรียง `_u01`…`_u10` · ไม่มีด่วนติดกันเกิน 4 ขณะมีปกติรอ (ด่วนติดกัน 3 → ใบถัดไปยังเป็นด่วน · ติดกัน 4 → ใบถัดไปเป็นปกติ) · ด่วนทั้ง 10 ใบ seq < seq ของ `_n03` · ทุกแถว `OK` |
| TC-G4-2 | G4 ไม่มีปกติรอ ด่วนติดกันกี่ใบก็ได้ | G4 · FR-04 · US-05 | Must | `RESET` → `PAUSE` → `SEED(staff1, ด่วน u01–u05)` → `SEED(staff1, ด่วน u06)` → `RESUME` → `WAITQ` → บันทึก: `LOGIN(staff1)` → `/results` | `_u01`–`_u06` | `data-seq` 1–6 เป็น `data-urgent="true"` ทั้งหมด เรียง `_u01`…`_u06` (ด่วนติดกัน 6 ใบ) |
| TC-G5-1 | G5 `fail2` และ `poison` ในชุดเดียว | G5 · FR-06 · FR-14 · US-13 · V10 | Must | `RESET` → `LOGIN(staff1)` → `UP(3 ไฟล์)` → `FINAL(3)` | `_01` · `_fail2` · `_poison` | `_01` `OK` `data-attempts="1"` · `_fail2` `OK` `data-attempts="3"` · `_poison` `ERROR` `data-attempts="3"` `data-original-status="ERROR"` · ไม่มีแถวใด `data-attempts` > 3 |
| TC-G5-2 | ส่งไฟล์ที่ `ERROR` ใหม่เป็นรายการใหม่ | G5 · FR-06 · US-13 | Must | `RESET` → `SEED(staff1, _poison)` → `WAITQ` (ได้ `ERROR`) → บันทึก: `LOGIN(staff1)` → `UP(_poison)` → `FINAL(2)` | `i2_s21000_t21000_poison.jpg` | POST `201` (ไม่ถูกปฏิเสธเพราะชื่อซ้ำ) · `ROWS` = 2 ที่ `data-item` เดียวกัน · `data-request-id` และ `data-seq` ต่างกัน · แถวใหม่อยู่บน |
| TC-G5-3 | unit: ล้ม 1 ครั้งแล้วครั้งที่ 2 สำเร็จ | G5 · FR-06 · US-13 | Must | unit test ของ Dispatcher: สตับ NGINX ตอบ `500` ครั้งที่ 1 · `200` คำตอบถูกครั้งที่ 2 → รัน `npm test -- -t TC-G5-3` | `i2_s21000_t21000_01.jpg` | สถานะ `OK` · `attempts = 2` · `dispatch_seq` คงค่าเดิมหลังลองซ้ำ |
| TC-G5-4 | unit: คำตอบจบที่ **59 วินาที** | G5 · FR-06 | Must | unit test + นาฬิกาจำลอง: สตับตอบ HTTP 200 คำตอบถูกเมื่อเวลาจำลองครบ **59,000 ms** | `_01` | รับผล · สถานะ `OK` · `attempts = 1` · ไม่ยกเลิกคำขอ |
| TC-G5-5 | unit: คำตอบจบที่ **60 วินาที** พอดี | G5 · FR-06 | Must | เหมือน TC-G5-4 ที่ **60,000 ms** | `_01` | รับผล · สถานะ `OK` · `attempts = 1` (60 วินาทียังไม่ "เกิน") |
| TC-G5-6 | unit: คำตอบจบที่ **61 วินาที** | G5 · FR-06 | Must | เหมือน TC-G5-4 ที่ **61,000 ms** ในครั้งที่ 1 · ครั้งที่ 2 สตับตอบทันที | `_01` | ครั้งที่ 1 ถูกยกเลิกและนับไม่สำเร็จ · ลองครั้งที่ 2 → `OK` `attempts = 2` · (ถ้าสตับช้า 61,000 ms ทุกครั้ง → `ERROR` `attempts = 3`) |
| TC-G5-7 | E2E: mock หน่วง 59 วินาที | G5 · FR-06 · FR-14 | Should | เตรียม: ตั้ง `MOCK_DELAY_MS=59000` ใน `.env` → `docker compose up -d --force-recreate mock-ai-0 mock-ai-1` → `RESET` → `SEED(staff1, _01)` → `WAITQ` (≈ 60 วินาที) · บันทึก: `LOGIN(staff1)` → `/results` · คืนค่า: `MOCK_DELAY_MS=200` แล้ว recreate อีกครั้ง | `_01` | `data-status="OK"` · `data-attempts="1"` |
| TC-G5-8 | E2E: mock หน่วง 61 วินาที | G5 · FR-06 · FR-14 | Should | เหมือน TC-G5-7 ด้วย `MOCK_DELAY_MS=61000` · `WAITQ` เพดาน 240 วินาที (3 ครั้ง × ≈ 60 วินาที) | `_01` | `data-status="ERROR"` · `data-attempts="3"` (ทุกครั้งเกิน 60 วินาที) · หมายเหตุ: จุด 60 วินาทีพอดีทดสอบด้วย TC-G5-5 เท่านั้น เพราะเวลาเครือข่ายทำให้ E2E ที่ 60,000 ms ไม่แน่นอน |

### 4.5 เพดานคิว G6 (เตรียมคิวผ่าน API ก่อนบันทึก)

ขั้นเตรียมร่วมของ 4.5: `RESET` → `PAUSE` → `SEED(staff1, _q001 …)` เป็นชุดปกติละ 30 ใบ จนได้ P ตามคอลัมน์ข้อมูล (เช่น P = 200 = 30 × 6 + 20) · ขั้นบันทึก: `LOGIN(staff1)` → `UP(ชุดปกติ)` → `/results` นับ `ROWS` · หลังบันทึก `RESUME`

| รหัส | ชื่อ | อ้างอิง | ระดับ | ขั้นตอน | ข้อมูล | ผลที่คาด |
|---|---|---|---|---|---|---|
| TC-G6-1 | G6 P + n = 199 | G6 · FR-03 · US-06 | Must | ขั้นร่วม 4.5 | P = 198 · n = 1 (`_p01`) | POST `201` · `ROWS` = 199 |
| TC-G6-2 | G6 P + n = 200 | G6 · FR-03 · US-06 · V11 | Must | ขั้นร่วม 4.5 | P = 199 · n = 1 (`_p01`) | POST `201` · `ROWS` = 200 |
| TC-G6-3 | G6 P + n = 201 | G6 · FR-03 · US-06 · V11 | Must | ขั้นร่วม 4.5 | P = 200 · n = 1 (`_p01`) | POST `429` · header `Retry-After: 60` · `submit-error` มีข้อความ · `ROWS` = 200 (ไม่เพิ่ม) |
| TC-G6-4 | G6 Retry-After ที่ P + n = 207 | G6 · FR-03 · US-06 | Must | ขั้นร่วม 4.5 | P = 200 · n = **7** (`_p01`–`_p07`) | POST `429` · `Retry-After: 60` (max(60, ⌈7 ÷ 8⌉ × 60)) · `ROWS` = 200 |
| TC-G6-5 | G6 Retry-After ที่ P + n = 208 | G6 · FR-03 · US-06 | Must | ขั้นร่วม 4.5 | P = 200 · n = **8** (`_p01`–`_p08`) | POST `429` · `Retry-After: 60` (⌈8 ÷ 8⌉ × 60) · `ROWS` = 200 |
| TC-G6-6 | G6 Retry-After ที่ P + n = 209 | G6 · FR-03 · US-06 | Must | ขั้นร่วม 4.5 | P = 200 · n = **9** (`_p01`–`_p09`) | POST `429` · `Retry-After: 120` (⌈9 ÷ 8⌉ × 60) · `ROWS` = 200 |
| TC-G6-7 | G6 ชุดด่วนไม่ถูกนับและไม่ถูกปฏิเสธ | G6 · G3 · FR-03 · FR-12 · US-06 · V11 | Must | ขั้นร่วม 4.5 แต่ `UP` ติ๊ก `submit-urgent` → แล้ว `LOGIN(admin1)` (context ที่ 2) เปิด `/telemetry` | P = 200 · ด่วน 5 ใบ `_u1`–`_u5` | POST `201` · `ROWS` = 205 · แถวใหม่ 5 แถว `data-urgent="true"` · `telemetry-pending` = `200` (ไม่นับใบด่วน) |

### 4.6 การแก้ผล G8 (FR-09)

ขั้นเตรียมร่วมของ 4.6: `RESET` → `SEED(staff1, i2_s500000_t500000_a.jpg)` → `WAITQ` (ได้ `WARN`) · ขั้นบันทึก: `LOGIN(reviewer1)` → `/results` → คลิก `override-open` ของแถว → `override-status` = `OK` → พิมพ์ `override-reason` → `override-submit`

| รหัส | ชื่อ | อ้างอิง | ระดับ | ขั้นตอน | ข้อมูล | ผลที่คาด |
|---|---|---|---|---|---|---|
| TC-G8-1 | G8 เหตุผล 9 ตัวอักษร | G8 · FR-09 · US-15 · V12 | Must | ขั้นร่วม 4.6 | `"  fix total  "` (9 หลังตัดช่องว่าง) | `override-error` มีข้อความ (ตอนสำรวจ: `เหตุผลต้องยาวอย่างน้อย 10 ตัวอักษร`) · แถวคง `data-status="WARN"` · `data-original-status="WARN"` |
| TC-G8-2 | G8 เหตุผล 10 ตัวอักษร | G8 · FR-09 · US-15 · V12 | Must | ขั้นร่วม 4.6 → (หลังบันทึก ตรวจเสริมในฐานข้อมูล: `docker compose exec db psql` อ่าน `item_overrides` ของรายการนี้) | `" fix totals "` (10 หลังตัดช่องว่าง) | ไม่มี `override-error` · `data-status="OK"` · `data-original-status="WARN"` · ตรวจเสริม: 1 แถวใน `item_overrides` มี `prev_status=WARN` `new_status=OK` `reason="fix totals"` · `overridden_by` = id ของ `reviewer1` · `created_at` ไม่ว่าง |
| TC-G8-3 | G8 เหตุผล 11 ตัวอักษร | G8 · FR-09 · US-15 · V12 | Must | ขั้นร่วม 4.6 | `"fixed total"` (11) | ไม่มี `override-error` · `data-status="OK"` · `data-original-status="WARN"` |
| TC-G8-4 | G8 เหตุผลภาษาไทยสั้น `แก้แล้ว` | G8 · FR-09 · US-15 | Should | ขั้นร่วม 4.6 | `"แก้แล้ว"` (7 code point) | `override-error` มีข้อความ · คง `data-status="WARN"` |
| TC-G8-5 | G8 นับ code point ภาษาไทย 10 ตัว | G8 · FR-09 · US-15 | Should | ขั้นร่วม 4.6 | `"ยอดอ่านผิด"` (10 code point · 8 grapheme) | ไม่มี `override-error` · `data-status="OK"` · `data-original-status="WARN"` (นับสระ/วรรณยุกต์เป็น 1 ตัว) |
| TC-G8-6 | G8 ผู้ไม่ใช่ผู้ตรวจทานแก้ผลไม่ได้ | G8 · G12 · FR-02 · FR-09 · US-15 · V14 | Must | เตรียมร่วม 4.6 → บันทึก: `LOGIN(staff1)` → `/results` นับ `override-open` → ด้วย cookie `staff1` เรียก `POST /api/items/<id>/override` (`<id>` จากคำตอบ `201` ของ `SEED`) → ทำซ้ำด้วย `staff2` และ `admin1` → `LOGIN(reviewer1)` ดูแถว | `{"status":"OK","reason":"fixed total"}` | `override-open` = 0 ปุ่มสำหรับ `staff1` · API: `staff1` `403` · `staff2` `403` · `admin1` `403` · แถวยัง `data-status="WARN"` |

### 4.7 รายงาน G9 · G10 · G11 (FR-10 · FR-11)

ขั้นเตรียมร่วมของ 4.7: `RESET` → `SEED(staff1, …)` ตามคอลัมน์ข้อมูล (ชุดละ ≤ 30 ใบ) → `WAITQ` · ขั้นบันทึก: `LOGIN(reviewer1)` → `/report` อ่าน `report-row` ที่ `data-unit="U1"`

| รหัส | ชื่อ | อ้างอิง | ระดับ | ขั้นตอน | ข้อมูล | ผลที่คาด |
|---|---|---|---|---|---|---|
| TC-RPT-1 | รายงานเปิดมาเป็นวันนี้ แผนกละ 1 แถว | FR-10 · G9 · US-16 | Must | ขั้นร่วม 4.7 + `SEED(staff2, _03)` | U1 `_01` `_02` · U2 `_03` | `report-date` value = วันนี้ตาม Asia/Bangkok (คำนวณในสคริปต์ด้วย `Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok'})`) · `report-row` 2 แถว `data-unit` U1 และ U2 · U1 `data-total="2"` `data-n-ok="2"` · U2 `data-total="1"` |
| TC-G9-1 | G9 ตัวหาร 0 → `NA` | G9 · G10 · FR-10 · US-16 · V13 | Must | ขั้นร่วม 4.7 | 1 INVALID `i2_s21000_t0.jpg` + 1 ERROR `_poison` | `data-ok-rate="NA"` · `data-alert="none"` · `data-total="2"` · `data-n-invalid="1"` · `data-n-error="1"` |
| TC-G9-2 | G9 ตัวหาร 1 → `100.0` | G9 · FR-10 · US-16 | Must | ขั้นร่วม 4.7 | ข้อมูล TC-G9-1 + 1 OK `_k001` | `data-ok-rate="100.0"` · `data-alert="none"` · `data-total="3"` |
| TC-G9-3 | G9 ตัวหาร 2 → `50.0` | G9 · G10 · FR-10 · US-16 | Must | ขั้นร่วม 4.7 | ข้อมูล TC-G9-2 + 1 WARN `_w01` | `data-ok-rate="50.0"` · `data-alert="red"` · `data-total="4"` · `data-n-warn="1"` |
| TC-G9-4 | unit: การปัด 79.94 · 79.95 · 79.96 | G9 · FR-10 | Must | unit test ของฟังก์ชันคิด `ok_rate` (เทียบด้วยจำนวนเต็ม × 10) → `npm test -- -t TC-G9-4` | ตัวหาร 10,000: OK 7,994 · 7,995 · 7,996 ที่เหลือ WARN | `79.9` · `80.0` · `80.0` |
| TC-G10-1 | G10 อัตรา 79.9 → แดง | G10 · G9 · FR-10 · US-16 · V13 | Must | ขั้นร่วม 4.7 (134 ใบ = 5 ชุด) | OK 107 (`_k001`–`_k107`) · WARN 27 (`_w01`–`_w27`) | `data-ok-rate="79.9"` (107 ÷ 134 = 79.85 → 79.9) · `data-alert="red"` · `data-total="134"` |
| TC-G10-2 | G10 อัตรา 80.0 → ไม่แดง | G10 · G9 · FR-10 · US-16 · V13 | Must | ขั้นร่วม 4.7 | OK 4 · WARN 1 | `data-ok-rate="80.0"` · `data-alert="none"` · `data-total="5"` |
| TC-G10-3 | G10 อัตรา 80.1 → ไม่แดง | G10 · G9 · FR-10 · US-16 · V13 | Must | ขั้นร่วม 4.7 (136 ใบ = 5 ชุด) | OK 109 · WARN 27 | `data-ok-rate="80.1"` (109 ÷ 136 = 80.15 → 80.1) · `data-alert="none"` · `data-total="136"` |
| TC-G10-4 | ไม่นับ INVALID และเปลี่ยนตามการแก้ผล | G9 · G10 · G8 · FR-09 · FR-10 · US-15 · US-16 · V13 | Must | ขั้นร่วม 4.7 → `/report` → `/results` แก้ `_k001` จาก `OK` เป็น `WARN` (เหตุผล `" fix totals "`) → `/report` | OK 4 (`_k001`–`_k004`) · WARN 1 · INVALID 1 | ก่อนแก้: `80.0` / `none` · `data-n-invalid="1"` · `data-total="6"` · หลังแก้: `data-ok-rate="60.0"` · `data-alert="red"` · `data-n-ok="3"` `data-n-warn="2"` · `data-total="6"` |
| TC-G11-1 | G11 CSV ตรง `report-row` | G11 · FR-11 · US-17 · V13 | Must | ขั้นร่วม 4.7 + `SEED(staff2, _k050)` → `/report` → คลิก `report-export-csv` (`page.waitForEvent('download')`) → อ่านไฟล์ | U1: OK 4 · WARN 1 · INVALID 1 · U2: OK 1 | ชื่อไฟล์ `receiptrush-report-<YYYY-MM-DD>.csv` · บรรทัดแรก `date,unit,total,ok,warn,alert,invalid,error,ok_rate` ตรงตัว · 2 บรรทัดข้อมูล: `<วันนี้>,U1,6,4,1,0,1,0,80.0` และ `<วันนี้>,U2,1,1,0,0,0,0,100.0` · ทุกช่องตรง `data-*` ของ `report-row` และ `total` = ok + warn + alert + invalid + error |

### 4.8 หน้าผล · Telemetry · กระจายงาน · Failover (FR-08 · FR-12 · US-19)

| รหัส | ชื่อ | อ้างอิง | ระดับ | ขั้นตอน | ข้อมูล | ผลที่คาด |
|---|---|---|---|---|---|---|
| TC-RES-1 | `result-row` มี `data-*` ครบ 9 ตัว | FR-08 · FR-04 · FR-05 · US-14 | Must | `RESET` → `LOGIN(staff1)` → `UP(3 ไฟล์)` → `FINAL(3)` | `_01` · `i2_s500000_t500000_a.jpg` · `i0_s0_t21000.jpg` | ทุกแถวมี `data-item` (= ชื่อไฟล์) · `data-unit="U1"` · `data-urgent="false"` · `data-status` = `data-original-status` (OK · WARN · ALERT) · `data-seq` ∈ {1, 2, 3} ไม่ซ้ำ (เริ่มที่ 1 หลัง reset) · `data-attempts="1"` · `data-upstream` ตรงรูปแบบ `<ip>:8001` หรือ `<ip>:8002` (อาจเป็นรายการคั่นด้วย `, ` เมื่อ NGINX failover) · `data-request-id` ตรง `^[0-9a-f]{32}$` |
| TC-RES-2 | 300 แถวในหน้าเดียว รายการใหม่อยู่บน | FR-08 · US-14 · NFR-07 | Must | `RESET` → `SEED(staff1, _r001–_r180 เป็น 6 ชุด)` → `SEED(staff2, _r181–_r300 เป็น 4 ชุด)` → `WAITQ` → บันทึก: `LOGIN(reviewer1)` → `/results` | `_r001` … `_r300` | `ROWS` = 300 โดยไม่เปลี่ยน URL และไม่มีพารามิเตอร์หน้า · แถวแรก `data-item="i2_s21000_t21000_r300.jpg"` · แถวสุดท้าย `_r001` · มีทั้ง `data-unit` U1 (180) และ U2 (120) · `override-open` 300 ปุ่ม |
| TC-RES-3 | สถานะที่มีปัญหามีสีต่างจาก OK | FR-08 · US-14 | Should | `RESET` → `SEED(staff1, 5 ไฟล์)` → `WAITQ` → บันทึก: `LOGIN(reviewer1)` → `/results` อ่าน computed `background-color` ของแถวแต่ละสถานะ | `_01` (OK) · `i2_s500000_t500000_a` (WARN) · `i0_s0_t21000` (ALERT) · `i2_s21000_t0` (INVALID) · `_poison` (ERROR) | สีของแถว `data-status` WARN · ALERT · INVALID · ERROR ต่างจากสีของแถว OK ทั้ง 4 ค่า |
| TC-TEL-1 | `telemetry-pending` นับเฉพาะใบปกติ | FR-12 · G6 · US-18 | Must | `RESET` → `PAUSE` → `SEED(staff1, ปกติ 3)` → `SEED(staff1, ด่วน 2)` → บันทึก: `LOGIN(admin1)` → `/telemetry` (หลังบันทึก `RESUME`) | ปกติ `_01`–`_03` · ด่วน `_u1` `_u2` | `telemetry-pending` = `3` · `upstream-row` 2 แถว แต่ละแถวมี `data-upstream` · `data-state` · `data-count="0"` · ไม่มี `result-row` และไม่มีชื่อไฟล์ใบเสร็จในหน้า |
| TC-LB-1 | กระจายงาน 2 upstream และล็อก NGINX | FR-12 · FR-04 · US-19 · V15 · NFR-10 | Must | `RESET` → จดจำนวนบรรทัดของ `hw/app/logs/nginx_access.log` (N0) → บันทึก: `LOGIN(staff1)` → `UP(30 ไฟล์)` → `FINAL(30)` → `LOGIN(admin1)` (context ที่ 2) → `/telemetry` → (terminal) อ่านบรรทัดหลัง N0 | `_lb01` … `_lb30` | `upstream-row` 2 แถว · `data-count` > 0 ทั้งคู่ · ผลรวม `data-count` = 30 · ล็อกบรรทัดใหม่มี upstream 2 ที่อยู่ (พอร์ต 8001 และ 8002) · ทุกบรรทัดลงท้ายด้วย `hw-3b-x8wala` · `data-request-id` ทั้ง 30 ค่าพบในล็อก 1 : 1 |
| TC-FO-1 | Failover เมื่อหยุด `mock-ai-1` | FR-12 · FR-06 · US-19 · V16 · NFR-04 | Must | (รันเป็นข้อสุดท้าย) `RESET` → `docker compose stop mock-ai-1` → รอ 10 วินาที → บันทึก: `LOGIN(staff1)` → `UP(20 ไฟล์)` → `FINAL(20)` → `LOGIN(admin1)` → `/telemetry` · คืนค่า: `docker compose start mock-ai-1` แล้วรอ 30 วินาที (`fail_timeout`) | `_fo01` … `_fo20` | ครบ 20 แถว ไม่มี `data-status="ERROR"` (ทุกแถว `OK`) · `data-upstream` ของทุกแถว **ลงท้ายด้วย** `:8001` (อาจเป็นรายการ 2 ค่า เช่น `<ip>:8002, <ip>:8001` ตาม `EXPLORATION.md` · ห้ามเทียบเท่ากับค่าเดียว) · `upstream-row` ที่ `data-upstream` ลงท้าย `:8002` มี `data-state="down"` · แถว `:8001` `data-state="up"` `data-count="20"` |
| TC-PERF-1 | ชุด 30 ใบได้สถานะสุดท้ายภายใน 60 วินาที | NFR-07 · FR-04 · US-02 | Must | `RESET` → `LOGIN(staff1)` → `UP(30 ไฟล์)` จดเวลาที่ได้ `201` (t0) → `FINAL(30)` ด้วย timeout 60 วินาที จดเวลาที่ครบ (t1) | `_01` … `_30` (`MOCK_DELAY_MS=200`) | t1 − t0 ≤ **60 วินาที** · ทั้ง 30 แถว `OK` · (จากการสำรวจคาด < 10 วินาที จึงอยู่ในเพดาน GIF) |

### 4.9 ระบบ · build-stamp · ความปลอดภัย

| รหัส | ชื่อ | อ้างอิง | ระดับ | ขั้นตอน | ข้อมูล | ผลที่คาด |
|---|---|---|---|---|---|---|
| TC-BS-1 | `build-stamp` ทุกหน้า | FR-13 · US-01 · US-18 | Must | `RESET` → เปิด `/login` → `LOGIN(staff1)` ดู `/submit` `/results` → `LOGIN(reviewer1)` ดู `/report` → `LOGIN(admin1)` ดู `/telemetry` · เทียบกับ `git rev-parse --short HEAD` | — | ทุกหน้ามี `build-stamp` · `data-student-tag="hw-3b-x8wala"` · `data-ai-mode="mock"` · `data-commit` = ผลของ `git rev-parse --short HEAD` (7 ตัวฐาน 16) · `data-server-utc` เป็นเวลา ISO 8601 UTC ห่างเวลาเครื่องทดสอบไม่เกิน 120 วินาที |
| TC-ENV-1 | เปิดระบบและ health | FR-14 · FR-15 · NFR-07 | Must | terminal: `cd hw/app && cp .env.example .env && docker compose up -d --build` → วนเรียก `GET /api/health` จดเวลา → `docker compose ps --services` → `grep -E '^(AI_MODE&#124;BUG_MODE)=' .env` (อ่าน 2 บรรทัด `AI_MODE` และ `BUG_MODE`) (GIF บันทึกเฉพาะช่วงตรวจหลังระบบขึ้น) | `.env.example` | `GET /api/health` = `200` `{"status":"ok"}` ภายใน **600 วินาที** · service ครบ 5 ชื่อ `web` `db` `nginx` `mock-ai-0` `mock-ai-1` · `.env` มี `AI_MODE=mock` และ `BUG_MODE=0` |
| TC-ENV-2 | Test API ต้องมี `X-Test-Key` | FR-14 · NFR-08 | Should | terminal: `POST /api/test/reset` ไม่มี header → มี header ค่าผิด `wrong` → มี `X-Test-Key: $TEST_KEY` | — | `403` · `403` · `200` |
| TC-SEC-1 | NGINX ตรวจ Bearer | FR-04 · NFR-08 · US-20 | Must | terminal: `docker compose exec web node -e "fetch('http://nginx:8080/v1/models',{headers:H}).then(r=>console.log(r.status))"` 3 แบบ: ไม่มี `Authorization` · `Bearer wrong` · `Bearer $AI_API_KEY` (อ่านจาก `.env` ใน container) | — | `401` · `401` · `200` · ล็อก NGINX ของ 2 คำขอแรกมีช่อง upstream ว่าง (`-`) คือไม่ถูกส่งต่อ |

### 4.10 ตัวแปลงคำตอบ (unit) และไฟล์ผลระยะ M

| รหัส | ชื่อ | อ้างอิง | ระดับ | ขั้นตอน | ข้อมูล | ผลที่คาด |
|---|---|---|---|---|---|---|
| TC-AMT-1 | แปลงยอดเงินเป็นจำนวนเต็ม | FR-05 · US-07 | Must | unit test `norm` → `npm test -- -t TC-AMT-1` | `"60.000"` · `"Rp 1,346,000"` · `"21000"` · `60000` · `"Rp"` · `""` · `null` | 60000 · 1346000 · 21000 · 60000 · `null` · `null` · `null` |
| TC-PARSE-4 | คำตอบถูกตัดเพราะถึง `max_tokens` | FR-05 · FR-06 · G5 · US-07 | Must | unit test ตัวแปลง + Dispatcher (สตับตอบ `finish_reason="length"` ทุกครั้ง) → `npm test -- -t TC-PARSE-4` | `{"items": [{"name":"A","qty":"1","price":"10.000"}], "total": "10.0` | `answer` = `null` · นับเป็นความล้มเหลว · ครบ 3 ครั้ง → `ERROR` `attempts = 3` |
| TC-CONF-1 | `conf_pct` จาก logprobs ของค่า `total` | FR-05 · US-07 | Should | unit test → `npm test -- -t TC-CONF-1` | token ของค่า `total` logprob −0.1054 และ −0.0001 · token อื่น logprob −5 (ต้องไม่ถูกนับ) | `conf_pct` = 89 (⌊exp(−0.1055) × 100⌋) |
| TC-M-1 | `train-config.json` และ `split.json` ตามค่าประจำข้อ | FR-16 · NFR-06 · US-22 | Should | **รันหลังระยะ M** จากไฟล์ที่ commit แล้ว: `git show HEAD:results/train/train-config.json` และ `HEAD:results/train/split.json` → ตรวจด้วย `python3 -I` สคริปต์ `test/e2e/check_m.py` | ไฟล์ใน commit ล่าสุดของ branch ที่ส่ง | `seed` = `1507384246` · `tag` = `hw-3b-x8wala` · `method` ∈ {`lora`, `qlora`} · `image_size` เป็นจำนวนเต็ม · `selected_checkpoint` ไม่ว่าง · `split.json` `train` 800 รายการ `val` 100 รายการ · `id` ไม่ซ้ำ · `sha256` 64 ตัวฐาน 16 |
| TC-M-2 | `model-card.json` และเวลาเทรน | FR-16 · NFR-06 · US-22 | Should | **รันหลังระยะ M** เหมือน TC-M-1 กับ `HEAD:results/train/model-card.json` และ `train-log.csv` | ไฟล์ใน commit ล่าสุด | `tag` = `hw-3b-x8wala` · `train_seconds` ≤ 3600 · `files` ทุกตัวมี `name` · `sha256` (64 ตัว) · `bytes` > 0 · `train-log.csv` มีอย่างน้อย 1 บรรทัดข้อมูลต่อ step |

## 5. ตาราง Traceability

### 5.1 FR → Test Case (16/16)

| FR | Test Case |
|---|---|
| FR-01 | TC-AUTH-1 · TC-AUTH-2 |
| FR-02 | TC-G12-1 · TC-G12-2 · TC-G12-3 · TC-G12-4 · TC-G8-6 |
| FR-03 | TC-G1-1–6 · TC-G2-1–5 · TC-G3-1–3 · TC-G6-1–7 |
| FR-04 | TC-Q-1 · TC-G4-1 · TC-G4-2 · TC-RES-1 · TC-LB-1 · TC-PERF-1 · TC-SEC-1 |
| FR-05 | TC-R1-1 · TC-R4-1 · TC-AMT-1 · TC-PARSE-4 · TC-CONF-1 · TC-RES-1 |
| FR-06 | TC-G5-1 · TC-G5-2 · TC-G5-3 · TC-G5-4 · TC-G5-5 · TC-G5-6 · TC-G5-7 · TC-G5-8 · TC-PARSE-4 · TC-FO-1 |
| FR-07 | TC-R1-1–3 · TC-R2-1–6 · TC-R3-1–3 · TC-R4-1–3 · TC-PRI-1 · TC-PRI-2 · TC-MOCK-1 |
| FR-08 | TC-RES-1 · TC-RES-2 · TC-RES-3 · TC-G12-1 · TC-G12-5 |
| FR-09 | TC-G8-1–6 · TC-G10-4 |
| FR-10 | TC-RPT-1 · TC-G9-1–4 · TC-G10-1–4 |
| FR-11 | TC-G11-1 |
| FR-12 | TC-TEL-1 · TC-LB-1 · TC-FO-1 · TC-G6-7 · TC-G12-4 |
| FR-13 | TC-BS-1 |
| FR-14 | TC-ENV-1 · TC-ENV-2 · TC-MOCK-1 · TC-MOCK-2 · TC-G5-1 |
| FR-15 | TC-ENV-1 (`BUG_MODE=0`) · ชุดตรวจ BUG_MODE ในระยะ D5 = TC-R1-1–TC-PRI-2 · TC-G3-1–3 · TC-G4-1–2 · TC-G5-1–8 · TC-G6-1–7 |
| FR-16 | TC-M-1 · TC-M-2 |

### 5.2 BR → Test Case (16/16)

| BR | ค่าขอบ | Test Case |
|---|---|---|
| G1 | 0 · 1 · 2 · 29 · 30 · 31 | TC-G1-1 · TC-G1-2 · TC-G1-3 · TC-G1-4 · TC-G1-5 · TC-G1-6 |
| G2 | 5,242,879 · 5,242,880 · 5,242,881 · ข้อความ · PDF | TC-G2-1 · TC-G2-2 · TC-G2-3 · TC-G2-4 · TC-G2-5 |
| G3 | 4 · 5 · 6 | TC-G3-1 · TC-G3-2 · TC-G3-3 · TC-G6-7 |
| G4 | ติดกัน 3 · 4 (มีปกติรอ) · ไม่มีปกติรอ | TC-G4-1 · TC-G4-2 |
| G5 | ครั้ง: ล้ม 1 · ล้ม 2 · ล้ม 3 · เวลา 59 · 60 · 61 วินาที | TC-G5-3 · TC-G5-1 · TC-G5-2 · TC-G5-4 · TC-G5-5 · TC-G5-6 · TC-G5-7 · TC-G5-8 · TC-PARSE-4 |
| G6 | P + n 199 · 200 · 201 · 207 · 208 · 209 · ด่วน | TC-G6-1 · TC-G6-2 · TC-G6-3 · TC-G6-4 · TC-G6-5 · TC-G6-6 · TC-G6-7 · TC-TEL-1 |
| G7 | R1+R2+R3 · R3+R4 | TC-PRI-1 · TC-PRI-2 · TC-R3-1 |
| G8 | 9 · 10 · 11 · ไทย 7 · ไทย 10 · สิทธิ์ | TC-G8-1 · TC-G8-2 · TC-G8-3 · TC-G8-4 · TC-G8-5 · TC-G8-6 · TC-G10-4 |
| G9 | ตัวหาร 0 · 1 · 2 · ปัด 79.94 · 79.95 · 79.96 · วันนี้ | TC-G9-1 · TC-G9-2 · TC-G9-3 · TC-G9-4 · TC-RPT-1 · TC-G10-4 |
| G10 | 79.9 · 80.0 · 80.1 · หลังแก้ผล | TC-G10-1 · TC-G10-2 · TC-G10-3 · TC-G10-4 · TC-G9-3 |
| G11 | 9 คอลัมน์ · ตัวเลขตรง | TC-G11-1 |
| G12 | 4 บัญชี × 4 หน้า · API | TC-G12-1 · TC-G12-2 · TC-G12-3 · TC-G12-4 · TC-G12-5 · TC-G8-6 |
| R1 | 499,999 · 500,000 · 500,001 | TC-R1-1 · TC-R1-2 · TC-R1-3 · TC-MOCK-2 |
| R2 | ต่าง 999 · 1,000 · 1,001 (ขาดและเกิน) | TC-R2-1 · TC-R2-2 · TC-R2-3 · TC-R2-4 · TC-R2-5 · TC-R2-6 |
| R3 | I 0 · 1 · 2 | TC-R3-1 · TC-R3-2 · TC-R3-3 |
| R4 | T `null` · 1 · 2 | TC-R4-1 · TC-R4-2 · TC-R4-3 |

### 5.3 User Story ระดับ Must → Test Case (20/20)

| US | Test Case |
|---|---|
| US-01 | TC-AUTH-1 · TC-AUTH-2 · TC-G12-1 · TC-G12-2 · TC-BS-1 |
| US-02 | TC-G1-1–6 · TC-Q-1 · TC-PERF-1 |
| US-03 | TC-G2-1–5 |
| US-04 | TC-G3-1–3 |
| US-05 | TC-G4-1 · TC-G4-2 |
| US-06 | TC-G6-1–7 |
| US-07 | TC-AMT-1 · TC-PARSE-4 · TC-CONF-1 · TC-MOCK-1 |
| US-08 | TC-R1-1 · TC-R1-2 · TC-R1-3 |
| US-09 | TC-R2-1–6 |
| US-10 | TC-R3-1 · TC-R3-2 · TC-R3-3 |
| US-11 | TC-R4-1 · TC-R4-2 · TC-R4-3 |
| US-12 | TC-PRI-1 · TC-PRI-2 |
| US-13 | TC-G5-1 · TC-G5-2 · TC-G5-3 |
| US-14 | TC-RES-1 · TC-RES-2 · TC-RES-3 · TC-G12-3 |
| US-15 | TC-G8-1–6 · TC-G10-4 |
| US-16 | TC-RPT-1 · TC-G9-1–3 · TC-G10-1–4 |
| US-17 | TC-G11-1 |
| US-18 | TC-G12-4 · TC-TEL-1 · TC-BS-1 |
| US-19 | TC-LB-1 · TC-FO-1 |
| US-20 | TC-SEC-1 · TC-G12-5 |

User Story ระดับ Should: US-22 → TC-M-1 · TC-M-2 (เฉพาะส่วนที่ตรวจจากไฟล์ได้) · US-21 (TTFT · ความเร็ว · error rate) วัดในระยะ C ด้วย Serving benchmark บน GPU จริง ไม่อยู่ในแผนโหมดจำลองนี้

## 6. Entry และ Exit Criteria

**Entry:** TC-ENV-1 ผ่าน · fixture ครบตามหัวข้อ 3 (ตรวจขนาด G2 ด้วย `stat -c %s` ได้ 5,242,879 · 5,242,880 · 5,242,881 พอดี) · `.env` เป็น `AI_MODE=mock` `BUG_MODE=0` `MOCK_DELAY_MS=200`

**Exit (ต้องผ่านทุกข้อ):**

| ข้อ | เงื่อนไข | ค่าเกณฑ์ |
|---|---|---|
| X1 | Test Case ระดับ **Must** ที่ผ่าน (BUG_MODE=0) | **100%** (77 / 77) |
| X2 | Test Case ระดับ **Should** ที่ผ่าน | **≥ 90%** (≥ 12 / 13) · ข้อที่ไม่ผ่านจัดสาเหตุเป็น เว็บผิด / แผนผิด / สคริปต์ผิด ครบทุกข้อ |
| X3 | ข้อบกพร่องรุนแรงสูง (ผิดกติกา R1–R4 · G1–G12 หรือรั่วสิทธิ์) ที่ยังเปิด | **0** ข้อ · รุนแรงปานกลางที่เปิด ≤ **2** ข้อ และมีวิธีเลี่ยง |
| X4 | เวลาประมวลผลชุด 30 ใบ (TC-PERF-1) | ≤ **60 วินาที** · health ขึ้นภายใน ≤ **600 วินาที** (TC-ENV-1) |
| X5 | ความเสถียร: รันชุดเต็ม 2 รอบติดกัน | ผลตรงกัน **100%** (flaky = 0 ข้อ) |
| X6 | หลักฐาน D4 | GIF ครบ **90 / 90** ข้อ · แต่ละไฟล์ ≤ **20 วินาที** และ ≤ **3 MB** |
| X7 | Traceability | FR **16/16** · BR **16/16** · US Must **20/20** มี Test Case ≥ 1 ข้อที่ผ่าน |

## 7. ตารางนับ (นับจากแถว `| TC-` ในหัวข้อ 4)

| กลุ่ม | ทั้งหมด | Must | Should |
|---|---:|---:|---:|
| 4.1 ขั้นต่ำโจทย์ + Mock | 19 | 18 | 1 |
| 4.2 ยืนยันตัวตนและสิทธิ์ | 7 | 7 | 0 |
| 4.3 ส่งชุด G1 · G2 · G3 | 14 | 11 | 3 |
| 4.4 Outbox · G4 · G5 | 11 | 9 | 2 |
| 4.5 G6 | 7 | 7 | 0 |
| 4.6 G8 | 6 | 4 | 2 |
| 4.7 รายงาน | 10 | 10 | 0 |
| 4.8 ผล · Telemetry · LB · Failover | 7 | 6 | 1 |
| 4.9 ระบบ · ความปลอดภัย | 4 | 3 | 1 |
| 4.10 unit · ระยะ M | 5 | 2 | 3 |
| **รวม** | **90** | **77** | **13** |

วิธีนับซ้ำ: `grep -c '^| TC-' test/TEST-PLAN.md` · `grep '^| TC-' test/TEST-PLAN.md | grep -c '| Must |'` · `grep '^| TC-' test/TEST-PLAN.md | grep -c '| Should |'`

## 8. ประวัติการแก้

| รอบ | ข้อที่ผู้ตรวจแจ้ง | ระดับ | แก้อย่างไร |
|---|---|---|---|
| 0 | ฉบับแรก (ก่อนตรวจไขว้ D3) | — | — |
