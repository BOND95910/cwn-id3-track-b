# System Design Document · ข้อ 8 · ReceiptRush

> **โปรเจกต์:** ReceiptRush — อ่านรายการและยอดรวมจากภาพใบเสร็จ (แทร็ก B: `Qwen/Qwen3-VL-2B-Instruct` + LoRA + vLLM + NGINX)
> **ค่าประจำข้อ:** ป้ายเครื่อง `hw-3b-x8wala` (`hw-<เลขผู้สอบ>b-<nonce6>`) · nonce `x8waladvy29q` · `SEED` = `1507384246`
> **อ้างอิง:** [โจทย์กลาง](../../README.md) · ไฟล์โจทย์ข้อ 8 · [REQUIREMENTS.md](REQUIREMENTS.md)

กำหนดให้ T = `total` · I = `n_items` · S = `sum_items` ของ `answer`

---

## 1. แผนภาพ (Mermaid 4 ภาพ)

### 1.1 Architecture (ระบบ 2 ฝั่ง: เครื่องเรา ↔ เครื่องที่เช่า 1 โหนด × 2 GPU)

ระบบ 2 ฝั่งคุยกันด้วย HTTP โดยตรง **ไม่มีโบรกเกอร์ข้อความ** · เครื่องที่เช่าเรียกกลับมาเครื่องเราไม่ได้ Dispatcher จึงเป็นฝ่ายเรียก NGINX เสมอ · กติกา R1–R4 และ G1–G12 คิดที่เว็บ ฝั่ง GPU ส่งกลับเฉพาะผลของโมเดล

```mermaid
flowchart LR
    subgraph Local["เครื่องเรา (docker compose)"]
        U["ผู้ใช้ 3 บทบาท (Browser)"]
        W["web: Next.js :3430<br/>Auth · Submit · Rules R1-R4 · Results · Report · Telemetry"]
        PG[("db: PostgreSQL<br/>users · batches · items (Outbox) · overrides")]
        D["Dispatcher (ใน process ของ web)<br/>G4 4:1 · G5 retry 3 · parse JSON + logprobs"]
        U -->|"HTTP :3430"| W
        W <-->|"SQL transaction"| PG
        D <-->|"FOR UPDATE SKIP LOCKED"| PG
    end

    subgraph Mock["โหมดจำลอง AI_MODE=mock (compose เดียวกัน)"]
        MN["nginx :8080<br/>least_conn · failover · log_format hw"]
        M0["mock-ai-0 :8001"]
        M1["mock-ai-1 :8002"]
        MN --> M0
        MN --> M1
    end

    subgraph Gpu["เครื่องที่เช่า AI_MODE=gpu (2 GPU รุ่นเดียวกัน VRAM >= 24 GB)"]
        GN["NGINX ≥ 1.18 :8080 (พอร์ตเดียวที่เปิดออก)<br/>Bearer key · least_conn · proxy_buffering off"]
        V0["vLLM GPU 0 · 127.0.0.1:8001<br/>CUDA_VISIBLE_DEVICES=0"]
        V1["vLLM GPU 1 · 127.0.0.1:8002<br/>CUDA_VISIBLE_DEVICES=1"]
        GN --> V0
        GN --> V1
    end

    D -->|"POST /v1/chat/completions (mock)"| MN
    D -->|"POST /v1/chat/completions + Bearer AI_API_KEY (gpu)"| GN
```

vLLM ทั้ง 2 replica เปิดด้วย `vllm serve Qwen/Qwen3-VL-2B-Instruct --enable-lora --lora-modules receiptrush-vlm=<adapter/>` · คำขอที่ `model` = `Qwen/Qwen3-VL-2B-Instruct` คือ **Baseline** (ไม่ใส่ adapter) · `model` = `receiptrush-vlm` คือ **โมเดลที่เทรน** · ทั้ง 2 แบบผ่าน NGINX และ upstream ชุดเดียวกัน

### 1.2 Entity-Relationship (PostgreSQL)

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : has
    USERS ||--o{ BATCHES : submits
    USERS ||--o{ ITEM_OVERRIDES : makes
    BATCHES ||--|{ ITEMS : contains
    ITEMS ||--o{ ITEM_OVERRIDES : history

    USERS {
        uuid id PK
        text username UK
        text password_hash
        text role "staff, reviewer, admin"
        text unit "U1, U2 or null"
    }
    SESSIONS {
        text token PK
        uuid user_id FK
        timestamptz expires_at
    }
    BATCHES {
        uuid id PK
        uuid submitted_by FK
        text unit "U1 or U2"
        boolean urgent
        int item_count
        timestamptz created_at
    }
    ITEMS {
        uuid id PK
        uuid batch_id FK
        text unit "U1 or U2"
        boolean urgent
        bigint enqueue_order UK "order accepted"
        int item_index "1-based position in batch"
        text file_name
        text file_path "private volume"
        text mime_type
        int size_bytes
        text status "QUEUED PROCESSING OK WARN ALERT INVALID ERROR"
        text original_status "first final status"
        bigint dispatch_seq "first pickup seq from 1"
        int attempts "0 to 3"
        bigint total "null when unreadable"
        int n_items
        bigint sum_items
        int conf_pct "0 to 100"
        jsonb raw "text, logprobs, completion_tokens"
        text x_upstream
        text request_id
        text error_message
        timestamptz created_at
        timestamptz completed_at
    }
    ITEM_OVERRIDES {
        uuid id PK
        uuid item_id FK
        text prev_status
        text new_status
        text reason
        uuid overridden_by FK
        timestamptz created_at
    }
    UPSTREAM_STATS {
        text upstream PK "same value as X-Upstream"
        int response_count
        boolean last_ok
        timestamptz last_response_at
        timestamptz updated_at
    }
    SYSTEM_STATE {
        text key PK "dispatcher_paused, urgent_streak, last_dispatch_seq"
        text value
    }
```

### 1.3 Sequence (ใบเสร็จ 1 ชุด ตั้งแต่ส่งจนดูผลและรายงาน)

```mermaid
sequenceDiagram
    actor Staff as เลขานุการ (staff1/staff2)
    participant Web as web (Next.js :3430)
    participant DB as PostgreSQL Outbox
    participant Disp as Dispatcher
    participant Nginx as NGINX least_conn :8080
    participant AI as vLLM GPU 0/1 หรือ mock-ai-0/1
    actor Rev as หัวหน้าฝ่ายบุคคล (reviewer1)

    Staff->>Web: 1. POST /api/batches (files[], urgent)
    Web->>Web: 2. ตรวจ G12 สิทธิ์ · G1 1-30 · G2 JPG/PNG ไม่เกิน 5 MB · G3 ด่วนไม่เกิน 5
    Web->>DB: 3. BEGIN · LOCK · นับ P · ตรวจ G6 (P + n ไม่เกิน 200)
    alt ผ่านทุกข้อ
        DB-->>Web: INSERT batch + items (QUEUED) · COMMIT
        Web-->>Staff: 201 รับทั้งชุด
    else ผิดข้อใด
        Web-->>Staff: 422 หรือ 429 + Retry-After (ไม่บันทึกรายการใด)
    end

    loop จนคิวว่าง (dispatcher_paused = false)
        Disp->>DB: 4. หยิบ 1 แถวตาม G4 (ด่วน 4 : ปกติ 1) · ออก dispatch_seq · PROCESSING · attempts + 1
        Disp->>Nginx: 5. POST /v1/chat/completions + Bearer key + ภาพ data URL
        Nginx->>AI: 6. least_conn (ต่อไม่ได้ ลองอีก upstream)
        AI-->>Nginx: JSON items + total และ logprobs
        Nginx-->>Disp: 7. 200 + X-Request-Id + X-Upstream
        alt HTTP 200 และ answer ไม่เป็น null
            Disp->>Disp: 8. แปลงยอดเงิน · คิด total n_items sum_items conf_pct · R1-R4 + G7
            Disp->>DB: 9. บันทึกสถานะ · raw · request_id · x_upstream · upstream_stats
        else ไม่สำเร็จ (HTTP ไม่ใช่ 200 · เกิน 60 s · JSON แปลงไม่ได้)
            Disp->>DB: 10. G5: attempts น้อยกว่า 3 คืน QUEUED · ครบ 3 เป็น ERROR
        end
    end

    Staff->>Web: 11. เปิด /results (เฉพาะแผนกตัวเอง)
    Rev->>Web: 12. เปิด /results ทุกแผนก · แก้ผล (G8) · เปิด /report (G9-G11)
    Web->>DB: SELECT ตามสิทธิ์ · สถานะหลังแก้ผล
    Web-->>Rev: result-row · report-row · CSV
```

### 1.4 State (วงจรสถานะของ 1 รายการ)

```mermaid
stateDiagram-v2
    [*] --> QUEUED : รับทั้งชุดตาม G1 G2 G3 G6
    QUEUED --> PROCESSING : Dispatcher หยิบตาม G4 และ attempts เพิ่ม 1
    PROCESSING --> QUEUED : ไม่สำเร็จครั้งที่ 1 หรือ 2 คง dispatch_seq เดิม
    PROCESSING --> ERROR : ไม่สำเร็จครั้งที่ 3 answer เป็น null
    PROCESSING --> INVALID : R4 total เป็น null หรือไม่เกิน 0
    PROCESSING --> ALERT : R3 ไม่มีรายการ
    PROCESSING --> WARN : R1 หรือ R2 โดยไม่เข้า R3 R4
    PROCESSING --> OK : ไม่เข้ากติกาใด
    WARN --> OK : ผู้ตรวจทานแก้ผล G8
    OK --> WARN : ผู้ตรวจทานแก้ผล G8
    ALERT --> WARN : ผู้ตรวจทานแก้ผล G8
    INVALID --> OK : ผู้ตรวจทานแก้ผล G8
    ERROR --> [*] : ผู้ส่งงานส่งไฟล์ใหม่เป็นรายการใหม่
    note right of OK
        แก้ผลได้จากสถานะสุดท้ายใดก็ได้ไปสถานะสุดท้ายใดก็ได้
        original_status เก็บผลแรกของระบบเสมอ
    end note
```

---

## 2. API Contract ระหว่าง Dispatcher ↔ NGINX

รูปแบบ OpenAI Chat Completions ของ vLLM ใช้ชุดเดียวกันทั้ง `AI_MODE=gpu` และ `AI_MODE=mock` · ผู้เรียก 3 ตัว (Dispatcher · สคริปต์วัดผล `ai/eval` · `ai/loadgen`) ใช้ prompt และขนาดภาพชุดเดียวกัน

### 2.1 Endpoint ที่ NGINX เปิดบนพอร์ต 8080

| Method · Path | การยืนยันตัวตน | หน้าที่ |
|---|---|---|
| `POST /v1/chat/completions` | `Authorization: Bearer <AI_API_KEY>` (ไม่มีหรือผิด → `401` ไม่ส่งต่อ upstream) | อ่านภาพใบเสร็จ 1 ภาพ คืน JSON items + total พร้อม logprobs |
| `GET /v1/models` | Bearer เหมือนกัน | ตรวจความพร้อมของ upstream |

### 2.2 Request

Headers: `Content-Type: application/json` · `Authorization: Bearer <AI_API_KEY>` · `X-Item-Id: <uuid>` · `X-Item-Filename: <ชื่อไฟล์เดิม>` · `X-Item-Attempt: <1|2|3>` (3 ตัวหลังให้ mock ใช้ตามรูปแบบจำลอง vLLM ไม่สนใจ)

```json
{
  "model": "receiptrush-vlm",
  "temperature": 0,
  "max_tokens": 512,
  "logprobs": true,
  "top_logprobs": 1,
  "stream": false,
  "messages": [
    {"role": "system", "content": "<system prompt จาก results/train/prompt.md>"},
    {"role": "user", "content": [
      {"type": "image_url", "image_url": {"url": "data:image/jpeg;base64,..."}},
      {"type": "text", "text": "Read this receipt."}
    ]}
  ]
}
```

- `model`: `receiptrush-vlm` (โมเดลที่เทรน · ค่าของ `AI_MODEL`) หรือ `Qwen/Qwen3-VL-2B-Instruct` (Baseline · ใช้เฉพาะรอบวัดคุณภาพ)
- system prompt (ร่าง · ฉบับจริงอยู่ที่ `results/train/prompt.md` ใช้ชุดเดียวทั้ง Baseline · โมเดลที่เทรน · Serving benchmark): *Read the receipt image. Reply with exactly one JSON object and nothing else, keys in this order: {"items": [{"name": "...", "qty": "...", "price": "..."}], "total": "..."}. Copy every amount exactly as printed. If the total cannot be read, use "total": null.*
- ภาพ: ผู้เรียกย่อด้านยาวเป็น `image_size` (ค่าเดียวใน `train-config.json` ใช้เหมือนกันตอนเทรน วัดผล และยิงโหลด) แล้วส่งเป็น data URL
- `loadgen` (Serving benchmark) ส่ง `"stream": true` และ `"stream_options": {"include_usage": true}` เพิ่ม ส่วนค่าอื่นเหมือนกัน · NGINX ตั้ง `proxy_buffering off` เพื่อให้ chunk แรกถึงผู้เรียกทันที

### 2.3 Response (HTTP 200)

Headers ที่ NGINX แนบทุกคำตอบ (`always`): `X-Request-Id` (`$request_id` 32 ตัวอักษรฐาน 16) · `X-Upstream` (`$upstream_addr` เช่น `127.0.0.1:8002`) · ผู้เรียกบันทึกค่าตามที่ได้รับ ไม่สร้างเอง

```json
{
  "model": "receiptrush-vlm",
  "choices": [{
    "index": 0,
    "finish_reason": "stop",
    "message": {"role": "assistant",
      "content": "{\"items\": [{\"name\": \"NASI GORENG\", \"qty\": \"1\", \"price\": \"25.000\"}, {\"name\": \"ES TEH\", \"qty\": \"1\", \"price\": \"35.000\"}], \"total\": \"60.000\"}"},
    "logprobs": {"content": [
      {"token": "...", "logprob": -0.0002},
      {"token": "60", "logprob": -0.0310},
      {"token": ".", "logprob": -0.0004},
      {"token": "000", "logprob": -0.0011},
      {"token": "\"}", "logprob": -0.0001}
    ]}
  }],
  "usage": {"prompt_tokens": 812, "completion_tokens": 61}
}
```

### 2.4 การแปลงคำตอบเป็น `raw` และ `answer`

1. `raw.text` = `choices[0].message.content` · `raw.completion_tokens` = `usage.completion_tokens`
2. `finish_reason` = `"length"` (ถูกตัดเพราะถึง `max_tokens`) → `answer` = `null`
3. ตัดช่องว่างหัวท้าย · ถ้าห่อด้วย code fence ```` ``` ```` 1 ชั้นให้ตัดออก · `JSON.parse` · ต้องเป็น object ที่มีคีย์ `items` (array · ถ้าเป็น object เดียวให้นับเป็น array 1 สมาชิก) และคีย์ `total` (string · number · `null`) · ผิดข้อใด → `answer` = `null` (ใช้ตัวแปลงเดียวกันทุกผู้เรียกและทั้ง 2 โมเดล)
4. **แปลงยอดเงินเป็นจำนวนเต็ม** (โจทย์หัวข้อ 2): `norm(v)` = ตัดทุกตัวอักษรที่ไม่ใช่ `0`–`9` ออกจาก `String(v)` แล้วอ่านเป็นจำนวนเต็ม · ไม่เหลือเลข หรือ `v` เป็น `null` → `null` · เช่น `"60.000"` → 60000 · `"Rp 1,346,000"` → 1346000
5. `answer.total` = `norm(total)` · `answer.n_items` = จำนวนสมาชิกของ `items` · `answer.sum_items` = Σ `norm(price)` โดยราคาที่แปลงไม่ได้นับเป็น 0
6. **logprobs ของช่องคำตอบหลัก `total`:** ต่อ `token` ของ `choices[0].logprobs.content` ตามลำดับพร้อมช่วงตัวอักษร `[start, end)` ของแต่ละ token · หาค่าของคีย์ `total` ตัวสุดท้ายใน `raw.text` ด้วย `/"total"\s*:\s*("[^"]*"|null|[0-9][0-9.,]*)/g` · ช่วงของค่า = ภายในเครื่องหมายคำพูด (ไม่รวม `"`) หรือคำว่า `null` · `raw.logprobs` = token ทุกตัวที่ช่วงซ้อนกับช่วงของค่า ตามลำดับ · ไม่มี `logprobs` ในคำตอบ → `answer` = `null`
7. `conf` = exp(Σ `logprob` ของ `raw.logprobs`) · `answer.conf_pct` = ⌊`conf` × 100⌋ (จำนวนเต็ม 0–100) · ห้ามให้โมเดลพิมพ์ตัวเลขความมั่นใจเอง
8. ไม่สำเร็จ (นับต่อ G5): HTTP ≠ 200 · เกิน 60 วินาที (ยกเลิกคำขอ) · เชื่อมต่อไม่ได้ · `answer` = `null`

### 2.5 NGINX (เหมือนกันทั้ง 2 โหมด ต่างที่ upstream และที่เก็บล็อก)

```nginx
log_format hw '$request_id|$msec|$upstream_addr|$upstream_response_time|$request_time|$status|$request_method|$uri|hw-3b-x8wala';
access_log /root/hw/results/serving/nginx_access.log hw;   # โหมดจำลอง: /var/log/nginx/nginx_access.log -> hw/app/logs/
error_log  /root/hw/results/serving/nginx_error.log warn;
add_header X-Request-Id $request_id always;
add_header X-Upstream   $upstream_addr always;

upstream vlm {
    least_conn;
    server 127.0.0.1:8001 max_fails=1 fail_timeout=30s;   # กลุ่ม GPU 0
    server 127.0.0.1:8002 max_fails=1 fail_timeout=30s;   # กลุ่ม GPU 1
}
# location /v1/: ตรวจ Bearer · proxy_buffering off · proxy_read_timeout 60s · client_max_body_size 32m
#               proxy_next_upstream error timeout non_idempotent  (ไม่ลองซ้ำเมื่อได้ HTTP 500 ให้ G5 ของ Dispatcher เป็นผู้นับ)
```

- โหมดจำลองใช้ upstream `mock-ai-0:8001` และ `mock-ai-1:8002` ด้วย `least_conn` และ `max_fails` / `fail_timeout` เดียวกัน
- ไฟล์ล็อกเป็นไฟล์เดียวต่อเนื่องตั้งแต่คำขอแรกที่ผ่าน NGINX (เปิดตั้งแต่ช่วง `eval` ได้) ถึงจบช่วง `failover` ห้ามตัดหรือหมุน · upstream ทุกตัวเป็น `127.0.0.1` (โหมด GPU)
- ค่าที่ใช้จริง (`max_fails` · `fail_timeout` · `--max-num-seqs` · `--gpu-memory-utilization`) รายงานใน `results/serving/SERVING.md` · ค่าเริ่มต้น `--max-num-seqs 256` · `--gpu-memory-utilization 0.90`

### 2.6 แบบ Serving ที่วัด (ช่วง `load`)

| แบบ | การตั้งค่า | ไฟล์ NGINX |
|---|---|---|
| `c1` | 1 replica บน GPU 0 · `--max-num-seqs 1` | `nginx_c1.conf` |
| `c2` | 1 replica บน GPU 0 · Continuous Batching (`--max-num-seqs` ≥ 2) | `nginx_c2.conf` |
| `c3` | 2 replica (`8001` GPU 0 · `8002` GPU 1) หลัง `least_conn` | `nginx.conf` |

ขั้นผู้ใช้ N = 1, 2, 4, 8, 16, 32, 64, 128, 256, 512 · warm-up 10 วินาที + วัด 60 วินาที · หยุดเมื่อไม่ผ่าน SLO 2 ขั้นติดกัน · Failover ทำกับ `c3` ด้วย N_f = max(1, ⌊ความจุ c3 × 0.5⌋) 90 วินาที หยุด process พอร์ต `8002` ที่วินาทีที่ 30

---

## 3. การออกแบบ Outbox และ Dispatcher (G3 · G4 · G5 · G6)

### 3.1 รับชุดงานแบบ atomic (G1 · G2 · G3 · G6)

`POST /api/batches` (เฉพาะ `staff1` · `staff2` · หน่วยงานมาจาก session ไม่รับจาก body):

1. ตรวจก่อนเปิด transaction
   - **G1:** จำนวนไฟล์ 1–30 · ผิด → HTTP `422`
   - **G2:** ทุกไฟล์ต้องขึ้นต้นด้วย magic bytes ของ JPG (`FF D8 FF`) หรือ PNG (`89 50 4E 47 0D 0A 1A 0A`) และขนาด ≤ 5,242,880 ไบต์ · ผิดไฟล์ใด → `422` ทั้งชุด
   - **G3:** ถ้า `urgent = true` จำนวนไฟล์ต้อง ≤ 5 · เกิน → `422` ทั้งชุด
2. `BEGIN` → `LOCK TABLE items IN SHARE ROW EXCLUSIVE MODE` (กันชุดที่ส่งพร้อมกันนับ P ซ้อนกัน)
3. **G6** (เฉพาะชุดปกติ): `P = SELECT count(*) FROM items WHERE urgent = false AND status IN ('QUEUED','PROCESSING')` · ถ้า `P + n > 200` → `ROLLBACK` · ลบไฟล์ที่เพิ่งเขียน · ตอบ `429` + `Retry-After: max(60, ceil((P + n − 200) / 8) × 60)` · ชุดด่วนข้ามขั้นนี้และไม่ถูกนับใน P
4. `INSERT batches` + `INSERT items` (`QUEUED` · `attempts = 0` · `dispatch_seq = NULL` · `enqueue_order` จาก sequence ตามลำดับไฟล์) → `COMMIT` → `201`
5. ข้อผิดพลาดทุกกรณีตอบ JSON `{"error": "..."}` ที่หน้า `/submit` แสดงใน `submit-error` และไม่มีแถวใดถูกบันทึก

### 3.2 หยิบงานตามลำดับ 4 : 1 (G4)

Dispatcher เป็น loop ใน process ของ `web` มี worker 4 ตัวส่ง HTTP พร้อมกัน (ชุด 30 ใบ × 200 ms ≈ 1.5 วินาทีในโหมดจำลอง) แต่ **การหยิบทำทีละแถว** ใน transaction สั้น:

1. `BEGIN` · `pg_advisory_xact_lock(8001)` (API หยุด/เปิด Dispatcher และ reset ใช้ lock เดียวกัน) · ถ้า `dispatcher_paused = true` → `COMMIT` ไม่หยิบ
2. ถ้ามีแถว `QUEUED` ที่ `dispatch_seq IS NOT NULL` (รอลองซ้ำ) หยิบแถวนั้นก่อน · ไม่เปลี่ยน `urgent_streak` และไม่ออกเลขใหม่
3. ไม่เช่นนั้นเลือกแถวที่ยังไม่เคยหยิบ:
   - `normal_waiting` = มีแถวปกติ `QUEUED` ที่ยังไม่เคยหยิบ
   - ถ้า `normal_waiting` และ `urgent_streak >= 4` → เลือกปกติ · ไม่เช่นนั้นเลือกด่วนก่อน · คิวที่เลือกว่างให้หยิบจากอีกคิว
   - ในคิวเดียวกัน `ORDER BY enqueue_order ASC LIMIT 1 FOR UPDATE SKIP LOCKED`
   - หยิบด่วน → `urgent_streak + 1` · หยิบปกติ → `urgent_streak = 0`
   - `last_dispatch_seq + 1` → `dispatch_seq` ของแถวนั้น (`data-seq` เริ่มที่ 1 ทั้งระบบ)
4. `status = 'PROCESSING'` · `attempts = attempts + 1` → `COMMIT` → ส่ง HTTP

### 3.3 ลองซ้ำ 3 ครั้ง (G5) และ telemetry

- เรียก NGINX ด้วย timeout 60 วินาที (`AbortController`) · บันทึก `X-Upstream` และ `X-Request-Id` ที่ได้รับทุกครั้ง
- **สำเร็จ** (HTTP 200 และ `answer` ไม่เป็น `null`): คิดสถานะด้วย `lib/rules` (R1–R4 + G7) · บันทึก `status` · `original_status` · `total` · `n_items` · `sum_items` · `conf_pct` · `raw` · `x_upstream` · `request_id` · `completed_at`
- **ไม่สำเร็จ:** ถ้า `attempts < 3` → กลับเป็น `QUEUED` (คง `dispatch_seq`) · ถ้า `attempts = 3` → `ERROR` · `original_status = 'ERROR'` · `answer` = `null` · ไม่ส่งครั้งที่ 4
- `upstream_stats`: ได้ HTTP response จาก upstream ใด → `response_count + 1` · `last_response_at = now()` · `last_ok` = (HTTP 200) · เชื่อมต่อไม่ได้ → `last_ok = false` โดยไม่เพิ่มจำนวน · ถ้า `X-Upstream` มีหลายค่าคั่นด้วยจุลภาค (NGINX failover) ตัวก่อนหน้าถูกบันทึก `last_ok = false` ตัวสุดท้ายนับคำตอบ
- `upstream-row` `data-state="down"` เมื่อคำขอล่าสุดไป upstream นั้นล้มเหลว หรือ upstream นั้นไม่มีคำตอบใน 30 วินาทีล่าสุดขณะที่ upstream อื่นมี · นอกนั้น `up` · แสดงทั้ง 2 upstream ตั้งแต่เริ่ม (`data-count = 0`)

### 3.4 คิดสถานะ (`lib/rules` · ใช้ทั้ง 2 โหมด)

```text
if answer == null                         -> (ไม่คิดสถานะ: เป็นความล้มเหลวตาม G5)
invalid = T == null or T <= 0              # R4
alert   = I == 0                           # R3
warn    = (T >= 500000)                    # R1
       or (T > 0 and abs(S - T) * 100 > T) # R2 (เทียบด้วยจำนวนเต็ม)
status  = INVALID if invalid else ALERT if alert else WARN if warn else OK   # G7
```

`BUG_MODE=1` เปลี่ยนเฉพาะ 3 จุดใน `BUGS-SECRET.md`

---

## 4. ข้อกำหนดของเว็บเพื่อการตรวจ (ครบ 5 ส่วน)

### ส่วนที่ 1 · การเปิดระบบ

```bash
cd hw/app
cp .env.example .env
docker compose up -d --build
```

- หลังคำสั่งที่ 3 จบ `GET http://127.0.0.1:3430/api/health` ตอบ `200` พร้อม `{"status":"ok"}` ภายใน **600 วินาที** โดยไม่ต้องแก้ไฟล์ใด
- `hw/app/.env.example` (โหมดจำลอง): `AI_MODE=mock` · `AI_BASE_URL=http://nginx:8080` · `AI_API_KEY=hw-mock-key` · `AI_MODEL=receiptrush-vlm` · `ENABLE_TEST_API=1` · `TEST_KEY=hw-test-key` · `BUG_MODE=0` · `MOCK_DELAY_MS=200` · `STUDENT_TAG=hw-3b-x8wala`
- service ใน `docker-compose.yml`: **`web` · `db` · `nginx` · `mock-ai-0` · `mock-ai-1`** (Dispatcher อยู่ใน process ของ `web`)
- NGINX โหมดจำลองใช้ `least_conn` + Failover และรูปแบบล็อก `hw` เดียวกับโหมด GPU เขียนที่ `hw/app/logs/nginx_access.log` (mount ออกนอก container)
- ชุดขนาด 30 ใบได้สถานะสุดท้ายครบภายใน **60 วินาที**

### ส่วนที่ 2 · บัญชีทดสอบ

รหัสผ่านทุกบัญชี `Hw-test-pass` (seed อัตโนมัติ ใช้ได้เฉพาะโหมดจำลอง · คงอยู่หลัง `POST /api/test/reset`)

| ชื่อผู้ใช้ | บทบาท | หน่วยงาน | ในเรื่องนี้คือ |
|---|---|---|---|
| `staff1` | ผู้ส่งงาน | `U1` | เลขานุการแผนกขาย |
| `staff2` | ผู้ส่งงาน | `U2` | เลขานุการแผนกที่ปรึกษา |
| `reviewer1` | ผู้ตรวจทาน | ทุกหน่วยงาน | หัวหน้าฝ่ายบุคคล |
| `admin1` | ผู้ดูแลระบบ | — | เจ้าหน้าที่ไอทีของบริษัท |

### ส่วนที่ 3 · ตัวประมวลผลจำลองและ API สำหรับทดสอบ

`mock-ai-0` และ `mock-ai-1` ใช้ API contract เดียวกับ vLLM (ส่วนที่ 2 ของเอกสารนี้ รวม `stream: true`) · หน่วง `MOCK_DELAY_MS` มิลลิวินาทีต่อคำขอ · ไม่ตรวจ Bearer (NGINX ตรวจแทน)

1. ชื่อไฟล์จาก header `X-Item-Filename` แปลงเป็นตัวพิมพ์เล็ก
   - มีคำว่า `poison` → HTTP `500` ทุกครั้ง
   - มีคำว่า `fail2` และ `X-Item-Attempt` เป็น `1` หรือ `2` → HTTP `500` · ครั้งที่ `3` ตอบปกติตามข้อ 2 (ใช้ header แทนตัวนับในหน่วยความจำ เพราะ NGINX อาจส่งแต่ละครั้งไปคนละ mock)
2. ตัดนามสกุลไฟล์ แล้วจับ `^i(\d+)_s(\d+)_t(\d+)(?:_.*)?$` (มีข้อความต่อท้ายได้ เช่น `i2_s21000_t21000_a.jpg`) · ชื่อแบบอื่น = `i2_s21000_t21000`
3. สร้าง `raw.text` = `{"items": [...], "total": ...}`
   - `items` มี I รายการ ชื่อ `ITEM 1` … · `qty` = `"1"` · ราคา I − 1 รายการแรก = ⌊S ÷ I⌋ รายการสุดท้าย = S − (I − 1) × ⌊S ÷ I⌋ (ผลรวมเท่ากับ S พอดี) · I = 0 → `items` ว่าง
   - ยอดเงินเขียนแบบใบเสร็จ CORD คั่นหลักพันด้วยจุด เช่น 21000 → `"21.000"` (ทดสอบการแปลงยอดเงินไปด้วย)
   - `t0` → `"total": null` · อื่น ๆ → `"total": "<T คั่นด้วยจุด>"`
4. `logprobs.content` = 3 token: ข้อความก่อนค่าของ `total` (`logprob` 0) · ค่าของ `total` ทั้งก้อน (`logprob` = ln 0.905) · ข้อความที่เหลือ (`logprob` 0) → `conf_pct` = ⌊0.905 × 100⌋ = **90** ทุกรายการ · `usage.completion_tokens` = จำนวน token จำลองตามความยาวข้อความ
5. `finish_reason` = `"stop"` เสมอ

**Test API** (เปิดเมื่อ `ENABLE_TEST_API=1` และต้องมี header `X-Test-Key: hw-test-key` ไม่เช่นนั้น `403`)

| API | ผล |
|---|---|
| `POST /api/test/reset` | หยุดหยิบงาน รอคำขอที่ส่งไปแล้วจบ ล้างชุดงาน รายการ ประวัติการแก้ผล และสถิติ upstream · คงบัญชีผู้ใช้ · ตั้ง `dispatcher_paused = false` · `urgent_streak = 0` · `last_dispatch_seq = 0` (เลข `data-seq` ถัดไปคือ 1) |
| `POST /api/test/dispatcher` body `{"paused": true}` หรือ `{"paused": false}` | หยุดหรือเปิด Dispatcher (ใช้ทดสอบ G4 และ G6: หยุด → ส่งชุด → เปิด) |

### ส่วนที่ 4 · หน้าเว็บ · `data-testid` · `data-*`

| หน้า | เส้นทาง | `data-testid` |
|---|---|---|
| เข้าสู่ระบบ | `/login` | `login-username` · `login-password` · `login-submit` · `login-error` |
| ส่งงาน | `/submit` | `submit-files` (`<input type="file" multiple accept="image/jpeg,image/png">`) · `submit-urgent` (checkbox) · `submit-send` · `submit-error` · (โจทย์นี้ input เป็นภาพ จึงใช้ `submit-files` ไม่มี `submit-text` ที่ใช้กับโจทย์ข้อความ) |
| ผล | `/results` | `result-row` (1 แถวต่อ 1 ใบ) · ปุ่ม `override-open` ในแถว (เห็นเฉพาะ `reviewer1`) |
| แก้ผล | กล่องโต้ตอบ | `override-status` (`<select>` OK/WARN/ALERT/INVALID/ERROR) · `override-reason` · `override-submit` · `override-error` |
| รายงานรายวัน | `/report` | `report-date` (`<input type="date">`) · `report-row` (1 แถวต่อ 1 หน่วยงาน) · `report-export-csv` |
| สถานะระบบ | `/telemetry` | `telemetry-pending` (ใบปกติ `QUEUED` + `PROCESSING`) · `upstream-row` (1 แถวต่อ 1 upstream) |
| ทุกหน้า | ท้ายหน้า | `build-stamp`: `STUDENT_TAG` · `AI_MODE` · รหัส commit แบบสั้น · เวลา UTC ของเซิร์ฟเวอร์ · instance id ของ Vast.ai เมื่อ `AI_MODE=gpu` |

| องค์ประกอบ | แอตทริบิวต์ |
|---|---|
| `result-row` | `data-item` (ชื่อไฟล์) · `data-unit` (`U1`/`U2`) · `data-urgent` (`true`/`false`) · `data-status` · `data-original-status` · `data-seq` (เลขลำดับที่ Dispatcher หยิบครั้งแรก เริ่มที่ 1 เพิ่มทีละ 1 ทั้งระบบ · ว่างเมื่อยังไม่ถูกหยิบ) · `data-attempts` (`0`–`3`) · `data-upstream` · `data-request-id` |
| `report-row` | `data-unit` · `data-ok-rate` (เช่น `80.0` หรือ `NA`) · `data-alert` (`red`/`none`) · `data-total` · `data-n-ok` · `data-n-warn` · `data-n-alert` · `data-n-invalid` · `data-n-error` |
| `upstream-row` | `data-upstream` (ค่าเดียวกับ `X-Upstream`) · `data-state` (`up`/`down`) · `data-count` (จำนวนคำตอบจาก upstream นี้ตั้งแต่ reset) |

- `/results` แสดงทุกรายการที่ผู้ใช้มีสิทธิ์เห็นในหน้าเดียว **ไม่แบ่งหน้า** (≥ 300 แถว) รายการใหม่อยู่บน · ในแถวแสดงภาพย่อ (ผ่าน API ที่ตรวจสิทธิ์) ยอดรวม จำนวนรายการ ผลรวมรายการ `conf_pct` และสถานะเป็นสี
- `/report` เปิดมาเป็นวันนี้ตามเวลา Asia/Bangkok · `total` = จำนวนใบที่ได้สถานะสุดท้ายแล้ว (`OK` + `WARN` + `ALERT` + `INVALID` + `ERROR`) · `data-alert="red"` เมื่อ `ok_rate` < 80.0
- คำขอที่ถูกปฏิเสธแสดงข้อความใน `submit-error` หรือ `override-error` และ **ไม่บันทึกรายการใดในชุดนั้น** · G6 ตอบ HTTP `429` พร้อม `Retry-After` ที่ API ส่งชุด
- ผู้ใช้ที่ไม่มีสิทธิ์เข้าหน้าใดถูกพากลับ `/login` หรือได้ `403`

### ส่วนที่ 5 · สิ่งที่ชุดทดสอบของผู้สอนตรวจ (หมวด V · 22 คะแนน · K14)

| รหัส | ทดสอบอะไร (ค่าของ ReceiptRush) | กติกา | คะแนน |
|---|---|---|---:|
| V1 | เปิดระบบได้ · `/api/health` · ล็อกอินครบ 4 บัญชี · รหัสผิดเข้าไม่ได้ · ใบปกติ (`i2_s21000_t21000`) ได้ `OK` | — | 1 |
| V2 | T = 499,999 · 500,000 · 500,001 → `OK` · `WARN` · `WARN` | R1 | 2 |
| V3 | ต่าง 999 · 1,000 · 1,001 ที่ T = 100,000 (ด้านขาดและด้านเกิน) → `OK` · `OK` · `WARN` | R2 | 2 |
| V4 | I = 0 · 1 · 2 → `ALERT` · `OK` · `OK` | R3 | 2 |
| V5 | T = `null` (`t0`) · 1 · 2 → `INVALID` · `OK` · `OK` | R4 | 2 |
| V6 | `i0_s0_t600000` → `ALERT` · `i0_s0_t0` → `INVALID` | G7 | 1 |
| V7 | ชุด 30 รับ / 31 ปฏิเสธ · ไฟล์พอดี 5 MB รับ / เกิน 1 ไบต์ปฏิเสธ | G1 · G2 | 1 |
| V8 | ชุดด่วน 5 รับ / 6 ปฏิเสธ · `data-urgent` ถูก | G3 | 1 |
| V9 | หยุด Dispatcher → ส่งปกติ 10 และด่วน 5 + 5 → เปิด → ไม่มีด่วนติดกันเกิน 4 ขณะมีปกติรอ และด่วนทุกใบถูกหยิบก่อนปกติใบที่ 3 | G4 | 1 |
| V10 | `fail2` ได้ผลปกติ `data-attempts` = 3 · `poison` ได้ `ERROR` `data-attempts` = 3 · ใบอื่นในชุดได้ผลครบ | G5 | 1 |
| V11 | หยุด Dispatcher → ค้าง 200 รับ · ใบที่ 201 ได้ 429 + `Retry-After: 60` · ชุดด่วนยังรับ | G6 | 1 |
| V12 | การแก้ผล: สิทธิ์ · เหตุผล 9 · 10 · 11 ตัวอักษร · สถานะเดิมยังอยู่ | G8 | 1 |
| V13 | อัตราปกติและสีแดงที่ 79.9 · 80.0 · 80.1 · ไม่นับ `INVALID` · เปลี่ยนตามการแก้ผล (1) · CSV คอลัมน์ถูกและตัวเลขตรง `report-row` (1) | G9 · G10 · G11 | 2 |
| V14 | `staff2` ไม่เห็นใบของ `U1` · `admin1` ส่งงานและแก้ผลไม่ได้ · `staff1` เปิด `/telemetry` ไม่ได้ | G12 | 1 |
| V15 | ส่ง 30 ใบ → `upstream-row` 2 แถว `data-count` > 0 ทั้งคู่ และ `nginx_access.log` มี upstream 2 ที่อยู่ | — | 1 |
| V16 | `docker compose stop mock-ai-1` → รอ 10 วินาที → ส่ง 20 ใบ → สถานะสุดท้ายไม่ใช่ `ERROR` ครบ 20 | — | 1 |
| V17 | เปิดด้วย `BUG_MODE=1` แล้วชุดทดสอบของผู้สอนไม่ผ่านอย่างน้อย 3 กติกา (ในกลุ่ม R1–R4 และ G3–G6) | — | 1 |

V2–V5: ถูกครบ 3 จุดได้ 2 · ผิด 1 จุดได้ 1 · ผิดตั้งแต่ 2 จุดได้ 0 · V13 ได้ส่วนละ 1 · ข้ออื่นต้องผ่านทุกเงื่อนไขในแถว
