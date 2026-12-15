# EXPLORATION · ReceiptRush (ข้อ 8 · แทร็ก B)

- วันที่ 2026-12-15 (Asia/Bangkok) · ผู้สำรวจ: Claude Code (Claude Opus 5.5) ตามที่ผู้สอบสั่ง · เครื่องมือ `playwright-cli` (session `c1` `c3` `c4adm` `r-staff1` `r-staff2` `r-reviewer1` `r-admin1`) และ `curl` สำหรับ API ทดสอบและการส่งชุดใหญ่ของ G6
- เว็บ: `hw/app` โหมดจำลอง commit `a186d03` (`build-stamp` แสดงค่านี้) · `docker compose -p cwn-b-d1 up -d --build` พร้อมไฟล์ override นอก repository ที่แมปพอร์ตเป็น `127.0.0.1:3440` (พอร์ต 3430 ถูกชุดทดสอบข้อ 10 ใช้อยู่) · เริ่มทุก charter หลัง `POST /api/test/reset`
- ไฟล์อัปโหลดสร้างด้วย `app/scripts/make_fixtures.py` (ไม่ commit · มีไฟล์ราว 5 MB 2 ไฟล์) · ภาพหน้าจอ `exploration/*.png` · snapshot ดิบและ console ของ `playwright-cli` ใน `exploration/.playwright-cli/` · แถวผลดิบของ C1 ใน `exploration/c1-rows.json`
- รูปแบบ: ทุกข้อเขียน **ผลที่คาด** (คัดจาก `CHARTERS.md` ซึ่งเขียนก่อนเปิดเว็บ) ก่อน **ผลที่พบ**

## สรุป

| Charter | ข้อที่ตรวจ | ตรงที่คาด | สิ่งที่พบ |
| --- | --- | --- | --- |
| C1 ส่งใบเสร็จและดูสถานะ | 9 ไฟล์ค่าขอบ R1–R4 · G7 · ชื่อไฟล์ไม่ตรงรูปแบบ · `data-*` · `build-stamp` | 9/9 สถานะ · `data-*` ครบ 9 ตัว | — (`build-stamp` และช่อง `files[]` แก้ไปแล้วก่อนสำรวจ ดู `results/answers/B1-B3.md`) |
| C2 ตรวจชุดก่อนรับ | G1 0/30/31 · G2 ข้อความ/PDF/5,242,880/5,242,881 · G3 5/6 · รหัส HTTP | 9/9 ทางหน้าเว็บ · 3/3 ทาง API (`422`) | — |
| C3 แก้ผล รายงาน สิทธิ์ | G8 9/7 (ไทย)/10 · G9 · G10 80.0/60.0 · G11 CSV · G12 4 บทบาท × 4 หน้า + API แก้ผล + รหัสผิด | ทุกข้อ | — |
| C4 คิว ลำดับ ลองซ้ำ Failover | G4 · G5 · G6 200/201 + ด่วน · `/telemetry` · หยุด `mock-ai-1` | ทุกข้อ | `data-upstream` มี 2 ค่าเมื่อ NGINX ลองซ้ำไป upstream อื่น (ข้อสังเกต) |

ข้อสังเกตเล็ก: console มี `favicon.ico` 404 ทุกหน้า (ไม่กระทบการทำงาน) · `422` ใน console มาจากชุดที่ตั้งใจให้ถูกปฏิเสธ

## C1 · ส่งใบเสร็จและดูสถานะ (`staff1`)

**ผลที่คาด:** `i2_s499999_t499999` `OK` · `i2_s500000_t500000` `WARN` · `i2_s98999_t100000` `WARN` · `i2_s101000_t100000` `OK` · `i0_s0_t21000` `ALERT` · `i2_s21000_t0` `INVALID` · `i0_s0_t600000` `ALERT` · `i0_s0_t0` `INVALID` · `lunch` `OK` · `data-*` ครบตาม DESIGN ส่วนที่ 4 · ชุด 9 ใบจบภายใน 60 วินาที · `build-stamp` มี `hw-3b-x8wala` · `mock` · commit แบบสั้น

**ผลที่พบ:** แนบ 9 ไฟล์ใน `submit-files` → `submit-send` → `/results` ได้สถานะสุดท้ายครบ 9 แถวภายใน 6 วินาที

| `data-item` | `data-status` | `data-original-status` | `data-seq` | `data-attempts` | `data-upstream` |
| --- | --- | --- | --- | --- | --- |
| `i2_s499999_t499999.jpg` | `OK` | `OK` | 1 | 1 | `172.26.0.4:8002` |
| `i2_s500000_t500000.jpg` | `WARN` | `WARN` | 2 | 1 | `172.26.0.2:8001` |
| `i2_s98999_t100000.jpg` | `WARN` | `WARN` | 3 | 1 | `172.26.0.2:8001` |
| `i2_s101000_t100000.jpg` | `OK` | `OK` | 4 | 1 | `172.26.0.4:8002` |
| `i0_s0_t21000.jpg` | `ALERT` | `ALERT` | 5 | 1 | `172.26.0.4:8002` |
| `i2_s21000_t0.jpg` | `INVALID` | `INVALID` | 6 | 1 | `172.26.0.2:8001` |
| `i0_s0_t600000.jpg` | `ALERT` | `ALERT` | 7 | 1 | `172.26.0.2:8001` |
| `i0_s0_t0.jpg` | `INVALID` | `INVALID` | 8 | 1 | `172.26.0.4:8002` |
| `lunch.jpg` | `OK` | `OK` | 9 | 1 | `172.26.0.4:8002` |

- ทุกแถวมี `data-item` · `data-unit=U1` · `data-urgent=false` · `data-status` · `data-original-status` · `data-seq` · `data-attempts` · `data-upstream` · `data-request-id` (32 ตัวอักษร) ครบ 9 ตัวตาม DESIGN ส่วนที่ 4 · ภาพ `exploration/c1-results.png`
- `build-stamp`: `data-student-tag="hw-3b-x8wala"` · `data-ai-mode="mock"` · `data-commit="a186d03"` (= `git rev-parse --short HEAD`) · `data-server-utc` เวลา UTC ของเซิร์ฟเวอร์

## C2 · ตรวจชุดก่อนรับ (G1 · G2 · G3)

**ผลที่คาด:** ไฟล์ข้อความและ PDF → ปฏิเสธทั้งชุด · 5,242,880 ไบต์ → รับ · 5,242,881 ไบต์ → ปฏิเสธ · 0 และ 31 ไฟล์ → ปฏิเสธ · 30 → รับ · ด่วน 5 → รับ · ด่วน 6 → ปฏิเสธ · API ตอบ `422` · ชุดที่ถูกปฏิเสธไม่มีแถวใดเกิด · ข้อความอยู่ใน `submit-error`

**ผลที่พบ** (ส่งตามลำดับในตาราง · `แถว` = จำนวน `result-row` หลังส่ง):

| กรณี | ไฟล์ที่แนบ | `submit-error` | แถว |
| --- | --- | --- | --- |
| G1 · 0 ไฟล์ | 0 | `ส่งได้ครั้งละ 1-30 ใบ` | 0 |
| G2 · `fake.jpg` (ข้อความ) + ไฟล์ปกติ | 2 | `fake.jpg: รับเฉพาะภาพ JPG หรือ PNG` | 0 |
| G2 · `receipt.pdf` + ไฟล์ปกติ | 2 | `receipt.pdf: รับเฉพาะภาพ JPG หรือ PNG` | 0 |
| G2 · 5,242,881 ไบต์ | 1 | `i2_s21000_t21000_o5mb.png: ไฟล์ต้องมีขนาดไม่เกิน 5 MB` | 0 |
| G2 · 5,242,880 ไบต์ | 1 | (ว่าง) | 1 |
| G3 · ด่วน 6 | 6 | `ชุดด่วนส่งได้ไม่เกิน 5 ใบ` | 1 |
| G3 · ด่วน 5 | 5 | (ว่าง) | 6 |
| G1 · 31 ไฟล์ | 31 | `ส่งได้ครั้งละ 1-30 ใบ` | 6 |
| G1 · 30 ไฟล์ | 30 | (ว่าง) | 36 |

- ชุดที่มีไฟล์ปกติปนกับไฟล์ผิดชนิดถูกปฏิเสธ **ทั้งชุด** (แถวไม่เพิ่ม) · ด่วน 5 ใบได้ `data-urgent="true"` ครบ 5 แถว · ปกติ 31 แถวเป็น `false` · ภาพ `exploration/c2-after.png`
- API (`POST /api/batches` ด้วย cookie ของ `staff1`): `fake.jpg` + ปกติ → `422` · ด่วน 6 → `422` · 31 ไฟล์ → `422` · ข้อความ error ตรงกับหน้าเว็บ
- หมายเหตุวิธีทำ: รอบแรกสคริปต์ของผู้สำรวจไม่ได้คลิก `submit-files` ก่อนสั่ง `upload` จึงไม่มีไฟล์ถูกแนบเลย (ทุกกรณีได้ `ส่งได้ครั้งละ 1-30 ใบ`) · รอบที่บันทึกในตารางตรวจจำนวนไฟล์ที่แนบจริง (`files.length`) ทุกกรณีก่อนกดส่ง

## C3 · แก้ผล รายงาน และสิทธิ์ (G8 · G9–G11 · G12)

**ผลที่คาด:** `reviewer1` เห็น `override-open` · เหตุผล 9 code point และ `แก้แล้ว` (7) → ปฏิเสธใน `override-error` สถานะคงเดิม · 10 → รับ · `data-original-status` คงค่าเดิม · `/report` เปิดมาเป็นวันนี้ (Asia/Bangkok) · `ok_rate` = OK ÷ (OK + WARN + ALERT) ปัดทศนิยม 1 ตำแหน่ง · INVALID/ERROR ไม่อยู่ในตัวหาร · < 80.0 → `red` · CSV ตรง `report-row` · สิทธิ์ตามบทบาท · ผู้ไม่มีสิทธิ์ถูกพากลับ `/login` หรือ `403`

**ผลที่พบ:** เตรียมด้วย API: `staff1` ส่ง `i2_s21000_t21000_01`–`_04` (OK × 4) · `i2_s500000_t500000` (WARN) · `i2_s21000_t0` (INVALID) และ `staff2` ส่ง 1 ใบ (U2)

| ขั้น | `report-row` U1 (`data-ok-rate` · `data-alert` · `data-total` · OK/WARN/INVALID) | U2 |
| --- | --- | --- |
| ก่อนแก้ผล | `80.0` · `none` · 6 · 4/1/1 | `100.0` · `none` · 1 |
| หลังแก้ `_01` จาก OK เป็น WARN | `60.0` · `red` · 6 · 3/2/1 | `100.0` · `none` · 1 |

- `report-date` = `2026-12-15` = วันนี้ตามเวลา Asia/Bangkok · INVALID นับใน `data-total` แต่ไม่อยู่ในตัวหาร (4 ÷ 5 = 80.0)

G8 (`reviewer1` แก้ `i2_s21000_t21000_01.jpg` เป็น `WARN`):

| เหตุผลที่พิมพ์ | `override-error` | `data-status` / `data-original-status` หลังกด |
| --- | --- | --- |
| `" 123456789 "` (หลังตัดช่องว่าง 9) | `เหตุผลต้องยาวอย่างน้อย 10 ตัวอักษร` | `OK` / `OK` |
| `แก้แล้ว` (7 code point) | `เหตุผลต้องยาวอย่างน้อย 10 ตัวอักษร` | `OK` / `OK` |
| `" 1234567890 "` (หลังตัดช่องว่าง 10) | (ไม่มี) | `WARN` / `OK` |

- G11: `report-export-csv` ดาวน์โหลด `receiptrush-report-2026-12-15.csv` · หัว `date,unit,total,ok,warn,alert,invalid,error,ok_rate` · แถว `2026-12-15,U1,6,3,2,0,1,0,60.0` และ `2026-12-15,U2,1,1,0,0,0,0,100.0` ตรง `report-row` ทุกช่อง (ไฟล์อยู่ใน `exploration/.playwright-cli/`)

G12 (แต่ละบทบาทเข้า 4 หน้า · `→ /login` = ถูกพากลับหน้าเข้าสู่ระบบพร้อมข้อความ `ไม่มีสิทธิ์`):

| บทบาท | `/submit` | `/results` | `/report` | `/telemetry` |
| --- | --- | --- | --- | --- |
| `staff1` | เข้าได้ | 6 แถว เฉพาะ `U1` · ไม่มี `override-open` | → `/login` | → `/login` |
| `staff2` | เข้าได้ | 1 แถว เฉพาะ `U2` · ไม่มี `override-open` | → `/login` | → `/login` |
| `reviewer1` | → `/login` | 7 แถว `U1` + `U2` · `override-open` 7 ปุ่ม | 2 แถว | → `/login` |
| `admin1` | → `/login` | → `/login` | → `/login` | `upstream-row` 2 แถว |

- API แก้ผล `POST /api/items/<id>/override` ด้วย cookie ของ `staff1` → `403` · ของ `admin1` → `403`
- รหัสผ่านผิด: API `POST /api/auth/login` → `401` · หน้าเว็บแสดง `login-error` = `ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง` และอยู่ที่ `/login`

## C4 · คิว ลำดับ ลองซ้ำ และ Failover (G4 · G5 · G6 · `/telemetry`)

**ผลที่คาด:** G4 `data-seq` 1–4 ด่วน · 5 ปกติ · 6–9 ด่วน · 10 ปกติ · 11–12 ด่วน · 13–20 ปกติ · G5 `fail2` → `OK` 3 ครั้ง · `poison` → `ERROR` 3 ครั้ง · ปกติ 1 ครั้ง · G6 ค้าง 200 → ใบที่ 201 ได้ `429` + `Retry-After: 60` · ด่วนยังรับ · `/telemetry` 2 upstream `data-count` > 0 · `telemetry-pending` นับเฉพาะใบปกติ · หยุด `mock-ai-1` → `down` และใบใหม่ไม่เป็น `ERROR`

**ผลที่พบ:**

- **G4:** หยุด Dispatcher → ปกติ `n01`–`n10` → ด่วน `u01`–`u05` → ด่วน `u06`–`u10` → เปิด · เรียงตาม `data-seq`: `1:u01 2:u02 3:u03 4:u04 5:n01 6:u05 7:u06 8:u07 9:u08 10:n02 11:u09 12:u10 13:n03 … 20:n10` = รูปแบบ `UUUUNUUUUNUUNNNNNNNN` ตรงตาราง G4 ของ TEST-DATA · ทั้ง 20 ใบ `OK` · ภาพ `exploration/c4-g4-order.png`
- **G5:** ชุด `i2_s21000_t21000_01` · `_fail2` · `_poison` → `OK` attempts 1 · `OK` attempts 3 · `ERROR` attempts 3 · ภาพ `exploration/c4-g5-retries.png`
- **`/telemetry`** (`admin1`) หลัง G4: `upstream-row` 2 แถว `172.26.0.2:8001` `up` 10 · `172.26.0.4:8002` `up` 10 · `telemetry-pending` 0
- **G6:** reset → หยุด Dispatcher → ชุดปกติ 30 × 6 + 19 = 199 ใบ (`201` ทุกชุด) → 1 ใบ (P + n = 200) `201 Created` → 1 ใบ (201) `429 Too Many Requests` + `Retry-After: 60` + `{"error":"คิวงานปกติเต็ม (ค้าง 200 ใบ รับได้ไม่เกิน 200 ใบ) …","retry_after":60}` → ชุดด่วน 1 ใบ `201` · `telemetry-pending` = 200 (ไม่นับใบด่วน) · ภาพ `exploration/c4-g6-pending.png`
- **Failover:** reset → `docker compose -p cwn-b-d1 stop mock-ai-1` → ส่ง 10 ใบ → ทั้ง 10 ใบ `OK` attempts 1 (8 ใบ `data-upstream=172.26.0.2:8001` · 2 ใบ `data-upstream="172.26.0.4:8002, 172.26.0.2:8001"`) · `/telemetry`: `172.26.0.2:8001` `up` 10 · `172.26.0.4:8002` `down` 0 · เปิด `mock-ai-1` กลับแล้ว · ภาพ `exploration/c4-failover.png`
- **ข้อสังเกต:** เมื่อ NGINX ลองซ้ำไป upstream อื่น (`proxy_next_upstream`) ค่า `X-Upstream` และ `data-upstream` เป็นรายการคั่นด้วย `, ` ตาม `$upstream_addr` · ตรงกับ DESIGN (`data-upstream` = ค่า `X-Upstream`) แต่ Test Case ที่เทียบค่าเดียวจะผิด

## สิ่งที่ส่งต่อให้ Test Plan

1. รันทดสอบที่ `http://127.0.0.1:3430` ตาม DESIGN (พอร์ต 3440 ใช้เฉพาะการสำรวจนี้)
2. เตรียมข้อมูลที่ไม่ใช่สิ่งที่ทดสอบผ่าน API (`/api/auth/login` · `/api/batches` · `/api/test/*`) ให้ Test Case ทางเบราว์เซอร์จบภายใน 20 วินาที (GIF ≤ 20 วินาที) · โดยเฉพาะ G6 ที่ต้องส่ง 200 ใบ
3. TEST-DATA หัวข้อ G5 ใช้ `i2_s21000_t21000_good.jpg` แต่ `make_fixtures.py` ไม่สร้างไฟล์นี้ → ใช้ `i2_s21000_t21000_01.jpg` แทน หรือสร้างเพิ่มในขั้นเตรียม
4. Failover: ตรวจ `data-upstream` ว่า **ลงท้าย** ด้วย upstream ที่ยังทำงาน หรือมีค่านั้นอยู่ในรายการ ไม่เทียบเท่ากับค่าเดียว
5. G12 ผู้ไม่มีสิทธิ์ถูกพากลับ `/login` พร้อมข้อความ `ไม่มีสิทธิ์` (ไม่ใช่หน้า `403`) · API ตอบ `403`
6. `telemetry-pending` ไม่นับใบด่วน · `data-count` นับตั้งแต่ reset
7. ชื่อไฟล์ CSV `receiptrush-report-<YYYY-MM-DD>.csv`
