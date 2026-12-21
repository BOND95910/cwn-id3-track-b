# prompt.md · ReceiptRush (`hw-3b-x8wala`)

ชุดเดียวที่ใช้ทั้ง **Baseline** (`Qwen/Qwen3-VL-2B-Instruct` ไม่ใส่ adapter) · **โมเดลที่เทรน** (`receiptrush-vlm`) ·
การเทรน · validation · การวัดชุดลับ และ Serving benchmark · โค้ดต้นฉบับ: `ai/train/rr_common.py`
(`SYSTEM_PROMPT` · `USER_TEXT`) · sha256(system + "\n" + user) = `f8d8290e4c877af973f8482bfb4fff63b110ac18a5aa0f743497c9cfdee62f01`

## System prompt

```text
Read the receipt image. Reply with exactly one JSON object and nothing else, keys in this order: {"items": [{"name": "...", "qty": "...", "price": "..."}], "total": "..."}. Copy every amount exactly as printed. If the total cannot be read, use "total": null.
```

## ข้อความของผู้ใช้ (ภาพก่อน แล้วตามด้วยข้อความ)

```text
Read this receipt.
```

## รูปแบบคำขอ (OpenAI Chat Completions ผ่าน NGINX :8080)

```json
{"model": "receiptrush-vlm | Qwen/Qwen3-VL-2B-Instruct", "temperature": 0, "max_tokens": 512,
 "logprobs": true, "top_logprobs": 1,
 "messages": [
   {"role": "system", "content": "<System prompt ด้านบน>"},
   {"role": "user", "content": [
     {"type": "image_url", "image_url": {"url": "data:image/jpeg;base64,..."}},
     {"type": "text", "text": "Read this receipt."}]}]}
```

- ภาพ: ย่อด้านยาวเป็น `image_size` (ค่าใน `train-config.json` · ไม่ขยายภาพเล็ก · BICUBIC) แปลงเป็น RGB
  แล้วเข้ารหัส JPEG quality 92 ก่อนส่ง (ตอนเทรนผ่านขั้นตอนเดียวกัน: `rr_common.prepare_image_bytes`)
- คำตอบที่คาดหวัง (และคำตอบที่ใช้เทรน) เป็น JSON 1 ก้อน เช่น

```json
{"items": [{"name": "NASI GORENG", "qty": "1", "price": "25.000"}, {"name": "ES TEH", "qty": "1", "price": "35.000"}], "total": "60.000"}
```

- `answer` แปลงตาม DESIGN.md หัวข้อ 2.4 · `conf_pct` = ⌊exp(Σ logprob ของ token ค่าของ `total`) × 100⌋ (ไม่ให้โมเดลพิมพ์ความมั่นใจเอง)
