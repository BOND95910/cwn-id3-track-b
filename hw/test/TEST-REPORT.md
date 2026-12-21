# TEST REPORT · ReceiptRush (ข้อ 8 · แทร็ก B) · ระยะ D4

> ไฟล์นี้สร้างด้วย `node test/e2e/make-report.mjs` จาก `test/e2e/results.json` (+ `results-g5slow.json`) · ตัวเลขทุกตัวมาจากผลรัน ไม่พิมพ์เอง · ประเภทความล้มเหลวมาจาก `test/e2e/classify.json` (ผู้ทดสอบตัดสิน)

- วันที่รัน: 2026-12-15 15:28:52 (Asia/Bangkok) · เวลารันรวม 7.0 นาที (รอบหลัก)
- สภาพแวดล้อม: Windows 11 · Docker Desktop · `docker compose -p cwn-b-e2e` ใน `hw/app` (`.env` จาก `.env.example`: `AI_MODE=mock` · `BUG_MODE=0` · `MOCK_DELAY_MS=200`) · URL `http://127.0.0.1:3430` · Playwright `@playwright/test` 1.65.0 · Chromium (revision 1254) · viewport 1280 × 800 · workers 1 · retries 0 · video on
- ลำดับรัน: รอบหลัก `npx playwright test receiptrush.spec.ts` (TC-FO-1 ข้อสุดท้าย) → รอบแยก `npx playwright test g5-slow.spec.ts` (TC-G5-7/8 ตั้ง `MOCK_DELAY_MS` แล้วคืน 200)
- หลังระยะ M (2026-12-21): TC-M-1/2 รันจากไฟล์ระยะ M ที่ commit แล้ว (`e2e/results-m.json`) แล้วเติมในแถวของข้อนั้น · สรุปจำนวน · X2 · X6 · X7 · ตัวเลขอื่นเป็นผลรอบ D4
- GIF: `node test/e2e/make-gifs.mjs` (10 fps · กว้าง 960 px · ≤ 20 วินาที · ≤ 3 MB) เริ่มที่จุด `rec-start` ของแต่ละข้อ (ขั้นเตรียมผ่าน API ไม่บันทึกตามแผน 2.1)

## สรุปจำนวน

| รายการ | จำนวน |
|---|---:|
| Test Case ทั้งหมด | 90 |
| ผ่าน | 88 |
| ไม่ผ่าน | 2 |
| ยังไม่รัน | 0 |
| ไม่ผ่าน · เว็บผิด | 1 |
| ไม่ผ่าน · แผนผิด | 1 |
| Must ผ่าน | 76/77 |
| Should ผ่าน | 12/13 |

## ผลรายข้อ

| รหัส | ระดับ | ผล | เวลา (s) | GIF | ประเภทและเหตุ (ข้อที่ไม่ผ่าน) |
|---|---|---|---:|---|---|
| TC-R1-1 | Must | ผ่าน | 3.9 | `hw/evidence/gif/TC-R1-1.gif` (881 KB · 5.3 s) |  |
| TC-R1-2 | Must | ผ่าน | 3.7 | `hw/evidence/gif/TC-R1-2.gif` (817 KB · 5.3 s) |  |
| TC-R1-3 | Must | ผ่าน | 3.7 | `hw/evidence/gif/TC-R1-3.gif` (874 KB · 5.3 s) |  |
| TC-R2-1 | Must | ผ่าน | 3.7 | `hw/evidence/gif/TC-R2-1.gif` (833 KB · 5.3 s) |  |
| TC-R2-2 | Must | ผ่าน | 3.7 | `hw/evidence/gif/TC-R2-2.gif` (820 KB · 5.3 s) |  |
| TC-R2-3 | Must | ผ่าน | 3.7 | `hw/evidence/gif/TC-R2-3.gif` (862 KB · 5.3 s) |  |
| TC-R2-4 | Must | ผ่าน | 3.7 | `hw/evidence/gif/TC-R2-4.gif` (776 KB · 5.4 s) |  |
| TC-R2-5 | Must | ผ่าน | 3.6 | `hw/evidence/gif/TC-R2-5.gif` (897 KB · 5.3 s) |  |
| TC-R2-6 | Must | ผ่าน | 3.7 | `hw/evidence/gif/TC-R2-6.gif` (887 KB · 5.3 s) |  |
| TC-R3-1 | Must | ผ่าน | 3.7 | `hw/evidence/gif/TC-R3-1.gif` (744 KB · 5.3 s) |  |
| TC-R3-2 | Must | ผ่าน | 3.6 | `hw/evidence/gif/TC-R3-2.gif` (814 KB · 5.2 s) |  |
| TC-R3-3 | Must | ผ่าน | 3.6 | `hw/evidence/gif/TC-R3-3.gif` (812 KB · 5.3 s) |  |
| TC-R4-1 | Must | ผ่าน | 3.7 | `hw/evidence/gif/TC-R4-1.gif` (819 KB · 5.3 s) |  |
| TC-R4-2 | Must | ผ่าน | 3.7 | `hw/evidence/gif/TC-R4-2.gif` (764 KB · 5.3 s) |  |
| TC-R4-3 | Must | ผ่าน | 3.6 | `hw/evidence/gif/TC-R4-3.gif` (788 KB · 5.3 s) |  |
| TC-PRI-1 | Must | ผ่าน | 3.6 | `hw/evidence/gif/TC-PRI-1.gif` (764 KB · 5.3 s) |  |
| TC-PRI-2 | Must | ผ่าน | 3.7 | `hw/evidence/gif/TC-PRI-2.gif` (689 KB · 5.3 s) |  |
| TC-MOCK-1 | Must | ผ่าน | 3.6 | `hw/evidence/gif/TC-MOCK-1.gif` (820 KB · 5.3 s) |  |
| TC-MOCK-2 | Should | ผ่าน | 3.6 | `hw/evidence/gif/TC-MOCK-2.gif` (853 KB · 5.2 s) |  |
| TC-AUTH-1 | Must | ผ่าน | 2.4 | `hw/evidence/gif/TC-AUTH-1.gif` (533 KB · 3.6 s) |  |
| TC-AUTH-2 | Must | ผ่าน | 1.9 | `hw/evidence/gif/TC-AUTH-2.gif` (258 KB · 3.1 s) |  |
| TC-G12-1 | Must | ผ่าน | 2.8 | `hw/evidence/gif/TC-G12-1.gif` (473 KB · 3.8 s) |  |
| TC-G12-2 | Must | ผ่าน | 2.7 | `hw/evidence/gif/TC-G12-2.gif` (438 KB · 3.1 s) |  |
| TC-G12-3 | Must | ผ่าน | 2.7 | `hw/evidence/gif/TC-G12-3.gif` (462 KB · 3.8 s) |  |
| TC-G12-4 | Must | ผ่าน | 5.9 | `hw/evidence/gif/TC-G12-4.gif` (281 KB · 5.4 s) |  |
| TC-G12-5 | Must | ไม่ผ่าน | 5.8 | `hw/evidence/gif/TC-G12-5.gif` (253 KB · 5.4 s) | **เว็บผิด** · (ค) staff2 ขอภาพของ U1 ได้ 404 `ไม่พบข้อมูล` แทน 403 · FR-02 และ DESIGN ส่วนที่ 4 กำหนดให้ผู้ไม่มีสิทธิ์ถูกพากลับ /login หรือได้ 403 · ไม่รั่วภาพ ((ก) 200 · (ข) 401 · (ง) 403 ตามที่คาด)<br>`Error: staff2 / expect(received).toBe(expected) // Object.is equality / Expected: 403` |
| TC-G1-1 | Must | ผ่าน | 3.2 | `hw/evidence/gif/TC-G1-1.gif` (539 KB · 4.3 s) |  |
| TC-G1-2 | Should | ผ่าน | 2.1 | `hw/evidence/gif/TC-G1-2.gif` (564 KB · 3.2 s) |  |
| TC-G1-3 | Should | ผ่าน | 2.0 | `hw/evidence/gif/TC-G1-3.gif` (681 KB · 3.2 s) |  |
| TC-G1-4 | Should | ผ่าน | 2.2 | `hw/evidence/gif/TC-G1-4.gif` (1265 KB · 3.3 s) |  |
| TC-G1-5 | Must | ผ่าน | 2.3 | `hw/evidence/gif/TC-G1-5.gif` (1577 KB · 3.2 s) |  |
| TC-G1-6 | Must | ผ่าน | 2.2 | `hw/evidence/gif/TC-G1-6.gif` (415 KB · 3.2 s) |  |
| TC-G2-1 | Must | ผ่าน | 3.8 | `hw/evidence/gif/TC-G2-1.gif` (975 KB · 5.4 s) |  |
| TC-G2-2 | Must | ผ่าน | 2.1 | `hw/evidence/gif/TC-G2-2.gif` (613 KB · 3.3 s) |  |
| TC-G2-3 | Must | ผ่าน | 2.1 | `hw/evidence/gif/TC-G2-3.gif` (378 KB · 3.2 s) |  |
| TC-G2-4 | Must | ผ่าน | 2.1 | `hw/evidence/gif/TC-G2-4.gif` (368 KB · 3.3 s) |  |
| TC-G2-5 | Must | ผ่าน | 2.0 | `hw/evidence/gif/TC-G2-5.gif` (379 KB · 3.2 s) |  |
| TC-G3-1 | Must | ผ่าน | 2.1 | `hw/evidence/gif/TC-G3-1.gif` (749 KB · 3.3 s) |  |
| TC-G3-2 | Must | ผ่าน | 2.1 | `hw/evidence/gif/TC-G3-2.gif` (756 KB · 3.3 s) |  |
| TC-G3-3 | Must | ผ่าน | 2.1 | `hw/evidence/gif/TC-G3-3.gif` (394 KB · 3.2 s) |  |
| TC-Q-1 | Must | ผ่าน | 2.1 | `hw/evidence/gif/TC-Q-1.gif` (858 KB · 3.8 s) |  |
| TC-G4-1 | Must | ผ่าน | 3.9 | `hw/evidence/gif/TC-G4-1.gif` (1249 KB · 3.6 s) |  |
| TC-G4-2 | Must | ผ่าน | 3.2 | `hw/evidence/gif/TC-G4-2.gif` (956 KB · 3.7 s) |  |
| TC-G5-1 | Must | ผ่าน | 3.7 | `hw/evidence/gif/TC-G5-1.gif` (1342 KB · 5.3 s) |  |
| TC-G5-2 | Must | ผ่าน | 4.8 | `hw/evidence/gif/TC-G5-2.gif` (890 KB · 5.8 s) |  |
| TC-G5-3 | Must | ผ่าน | 10.2 | `hw/evidence/gif/TC-G5-3.gif` (588 KB · 14.3 s) |  |
| TC-G5-4 | Must | ผ่าน | 6.2 | `hw/evidence/gif/TC-G5-4.gif` (355 KB · 7.1 s) |  |
| TC-G5-5 | Must | ผ่าน | 6.2 | `hw/evidence/gif/TC-G5-5.gif` (365 KB · 7.1 s) |  |
| TC-G5-6 | Must | ผ่าน | 6.1 | `hw/evidence/gif/TC-G5-6.gif` (351 KB · 7 s) |  |
| TC-G5-7 | Should | ผ่าน | 70.5 | `hw/evidence/gif/TC-G5-7.gif` (2801 KB · 19.5 s · เร่ง ×3.48 · เข้ารหัสใหม่จาก GIF เดิม 3,009,842 → 2,868,348 ไบต์ ให้ไม่เกิน 3,000,000 ไบต์ · สีเท่าเดิม 63 สี เฟรมและขนาดภาพเท่าเดิม) |  |
| TC-G5-8 | Should | ผ่าน | 194.5 | `hw/evidence/gif/TC-G5-8.gif` (2477 KB · 19.5 s · เร่ง ×9.83) |  |
| TC-G6-1 | Must | ผ่าน | 2.9 | `hw/evidence/gif/TC-G6-1.gif` (1313 KB · 4.3 s) |  |
| TC-G6-2 | Must | ผ่าน | 3.2 | `hw/evidence/gif/TC-G6-2.gif` (1405 KB · 4.3 s) |  |
| TC-G6-3 | Must | ผ่าน | 3.1 | `hw/evidence/gif/TC-G6-3.gif` (1454 KB · 4.3 s) |  |
| TC-G6-4 | Must | ผ่าน | 3.1 | `hw/evidence/gif/TC-G6-4.gif` (1468 KB · 4.3 s) |  |
| TC-G6-5 | Must | ผ่าน | 3.0 | `hw/evidence/gif/TC-G6-5.gif` (1284 KB · 4.3 s) |  |
| TC-G6-6 | Must | ผ่าน | 3.2 | `hw/evidence/gif/TC-G6-6.gif` (1284 KB · 4.3 s) |  |
| TC-G6-7 | Must | ผ่าน | 3.3 | `hw/evidence/gif/TC-G6-7.gif` (813 KB · 4.2 s) |  |
| TC-G8-1 | Must | ผ่าน | 2.8 | `hw/evidence/gif/TC-G8-1.gif` (545 KB · 3.8 s) |  |
| TC-G8-2 | Must | ผ่าน | 6.2 | `hw/evidence/gif/TC-G8-2.gif` (478 KB · 6.2 s) |  |
| TC-G8-3 | Must | ผ่าน | 2.7 | `hw/evidence/gif/TC-G8-3.gif` (458 KB · 3.5 s) |  |
| TC-G8-4 | Should | ผ่าน | 2.7 | `hw/evidence/gif/TC-G8-4.gif` (543 KB · 3.8 s) |  |
| TC-G8-5 | Should | ผ่าน | 2.6 | `hw/evidence/gif/TC-G8-5.gif` (501 KB · 3.5 s) |  |
| TC-G8-6 | Must | ผ่าน | 4.4 | `hw/evidence/gif/TC-G8-6.gif` (650 KB · 5.5 s) |  |
| TC-RPT-1 | Must | ผ่าน | 2.7 | `hw/evidence/gif/TC-RPT-1.gif` (593 KB · 3.6 s) |  |
| TC-G9-1 | Must | ผ่าน | 3.1 | `hw/evidence/gif/TC-G9-1.gif` (538 KB · 3.6 s) |  |
| TC-G9-2 | Must | ผ่าน | 3.1 | `hw/evidence/gif/TC-G9-2.gif` (584 KB · 3.7 s) |  |
| TC-G9-3 | Must | ผ่าน | 3.2 | `hw/evidence/gif/TC-G9-3.gif` (574 KB · 3.7 s) |  |
| TC-G9-4 | Must | ผ่าน | 6.1 | `hw/evidence/gif/TC-G9-4.gif` (356 KB · 7 s) |  |
| TC-G10-1 | Must | ผ่าน | 10.1 | `hw/evidence/gif/TC-G10-1.gif` (703 KB · 3.9 s) |  |
| TC-G10-2 | Must | ผ่าน | 2.6 | `hw/evidence/gif/TC-G10-2.gif` (620 KB · 3.6 s) |  |
| TC-G10-3 | Must | ผ่าน | 10.2 | `hw/evidence/gif/TC-G10-3.gif` (762 KB · 3.9 s) |  |
| TC-G10-4 | Must | ผ่าน | 3.4 | `hw/evidence/gif/TC-G10-4.gif` (866 KB · 3.9 s) |  |
| TC-G11-1 | Must | ผ่าน | 6.3 | `hw/evidence/gif/TC-G11-1.gif` (651 KB · 5.4 s) |  |
| TC-RES-1 | Must | ผ่าน | 3.7 | `hw/evidence/gif/TC-RES-1.gif` (1219 KB · 5.2 s) |  |
| TC-RES-2 | Must | ผ่าน | 21.0 | `hw/evidence/gif/TC-RES-2.gif` (2135 KB · 5.3 s) |  |
| TC-RES-3 | Should | ไม่ผ่าน | 4.2 | `hw/evidence/gif/TC-RES-3.gif` (942 KB · 4.7 s) | **แผนผิด** · แผนวัด background-color ของแถว แต่ FR-08 / DESIGN ส่วนที่ 4 กำหนดเพียง "สถานะเป็นสี" · เว็บใส่สีที่ป้ายสถานะ: แถวทุกสถานะ rgba(0, 0, 0, 0) ส่วนป้าย WARN · ALERT · INVALID · ERROR ต่างจาก OK ทั้ง 4 (ค่าใน annotation `colors` ของ results.json)<br>`Error: row background WARN vs OK rgba(0, 0, 0, 0) / expect(received).not.toBe(expected) // Object.is equality / Expected: not "rgba(0, 0, 0, 0)"` |
| TC-TEL-1 | Must | ผ่าน | 2.2 | `hw/evidence/gif/TC-TEL-1.gif` (493 KB · 3.3 s) |  |
| TC-LB-1 | Must | ผ่าน | 8.7 | `hw/evidence/gif/TC-LB-1.gif` (1927 KB · 8.4 s) |  |
| TC-FO-1 | Must | ผ่าน | 65.4 | `hw/evidence/gif/TC-FO-1.gif` (2735 KB · 19.5 s · เร่ง ×1.2) |  |
| TC-PERF-1 | Must | ผ่าน | 5.5 | `hw/evidence/gif/TC-PERF-1.gif` (2898 KB · 6.3 s) |  |
| TC-BS-1 | Must | ผ่าน | 2.5 | `hw/evidence/gif/TC-BS-1.gif` (557 KB · 3.6 s) |  |
| TC-ENV-1 | Must | ผ่าน | 5.0 | `hw/evidence/gif/TC-ENV-1.gif` (387 KB · 4.8 s) |  |
| TC-ENV-2 | Should | ผ่าน | 4.8 | `hw/evidence/gif/TC-ENV-2.gif` (263 KB · 4.6 s) |  |
| TC-SEC-1 | Must | ผ่าน | 5.6 | `hw/evidence/gif/TC-SEC-1.gif` (477 KB · 6 s) |  |
| TC-AMT-1 | Must | ผ่าน | 6.4 | `hw/evidence/gif/TC-AMT-1.gif` (368 KB · 7.3 s) |  |
| TC-PARSE-4 | Must | ผ่าน | 6.2 | `hw/evidence/gif/TC-PARSE-4.gif` (372 KB · 7.2 s) |  |
| TC-CONF-1 | Should | ผ่าน | 6.2 | `hw/evidence/gif/TC-CONF-1.gif` (375 KB · 7.1 s) |  |
| TC-M-1 | Should | ผ่าน | 5.2 | `hw/evidence/gif/TC-M-1.gif` (98 KB · 4.7 s) | รันหลังระยะ M (2026-12-21 · `e2e/results-m.json`) จากไฟล์ที่ commit แล้ว (`a6d0612`) |
| TC-M-2 | Should | ผ่าน | 5.2 | `hw/evidence/gif/TC-M-2.gif` (82 KB · 4.5 s) | รันหลังระยะ M (2026-12-21 · `e2e/results-m.json`) จากไฟล์ที่ commit แล้ว (`a6d0612`) |

## Exit Criteria (TEST-PLAN หัวข้อ 6)

| ข้อ | เงื่อนไข | ค่าที่วัดได้ | ผล |
|---|---|---|---|
| X1 | Must ผ่าน 100% | 76/77 ในรอบ D4 · 77/77 หลังแก้ TC-G12-5 (`0fb0334` · ดูหัวข้อแก้และตรวจซ้ำท้ายรายงาน) | **ไม่ผ่าน** ในรอบ D4 → **ผ่าน** หลังแก้ |
| X2 | Should ผ่าน ≥ 90% (≥ 12/13) | 12/13 (TC-M-1 · TC-M-2 รันหลังระยะ M) | **ผ่าน** |
| X3 | ข้อบกพร่องรุนแรงสูงที่เปิด = 0 · ปานกลาง ≤ 2 | สูง 0 · ปานกลาง 0 · ต่ำ 1 (TC-G12-5: ไม่รั่วข้อมูล ผิดเฉพาะรหัส HTTP) | **ผ่าน** |
| X4 | ชุด 30 ใบ ≤ 60 วินาที · health ≤ 600 วินาที | TC-PERF-1 3.3 วินาที · health 41 วินาที | **ผ่าน** |
| X5 | รันชุดเต็ม 2 รอบ ผลตรงกัน 100% | รอบ 2 (`results-run2*.json` · ไม่บันทึกวิดีโอ): 90/90 ข้อได้ผลเดียวกับรอบ 1 | **ผ่าน** |
| X6 | GIF 90/90 · ≤ 20 s · ≤ 3 MB | 90/90 · เกินเพดาน 0 · ใหญ่สุด 2,967,721 ไบต์ · รวม 75,640,646 ไบต์ | **ผ่าน** |
| X7 | FR 16/16 · BR 16/16 · US Must 20/20 มี TC ที่ผ่าน | FR 16/16 · BR 16/16 · US Must 20/20 | **ผ่าน** |

## ข้อผิดของแผน (แผนผิด) ที่พบระหว่างรัน · ไม่แก้ `TEST-PLAN.md` ตามกติกา

| ที่ | ข้อผิดของแผน | หลักฐาน | สคริปต์ทำอย่างไร |
|---|---|---|---|
| TC-RES-3 | ผลที่คาดวัด `background-color` ของ `result-row` แต่ FR-08 และ DESIGN ส่วนที่ 4 กำหนดแค่ "สถานะเป็นสี" ไม่ได้บอกว่าต้องเป็นสีพื้นของแถว | แถวทุกสถานะ `rgba(0, 0, 0, 0)` · ป้ายสถานะ (`.st`) พื้น OK `rgb(227, 246, 233)` · WARN `rgb(255, 243, 214)` · ALERT `rgb(253, 232, 230)` · INVALID `rgb(239, 233, 253)` · ERROR `rgb(122, 39, 26)` ต่างจาก OK ครบ 4 (annotation `colors` ใน `results.json`) | assertion คงตามแผน → ไม่ผ่าน (แผนผิด) · ควรแก้แผนให้วัดสีของป้ายสถานะ |
| TC-RES-2 (ขั้นเตรียม) | `SEED(staff1, 180)` ต่อด้วย `SEED(staff2, 120)` ทันทีเกินเพดาน G6 (ใบปกติค้างรวม 300 > 200) | รอบลองครั้งแรก: `SEED staff2 batch 1` ได้ `429` `คิวงานปกติเต็ม (ค้าง 173 ใบ …)` | รอคิวของ `staff1` จบ (`WAITQ`) ก่อน `SEED(staff2)` · ผลที่คาดเดิมทั้งหมด |
| หัวข้อ 3 ข้อมูลทดสอบ | อ้างไฟล์ `i2_s21000_t21000_ok.jpg` (G2) และ `_p01`–`_p09` (G6) ที่ `make_fixtures.py` ไม่สร้าง | รอบลองครั้งแรก 11 ข้อ (TC-G2-1–5 · TC-G6-1–6) ล้มด้วย `ENOENT` (สคริปต์ผิด แก้แล้ว) | สร้างสำเนาภาพฐาน `_01` ตามชื่อเหล่านั้นใน `test/e2e/fixtures/` ตอนโหลด `helpers.ts` (mock อ่านเฉพาะชื่อไฟล์) |
| TC-BS-1 | เทียบ `data-commit` กับ `git rev-parse --short HEAD` ตอนรัน แต่เว็บอ่าน commit ตอน container เริ่ม · มี commit ใหม่หลังเปิดระบบจะไม่ตรงทั้งที่เว็บไม่ผิด | รอบลอง: `data-commit` `1b4cb77` · HEAD `aa41eda` (มี commit เพิ่มระหว่างทดสอบ) | รอบจริงเปิดระบบใหม่ด้วย `env-up.sh` ก่อนรัน · แผนควรระบุว่าห้าม commit ระหว่างเปิดระบบกับรัน TC-BS-1 |
| TC-G5-7/8 (ขั้นเตรียมและคืนค่า) | แผนสั่ง `docker compose up -d --force-recreate mock-ai-0 mock-ai-1` แต่ไม่ restart NGINX · mock ที่สร้างใหม่สลับ IP กันได้ แล้ว NGINX ยังใช้ที่อยู่เดิมของ upstream หนึ่ง | ล็อกรอบ D4 ของ TC-G5-7: `172.25.0.3:8002, 172.25.0.3:8001\|0.000, 59.038` (ที่อยู่เก่าต่อไม่ได้ รอดเพราะ failover) · หลังคืนค่า 200 ทุกคำขอไป `172.25.0.3:8002` ตัวเดียว ขณะ mock-ai-0 อยู่ที่ `172.25.0.2` · หลัง `docker compose -p cwn-b-e2e restart nginx` คำขอกระจายไป `172.25.0.2:8001` และ `172.25.0.3:8002` | รอบ D4 TC-G5-7/8 ผ่าน (failover ช่วย) · restart NGINX หลังรอบนั้น แล้วเพิ่ม `restart nginx` ต่อจาก recreate ใน `g5-slow.spec.ts` สำหรับรอบถัดไป (รอบที่ 2 และ D5) |

## วิธีรันที่ต่างจากตัวอักษรของแผน (ผลที่คาดไม่เปลี่ยน)

- ทุกคำสั่ง compose ใช้ `-p cwn-b-e2e` (เครื่องนี้มีโปรเจกต์ compose อื่น) · TC-ENV-1 จับเวลาด้วย `test/e2e/env-up.sh` (`cp .env.example .env && docker compose -p cwn-b-e2e up -d --build` แล้ววน `GET /api/health`) ผลอยู่ที่ `test/e2e/env-up.json` แล้ว Test Case อ่านไฟล์นั้น + ตรวจ `ps --services` · `.env` · health ซ้ำ
- Test Case ชนิด unit (TC-G5-3–6 · TC-G9-4 · TC-AMT-1 · TC-PARSE-4 · TC-CONF-1) ห่อด้วย Playwright `test()` รัน `npm test -- -t <TC>` ใน `hw/app/web` ด้วย `child_process` ตรวจ exit code 0 และ `Tests 1 passed` แล้วแสดงคำสั่งและผลในหน้าเพื่อให้ GIF บันทึก · ส่ง `BUG_MODE` ค่าเดียวกับ container `web` ให้ process ของ unit test
- Test Case ชนิด terminal (TC-ENV-1 · TC-ENV-2 · TC-SEC-1) รันคำสั่งจริงด้วย `child_process` แล้วแสดงผลในหน้า · ไม่พิมพ์ค่า key (TC-SEC-1 อ่าน `AI_API_KEY` จาก env ใน container · TC-ENV-2 แสดงเป็น `$TEST_KEY`)
- `LOGIN(u)` ล้าง cookie ก่อนทุกครั้ง (เท่ากับออกจากระบบ) · "context ที่ 2" ของ TC-G6-7 · TC-LB-1 · TC-FO-1 ทำในหน้าเดิมหลังล้าง cookie เพื่อให้ได้วิดีโอเดียวต่อข้อ
- `WAITQ` อ่าน HTML ของ `/results` ด้วย cookie ของ `reviewer1` · `SEED` ใช้ภาพฐาน `i2_s21000_t21000_01.jpg` แล้วตั้งชื่อใน multipart (ช่อง `files` และ `urgent=true` เหมือนที่หน้า `/submit` ส่ง)
- TC-G5-7/8: ตั้ง `MOCK_DELAY_MS` ด้วยตัวแปร env ของ shell ตอน `docker compose -p cwn-b-e2e up -d --force-recreate mock-ai-0 mock-ai-1` (compose ให้ env ของ shell ชนะ `.env`) จึงไม่ต้องแก้ `.env` · ตรวจ `printenv MOCK_DELAY_MS` ใน mock ทั้งคู่ก่อนเริ่ม · คืนค่า 200 ใน `finally` · ส่วนที่บันทึกคือ `staff1` เฝ้าแถวที่ `/results` ตลอดช่วงรอ (แทน `WAITQ` ผ่าน API) GIF จึงเร่งด้วย `setpts` (ตัวคูณในตาราง)

## ภาคผนวก · หลังแก้ข้อบกพร่อง TC-G12-5 (เขียนเพิ่มด้วยมือ ต่อจากรายงานที่สคริปต์สร้าง)

ตารางข้างบนเป็นผลรอบ D4 ที่ commit `aa41eda` และคงไว้ตามที่รัน · ส่วนนี้บันทึกการแก้และการตรวจซ้ำ

| ขั้น | ที่ | ผล |
|---|---|---|
| ข้อบกพร่อง | TC-G12-5 รอบ 1 และรอบ 2 | `staff2` ขอภาพของ `U1` ได้ `404` · FR-02 กำหนด `403` หรือพากลับ `/login` |
| แก้ | commit `0fb0334` (`web/app/api/items/[id]/image/route.ts`) | รายการของแผนกอื่นตอบ `403` · ไม่มีรายการตอบ `404` เหมือนเดิม |
| ตรวจซ้ำข้อเดียว | `e2e/results-retest-g12-5.json` · GIF `hw/evidence/gif/TC-G12-5-retest.gif` | ผ่าน: `staff1` 200 · ไม่ล็อกอิน 401 · `staff2` 403 · `admin1` 403 |
| รันชุดหลักซ้ำทั้งชุด (ไม่บันทึกวิดีโอ) | `e2e/results-postfix.json` (88 ข้อของ `receiptrush.spec.ts`) | ผ่าน 85 · ไม่ผ่าน 1 (TC-RES-3 แผนผิดเดิม) · ยังไม่รัน 2 (TC-M-1/2) · เทียบรอบ D4 ต่างกันข้อเดียวคือ TC-G12-5 ไม่ผ่าน → ผ่าน |
| smoke test ของระยะ B | `app/scripts/smoke_test.py` (แก้ V14 ให้คาด `403` อย่างเดียว) | 16/16 (V16 รันด้วย `COMPOSE_PROJECT_NAME=cwn-b-e2e`) |
| ข้อบกพร่องจากรีวิวไขว้ 16 ธ.ค. (ไม่มี Test Case ในแผน) | ยอด `total` 20 หลัก (`i1_s1_t99999999999999999999.jpg`) เกินช่วง `bigint` → บันทึกผลไม่ได้ รายการค้าง `PROCESSING` ตลอด · แก้ commit `08be365` ให้นับเป็นการส่งล้มเหลวตาม G5 | smoke V10 เพิ่มไฟล์นี้: ก่อนแก้ FAIL (หมดเวลา 5/6 จบ) · หลังแก้ PASS (`ERROR` `attempts=3`) · smoke 16/16 · Playwright ชุดหลัก ผ่าน 85 · TC-RES-3 แผนผิดเดิม · ยังไม่รัน 2 |

Exit Criteria ที่เปลี่ยนหลังแก้: **X1** Must 77/77 → ผ่าน · **X3** ข้อบกพร่องที่เปิด 0 → ผ่าน · X2 · X6 · X7 ผ่านหลัง TC-M-1/2 รันหลังระยะ M (2026-12-21 · `e2e/results-m.json`) · TC-G5-7/8 (`g5-slow.spec.ts`) ไม่ได้รันซ้ำ เพราะการแก้แตะเฉพาะ route ภาพ
