# DATA-CARD · ReceiptRush (ข้อ 8 · แทร็ก B · `hw-3b-x8wala`)

- แหล่งข้อมูล: [`naver-clova-ix/cord-v2`](https://huggingface.co/datasets/naver-clova-ix/cord-v2) · CC BY 4.0
- revision: `main (ไม่ได้ pin)` · สร้างเมื่อ 2026-12-21T04:44:12.507Z
- ใช้เฉพาะ split `train` (ทั้งหมด → ชุดเทรน) และ split `validation` (ทั้งหมด → ชุด validation สำหรับเลือก checkpoint) · **ไม่เปิด split `test` เลย** (สคริปต์ขอเฉพาะ 2 split นี้)
- `split.json`: `id` + `sha256` ของไฟล์ภาพต้นฉบับ (ไบต์ตามที่เก็บใน Dataset ไม่ย่อ ไม่แปลง)
- เฉลย: T = `gt_parse.total.total_price` · I = จำนวนรายการใน `gt_parse.menu` (object เดียว = 1) · S = ผลรวม `price` · แปลงยอดเงินด้วยการตัดทุกตัวอักษรที่ไม่ใช่ 0–9 (ไม่เหลือเลข = `null`, ราคาที่แปลงไม่ได้นับ 0)
- คำตอบที่ใช้เทรน: `{"items": [{"name", "qty", "price"}], "total"}` คัดลอกข้อความตามเฉลย (ไม่มี `cnt` ใช้ `"1"`) · ตรวจแล้วทุกใบ: แปลงคำตอบเทรนด้วยตัวแปลง DESIGN 2.4 ได้ T · I · S ตรงกับเฉลย

## จำนวนรายการ

| split | ใบเสร็จ | รายการ (items) รวม | มี `total` (T ไม่เป็น null) | T เป็น null | S = T | \|S − T\| × 100 > T (R2) | T ≥ 500,000 (R1) | I = 0 (R3) |
|---|---|---|---|---|---|---|---|---|
| train | 800 | 2105 | 779 | 21 | 406 | 369 | 83 | 0 |
| val | 100 | 221 | 98 | 2 | 53 | 45 | 4 | 0 |

รวม 900 ใบ (โจทย์กำหนด train 800 · validation 100)

## การกระจายของช่อง

### train

- `total` (T): min 3,100 · median 49,000 · mean 728,840.7 · max 97,500,000
- `n_items` (I): min 1 · median 2 · mean 2.6 · max 22
- จำนวนใบตาม I: I=1: 346 · I=2: 173 · I=3: 115 · I=4: 52 · I=5: 35 · I=6: 31 · I=7: 15 · I=8: 5 · I=9: 4 · I=10+: 24
- `sum_items` (S): min 0 · median 46,364 · mean 677,560.2 · max 97,500,000
- ความยาวคำตอบเทรน (ตัวอักษร): min 71 · median 144 · mean 187.5 · max 1,348
- ขนาดภาพต้นฉบับ ด้านยาว (px): min 364 · median 1,296 · mean 1,573.3 · max 4,224

### val

- `total` (T): min 6,000 · median 42,250 · mean 232,139.3 · max 7,000,000
- `n_items` (I): min 1 · median 2 · mean 2.2 · max 11
- จำนวนใบตาม I: I=1: 46 · I=2: 27 · I=3: 11 · I=4: 7 · I=5: 4 · I=6: 1 · I=7: 2 · I=9: 1 · I=10+: 1
- `sum_items` (S): min 0 · median 41,182 · mean 220,040.8 · max 7,000,000
- ความยาวคำตอบเทรน (ตัวอักษร): min 77 · median 138 · mean 161.1 · max 686
- ขนาดภาพต้นฉบับ ด้านยาว (px): min 648 · median 1,296 · mean 1,587.0 · max 4,224

