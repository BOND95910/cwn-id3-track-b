# TEST.md · ReceiptRush โหมดจำลอง (B14 รวมระบบ + smoke test)

รันจริงเมื่อ 2026-12-15 (เวลาเครื่อง UTC+7) บน Docker 29.9.3 · Compose v5.7.0 · Node 22 · nginx 1.27.5 · postgres 16
ทุกตัวเลขด้านล่างมาจากการรันจริงในรอบนี้ ยังไม่ได้รันส่วน AI บนเครื่องเช่า GPU (ไม่มี GPU และไม่มี torch บนเครื่องนี้)

## สรุปเกณฑ์เสร็จ

| เกณฑ์ | ผล |
|---|---|
| `cp .env.example .env && docker compose up -d --build` | ✅ exit 0 · 5 service: web, db, nginx, mock-ai-0, mock-ai-1 |
| `GET http://127.0.0.1:3430/api/health` → 200 | ✅ `{"status":"ok"}` 35 วินาทีหลังเริ่ม `up` (build มี cache) · build ครั้งแรกไม่มี cache ใช้ 86 วินาที · เกณฑ์ ≤ 600 วินาที |
| `npm test` (web) | ✅ 2 files · 58 tests passed (vitest 5.1.2) |
| smoke test R1–R4/G7 และ urgent/G4 | ✅ `scripts/smoke_test.py` ผ่าน V1–V16 ครบ 16/16 |
| หยุด `mock-ai-1` แล้วงานไม่เป็น ERROR | ✅ V16: 20/20 `OK` · telemetry 8002 = `down` |
| `logs/nginx_access.log` มีทั้ง 2 upstream ในรูปแบบ `hw` | ✅ 1406/1406 บรรทัดเป็นรูปแบบ `hw` (9 ช่อง และช่องท้ายเป็น `hw-3b-x8wala`) · `172.20.0.2:8001` 769 · `172.20.0.3:8002` 641 |
| loadgen รันกับ mock ผ่าน NGINX | ✅ `c3` ขั้น N=1,2,4,8 err 0% · TTFT p95 203–205 ms · upstream แบ่งครึ่งกันทุกขั้น |
| V17 (`BUG_MODE=1`) | ✅ ไม่ผ่าน 3 กติกา: R1 (V2) · R2 (V3) · G6 (V11) ตรงตาม BUGS-SECRET และกลับมาผ่านเมื่อ `BUG_MODE=0` |
| ปิดระบบ | ✅ `docker compose down -v` (ดูท้ายไฟล์) |

## สิ่งที่ B14 แก้หรือเพิ่มเพื่อรวมระบบ

1. **ค่าตามคำตัดสินของ B02** (out/B02.md: image_size 1024 · max_pixels 1,048,576 / min 65,536 · LoRA r16/α32/dropout 0.05 · lr 1e-4 cosine · 3 epoch · 2/GPU × accum 4 × 2 GPU = 16)
   - `ai/train/train_lora.py`: ค่าเริ่มต้น `--epochs 3 --batch-size 16 --per-device-batch-size 2 --learning-rate 1e-4 --lora-alpha 32 --max-pixels 1048576` และเพิ่ม `--min-pixels 65536` ส่งให้ processor ทั้ง 2 ค่า และบันทึก `max_pixels`/`min_pixels` ลง `train-config.json` · ในโหมด `--dry-run` ปิด max/min_pixels เพื่อให้ processor จิ๋วใช้ค่าของตัวเอง · (`--image-size 1024` · `--lora-r 16` · `--lora-dropout 0.05` · cosine ตรงอยู่แล้ว)
   - `ai/serve/serve.sh`: ค่าเริ่มต้น `MAX_PIXELS=1048576` · `MIN_PIXELS=65536` → `DRY_RUN=1 serve.sh up baseline` แสดง `--mm-processor-kwargs {"max_pixels": 1048576,"min_pixels": 65536}`
   - web: `IMAGE_SIZE=1024` ใน `.env.example` และ compose · dispatcher ใช้ JPEG quality 92 ให้ตรง `rr_common.py` (B09) · `ai/loadgen` ใช้ 1024 อยู่แล้ว
2. **โครง Next.js ที่ขาด**: `web/package.json` (next 16.5.1 · react 19 · pg · sharp · tsx · typescript · vitest และคงสคริปต์ `test: vitest run`) · `package-lock.json` · `tsconfig.json` (`strict: true`) · `next.config.mjs` (`serverExternalPackages: ['pg','sharp']`) · `vitest.config.ts` · `instrumentation.ts` (รอ DB → apply schema + seed → `startDispatcher()` ใน process ของ web) · `Dockerfile` (multi-stage · พอร์ต 3430 · `UPLOAD_DIR=/app/data/uploads`) · `.dockerignore`
3. `web/db/migrate.ts:22` แก้ TS18046 ตามที่ B07/B08 แจ้ง
4. `docker-compose.yml`
   - ใส่ `name: receiptrush` เพราะโฟลเดอร์ชื่อ `app` ซ้ำกับ compose project อื่นที่รันอยู่บนเครื่องนี้ (`/workspace/out/week2/egov-eservice/app`) ถ้าไม่ใส่ `docker compose down -v` จะลบ container และ volume ของ project นั้นด้วย
   - nginx publish `127.0.0.1:8080:8080` (loopback) ให้ `ai/loadgen` ยิงที่ URL เดียวกับโหมด GPU
   - web: เพิ่ม `IMAGE_SIZE` · `AI_UPSTREAMS` · `GIT_COMMIT` · เอา `BUG_MODE` ออกจาก env ของ mock (mock ไม่ได้ใช้ ถ้าใส่ไว้ การเปลี่ยน BUG_MODE จะสร้าง mock ใหม่และได้ IP ใหม่)
5. `nginx/nginx.conf`: `resolver 127.0.0.11 valid=5s` + `zone vlm 64k` + `server … resolve` · **ปัญหาที่เจอจริง**: ตอนเปลี่ยน `BUG_MODE` แล้ว `docker compose up -d` ระบบสร้าง mock ใหม่และได้ IP ใหม่ แต่ NGINX ยังใช้ IP เดิมที่ resolve ไว้ตอนเริ่ม จึงตอบ `502 no live upstreams` และทุกใบเป็น `ERROR` หลังแก้ NGINX resolve ชื่อใหม่เองได้
6. `web/lib/telemetry.ts`: resolve ชื่อ upstream ทุกครั้งที่เรียก ถ้า resolve ไม่ได้ (container หยุด) จะใช้ค่าล่าสุดที่จำไว้ เพื่อให้ `upstream-row` ตรงกับ `X-Upstream` หลังสร้าง mock ใหม่
7. ไฟล์ใหม่: `.env.example` (ค่าตาม DESIGN 4 ส่วนที่ 1 + `IMAGE_SIZE` + `POSTGRES_PASSWORD` dev) · `.gitignore` (`.env` · `node_modules` · `.next` · `logs/*.log` · `.smoke/`) · `scripts/smoke_test.py`

ไม่มี API key หรือ token จริงในไฟล์ใด (`hw-mock-key` / `hw-test-key` เป็นค่าโหมดจำลองที่ DESIGN กำหนด) · `.env` ถูกลบหลังทดสอบและอยู่ใน `.gitignore`

## คำสั่งและผลจริง

### 1) เปิดระบบจากศูนย์

```bash
cd /workspace/plans/cwn-b-receiptrush/app
docker compose down -v && rm -f logs/*.log .env
cp .env.example .env
docker compose up -d --build            # exit 0 · 34 s (cache)
curl -s http://127.0.0.1:3430/api/health
```
```
health 200 {"status":"ok"} after 35s
web-1 | ✓ Ready in 209ms
web-1 | [dispatcher] starting 4 workers · AI_MODE=mock · http://nginx:8080/v1/chat/completions · IMAGE_SIZE=1024
```
Bearer: `curl http://127.0.0.1:8080/v1/models` → `401` · ใส่ `Bearer hw-mock-key` → `200` และ `X-Upstream: 172.20.0.4:8001`

### 2) Unit test

```bash
cd web && npm test
```
```
 Test Files  2 passed (2)
      Tests  58 passed (58)
```
`npx tsc --noEmit` ผ่าน · `next build` ผ่าน (มีเพียงคำเตือน Turbopack เรื่อง dynamic fs tracing ที่ไม่มีผลกับการรัน)

### 3) Smoke test V1–V16 (`python3 scripts/smoke_test.py`)

ใช้ไฟล์ใน `fixtures/` (สร้างโดย `scripts/make_fixtures.py`) · ทุกข้อเรียก `POST /api/test/reset` ก่อน · ตรวจผ่าน API และ HTML ของหน้าเว็บ (`data-testid`/`data-*`)

```
PASS V1 (1.0s) health 200 · 4 logins · wrong password 401 · i2_s21000_t21000 OK · result-row data-* present
PASS V2 (0.6s) 499,999 OK · 500,000 WARN · 500,001 WARN
PASS V3 (0.6s) diff 999/1000/1001 both sides -> OK OK WARN
PASS V4 (0.6s) I=0 ALERT · I=1 OK · I=2 OK
PASS V5 (0.6s) T=null INVALID · T=1 OK · T=2 OK
PASS V6 (0.6s) i0_s0_t600000 ALERT · i0_s0_t0 INVALID
PASS V7 (2.8s) 31→422 (no rows) · 30→201 all final in 2.1s (≤60) · 5 MB→201 · 5 MB+1→422 · fake/pdf→422
PASS V8 (0.6s) urgent 6→422 · urgent 5→201 · data-urgent true×5 / false×1
PASS V9 (1.7s) pick order UUUUNUUUUNUUNNNNNNNN (max urgent streak 4, all urgent before 3rd normal)
PASS V10 (1.1s) fail2 OK attempts 3 · poison ERROR attempts 3 · 3 others OK (lunch.jpg → default i2_s21000_t21000)
PASS V11 (0.9s) pending 200 accepted (P+n=200) · 201st → 429 Retry-After: 60 · urgent accepted · telemetry-pending 200
PASS V12 (0.7s) staff1/admin1 → 403 · reason 9 → 422 · 10/11 accepted · status ALERT, original_status OK, 2 history rows
PASS V13 (18.6s) (107,27)→79.9/red · (4,1)→80.0/none · (109,27)→80.1/none · INVALID not counted (80.0, total 6) · override OK→WARN → 60.0/red total 6 · CSV header + rows == /api/report rows (U1, U2) · 2 report-row
PASS V14 (1.0s) staff2 sees only U2 · U1 image 404 · admin submit/override 403 · staff1 /telemetry 307 → /login?denied=%2Ftelemetry
PASS V15 (2.3s) upstream-row×2 counts {'172.20.0.2:8001': 15, '172.20.0.3:8002': 15} · nginx_access.log 401 lines, all `hw` format, upstreams ['172.20.0.2:8001', '172.20.0.3:8002']
PASS V16 (31.3s) mock-ai-1 stopped → 20/20 ['OK'] · telemetry [('172.20.0.2:8001', 'up', 20), ('172.20.0.3:8002', 'down', 0)]
summary: 16/16 passed
```

- R1–R4/G7: V2–V6 · urgent/G3: V8 · G4 ลำดับ 4:1: V9 (หยุด Dispatcher → ปกติ 10 + ด่วน 5 + 5 → เปิด)
- V16 สั่ง `docker compose stop mock-ai-1` → รอ 10 วินาที → ส่ง 20 ใบ → `docker compose start mock-ai-1` แล้วรออีก 31 วินาที (ดูหมายเหตุ 1)

### 4) V17 · `BUG_MODE=1`

```bash
sed -i 's/^BUG_MODE=0/BUG_MODE=1/' .env && docker compose up -d      # web ถูกสร้างใหม่ · printenv BUG_MODE = 1
python3 scripts/smoke_test.py --expect-bugs
sed -i 's/^BUG_MODE=1/BUG_MODE=0/' .env && docker compose up -d      # คืนค่า · printenv BUG_MODE = 0
python3 scripts/smoke_test.py V2 V3 V11
```
```
FAIL V2 (0.7s) AssertionError: ['i2_s500000_t500000.jpg: got OK want WARN']
FAIL V3 (1.1s) AssertionError: ['i2_s99000_t100000.jpg: got WARN want OK', 'i2_s101000_t100000.jpg: got WARN want OK']
PASS V4 · PASS V5 · PASS V8 · PASS V9 · PASS V10
FAIL V11 (1.1s) AssertionError: P+n = 200 exactly -> 429 {"error":"คิวงานปกติเต็ม (ค้าง 180 ใบ รับได้ไม่เกิน 200 ใบ) …","retry_after":60}
V17 rules failing with BUG_MODE=1: ['V2', 'V3', 'V11'] → PASS (need >= 3)
--- หลังคืน BUG_MODE=0 ---
PASS V2 · PASS V3 · PASS V11
```
ผลตรงกับ BUG-01 (R1) · BUG-02 (R2) · BUG-03 (G6) ทุกจุด · `.env` ตรงกับ `.env.example` หลังคืนค่า

### 5) loadgen ผ่าน NGINX กับ mock

ชุดลับจำลอง `.smoke/hidden_eval/` (สำเนา fixture 10 ใบชื่อ `m001…m010` และ `manifest.csv` ที่มี id,sha256) · ใช้ `--no-resize` เพราะ fixture เป็นไฟล์ stub ที่มีแค่ magic bytes และเครื่องนี้ไม่มี Pillow

```bash
AI_API_KEY=hw-mock-key python3 ai/loadgen/loadgen.py run --config c3 --levels 1,2,4,8 \
  --hidden-dir .smoke/hidden_eval --out-dir .smoke/serving --no-resize --warmup 2 --measure 8
```
```
level n=1 run=1 PASS · counted 40 (sent 50) · err 0 (0.00%) · ttft p95 203 ms · 5.00 req/s · upstreams {'172.20.0.3:8002': 25, '172.20.0.2:8001': 25}
level n=2 run=1 PASS · counted 80 (sent 100) · err 0 (0.00%) · ttft p95 203 ms · 10.00 req/s · upstreams {8001: 50, 8002: 50}
level n=4 run=1 PASS · counted 160 (sent 200) · err 0 (0.00%) · ttft p95 205 ms · 20.00 req/s · upstreams {8002: 100, 8001: 100}
level n=8 run=1 PASS · counted 320 (sent 400) · err 0 (0.00%) · ttft p95 204 ms · 40.00 req/s · upstreams {8001: 200, 8002: 200}
c3 capacity = 8 · .smoke/serving/summary.json
```
รอบนี้เป็นการทดสอบว่าเครื่องมือใช้ได้เท่านั้น (warm-up และช่วงวัดสั้นกว่าโปรโตคอล 10 s/60 s ซึ่ง loadgen เตือนไว้เอง) ห้ามนำตัวเลขไปใช้เป็นผล Serving · TTFT ประมาณ 200 ms มาจาก `MOCK_DELAY_MS=200`

### 6) nginx_access.log

```
2d46ace32fca6e089fb41e96fa8278dd|1797317465.150|172.20.0.3:8002|0.210|0.209|200|POST|/v1/chat/completions|hw-3b-x8wala
f823c592e8e732b038eb317c0dcc65bf|1797317466.000|172.20.0.2:8001|0.208|0.208|200|POST|/v1/chat/completions|hw-3b-x8wala
hw-format lines: 1406 of 1406 · 172.20.0.2:8001 769 · 172.20.0.3:8002 641
```

หมายเหตุ (16 ธ.ค.): 769 + 641 = 1410 มากกว่าจำนวนบรรทัด 1406 อยู่ 4 · ตัวเลขรายที่อยู่นับจำนวนครั้งที่ที่อยู่ปรากฏ ไม่ใช่จำนวนบรรทัด · ไฟล์ล็อกรอบนั้นลบไปแล้วจึงตรวจย้อนไม่ได้ · คำอธิบายที่น่าจะเป็น: บรรทัดที่ NGINX ส่งต่ออีก upstream หลังตัวแรกล้มมี 2 ที่อยู่ในช่อง `$upstream_addr` · กลไกนี้เห็นจริงในรอบ smoke 16 ธ.ค. (4 บรรทัด `172.25.0.4:8002, 172.25.0.3:8001` ระหว่าง V16 failover) แต่ของรอบเดิมพิสูจน์ไม่ได้

### 7) ปิดระบบ

```bash
docker compose down -v && rm -f .env
```
ผล: container และ network ของ `receiptrush` และ volume `receiptrush_pgdata` ถูกลบ ส่วน project `app` อื่นบนเครื่องยังรันอยู่ (ดูผลจริงท้ายไฟล์)

## หมายเหตุและข้อจำกัด

1. **ช่วง `fail_timeout=30s`**: ถ้ารัน V15 ภายใน 30 วินาทีหลัง `docker compose start mock-ai-1` ทุกคำขอจะไปที่ 8001 เพราะ NGINX (`max_fails=1 fail_timeout=30s` ตาม DESIGN 2.5) ยังพัก 8002 ไว้ เคยเจอจริง 1 ครั้งก่อนเพิ่มการรอ 31 วินาทีท้าย V16 ถ้ารอเกิน 30 วินาทีจะกระจายเป็น 15/15 ตามปกติ
2. ส่วน AI ไม่ได้รันจริงในบล็อกนี้ ตรวจได้เพียง `py_compile` ของ `ai/train/*.py`, `ai/loadgen/loadgen.py`, `dashboard/server.py` และ `serve.sh` (`bash -n` และ `DRY_RUN=1`) · ยังไม่ได้รัน `train_lora.py --dry-run` เพราะเครื่องนี้ไม่มี torch
3. วิธีเลือก checkpoint ใน `train_lora.py` ตัดสินกรณีเท่ากันด้วย val_loss ที่ต่ำกว่าก่อน แล้วจึงเลือก epoch ที่เล็กกว่า ส่วน B02 ระบุให้ใช้ total_exact_pct สูงสุด และถ้าเท่ากันให้เลือก epoch ที่เล็กกว่า สองแบบนี้ต่างกันเฉพาะเมื่อ total_exact_pct เท่ากันพอดี และยังไม่ได้แก้
4. ใน `ai/loadgen/` ยังไม่มี `failover.py` (B11 กล่าวถึงไว้ในกระดาน) ส่วนการ failover ของโหมดจำลองตรวจแล้วด้วย V16
   - **เพิ่มหลังระยะ B (15 ธ.ค.):** `ai/loadgen/failover.py` (`run` · `summary` · `self-test`) · `self-test` ผ่าน และล้มเมื่อลบกติกา in-flight หรือกติกา `pass` · รันกับ mock ผ่าน NGINX แบบย่อเวลา (30 วินาที หยุด `mock-ai-1` ที่วินาทีที่ 8): error 0 ทุกช่วง · ก่อนหยุดแบ่ง 8001/8002 = 78/78 · หลังหยุด 400/30 (30 ใบคือช่วง `docker compose stop` ปิดแบบ graceful ราว 3 วินาที · บนเครื่องจริงใช้ `serve.sh kill-port 8002` ที่ SIGKILL) · `nginx_error.log` มีบรรทัด upstream ล้ม 3 วินาทีหลัง `stop_utc` · ยังไม่ได้รันบน GPU
5. หน้า `/telemetry` แสดง IP ภายใน docker (`172.20.0.x:800N`) ตรงกับ `X-Upstream` และ `nginx_access.log` ส่วนโหมด GPU จะเป็น `127.0.0.1:8001/8002`

### ผลจริงของการปิดระบบ

```
Volume receiptrush_pgdata Removed
Network receiptrush_default Removed
docker ps → app-web-1 (project อื่นที่ /workspace/out/week2/egov-eservice/app ไม่ได้รับผลกระทบ)
docker volume ls | grep receiptrush → (ไม่มี)
```
