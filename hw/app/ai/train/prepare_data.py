#!/usr/bin/env python3
"""M1 · Download CORD-v2 and build the ReceiptRush train / validation sets (phase `setup`).

    HF_TOKEN=... python ai/train/prepare_data.py                     # -> $DATA_DIR + $RESULTS_DIR
    HF_TOKEN=... python ai/train/prepare_data.py --prefetch-model    # also cache Qwen/Qwen3-VL-2B-Instruct
    python ai/train/prepare_data.py --dry-run                        # offline: synthetic receipts, no network

* Opens ONLY the HF splits ``train`` (800) and ``validation`` (100) of naver-clova-ix/cord-v2 —
  the ``test`` split is never requested, so it is never downloaded or read.
* HF_TOKEN is read from the environment only and never written anywhere.
* Images are saved byte-for-byte as stored in the dataset, so ``sha256`` in split.json is the sha256
  of the original image file (K6). Resizing to ``image_size`` happens later, identically in
  training, evaluation and serving (rr_common.prepare_image_bytes).

Writes
  $DATA_DIR (default ~/hw/data/cord-v2):   images/ · train.jsonl · val.jsonl
  $RESULTS_DIR (default ~/hw/results/train): split.json · DATA-CARD.md · prompt.md
"""

from __future__ import annotations

import argparse
import io
import json
import os
import statistics
import sys
from collections import Counter
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
import rr_common as rc  # noqa: E402


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--data-dir", default=str(rc.default_data_dir()), help="images + train/val JSONL (env DATA_DIR)")
    p.add_argument("--results-dir", default=str(rc.default_results_dir()), help="env RESULTS_DIR")
    p.add_argument("--dataset", default=rc.DATASET)
    p.add_argument("--revision", default=None, help="dataset git revision (pin it for reproducibility)")
    p.add_argument("--prefetch-model", action="store_true", help=f"also download {rc.BASE_MODEL} into the HF cache")
    p.add_argument("--model", default=rc.BASE_MODEL)
    p.add_argument("--dry-run", action="store_true", help="synthetic receipts (16 train / 4 val), no network")
    return p.parse_args(argv)


def _ext(data: bytes) -> str:
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    return "img"


def download_split(args: argparse.Namespace, hf_split: str, prefix: str, data_dir: Path) -> list[dict[str, Any]]:
    from datasets import Image as HFImage
    from datasets import load_dataset

    token = os.environ.get("HF_TOKEN") or None
    ds = load_dataset(args.dataset, split=hf_split, token=token, revision=args.revision)
    ds = ds.cast_column("image", HFImage(decode=False))  # raw bytes -> sha256 of the original file
    (data_dir / "images").mkdir(parents=True, exist_ok=True)
    rows = []
    for i, ex in enumerate(ds):
        rid = f"{prefix}_{i:03d}"
        img = ex["image"]
        data = img.get("bytes")
        if data is None and img.get("path"):
            data = Path(img["path"]).read_bytes()
        if not data:
            raise SystemExit(f"{hf_split}[{i}]: image has no bytes")
        rel = f"images/{rid}.{_ext(data)}"
        (data_dir / rel).write_bytes(data)
        gt = json.loads(ex["ground_truth"])
        target = rc.cord_target(gt["gt_parse"])
        from PIL import Image

        with Image.open(io.BytesIO(data)) as im:
            w, h = im.size
        rows.append({"id": rid, "split": prefix, "image": rel, "sha256": rc.sha256_file(data_dir / rel),
                     "width": w, "height": h, "target": target, "truth": rc.truth_of(target)})
        if (i + 1) % 100 == 0:
            print(f"  {hf_split}: {i + 1}/{len(ds)}", flush=True)
    return rows


def check_rows(rows: list[dict[str, Any]]) -> None:
    """The training target, read back by the DESIGN 2.4 converter, must give exactly the truth."""
    for r in rows:
        ans, err = rc.parse_json_answer(rc.target_text(r["target"]))
        if ans != r["truth"]:
            raise SystemExit(f"{r['id']}: target does not convert back to truth ({err}): {ans} != {r['truth']}")


def _dist(values: list[int]) -> str:
    if not values:
        return "—"
    return (f"min {min(values):,} · median {statistics.median(values):,.0f} · "
            f"mean {statistics.mean(values):,.1f} · max {max(values):,}")


def data_card(splits: dict[str, list[dict[str, Any]]], args: argparse.Namespace) -> str:
    lines = [
        f"# DATA-CARD · ReceiptRush (ข้อ 8 · แทร็ก B · `{rc.TAG}`)",
        "",
        f"- แหล่งข้อมูล: [`{args.dataset}`](https://huggingface.co/datasets/{args.dataset}) · CC BY 4.0"
        + (" · **DRY-RUN: ข้อมูลสังเคราะห์ ไม่ใช่ CORD จริง**" if args.dry_run else ""),
        f"- revision: `{args.revision or 'main (ไม่ได้ pin)'}` · สร้างเมื่อ {rc.utc_now_iso()}",
        "- ใช้เฉพาะ split `train` (ทั้งหมด → ชุดเทรน) และ split `validation` (ทั้งหมด → ชุด validation "
        "สำหรับเลือก checkpoint) · **ไม่เปิด split `test` เลย** (สคริปต์ขอเฉพาะ 2 split นี้)",
        "- `split.json`: `id` + `sha256` ของไฟล์ภาพต้นฉบับ (ไบต์ตามที่เก็บใน Dataset ไม่ย่อ ไม่แปลง)",
        "- เฉลย: T = `gt_parse.total.total_price` · I = จำนวนรายการใน `gt_parse.menu` (object เดียว = 1) · "
        "S = ผลรวม `price` · แปลงยอดเงินด้วยการตัดทุกตัวอักษรที่ไม่ใช่ 0–9 (ไม่เหลือเลข = `null`, ราคาที่แปลงไม่ได้นับ 0)",
        "- คำตอบที่ใช้เทรน: `{\"items\": [{\"name\", \"qty\", \"price\"}], \"total\"}` คัดลอกข้อความตามเฉลย "
        "(ไม่มี `cnt` ใช้ `\"1\"`) · ตรวจแล้วทุกใบ: แปลงคำตอบเทรนด้วยตัวแปลง DESIGN 2.4 ได้ T · I · S ตรงกับเฉลย",
        "",
        "## จำนวนรายการ",
        "",
        "| split | ใบเสร็จ | รายการ (items) รวม | มี `total` (T ไม่เป็น null) | T เป็น null | "
        "S = T | \\|S − T\\| × 100 > T (R2) | T ≥ 500,000 (R1) | I = 0 (R3) |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for name, rows in splits.items():
        tr = [r["truth"] for r in rows]
        has_t = [t for t in tr if t["total"] is not None]
        lines.append(
            f"| {name} | {len(rows)} | {sum(t['n_items'] for t in tr)} | {len(has_t)} | {len(tr) - len(has_t)} | "
            f"{sum(t['sum_items'] == t['total'] for t in has_t)} | "
            f"{sum(abs(t['sum_items'] - t['total']) * 100 > t['total'] for t in has_t)} | "
            f"{sum(t['total'] >= 500000 for t in has_t)} | {sum(t['n_items'] == 0 for t in tr)} |")
    lines += ["", f"รวม {sum(len(r) for r in splits.values())} ใบ "
              f"(โจทย์กำหนด train {rc.EXPECTED_COUNTS['train']} · validation {rc.EXPECTED_COUNTS['val']})", "",
              "## การกระจายของช่อง", ""]
    for name, rows in splits.items():
        tr = [r["truth"] for r in rows]
        hist = Counter(min(t["n_items"], 10) for t in tr)
        lines += [f"### {name}", "",
                  f"- `total` (T): {_dist([t['total'] for t in tr if t['total'] is not None])}",
                  f"- `n_items` (I): {_dist([t['n_items'] for t in tr])}",
                  "- จำนวนใบตาม I: " + " · ".join(f"I={k if k < 10 else '10+'}: {hist[k]}" for k in sorted(hist)),
                  f"- `sum_items` (S): {_dist([t['sum_items'] for t in tr])}",
                  f"- ความยาวคำตอบเทรน (ตัวอักษร): {_dist([len(rc.target_text(r['target'])) for r in rows])}"]
        if rows and "width" in rows[0]:
            lines.append(f"- ขนาดภาพต้นฉบับ ด้านยาว (px): {_dist([max(r['width'], r['height']) for r in rows])}")
        lines.append("")
    return "\n".join(lines) + "\n"


def prompt_md() -> str:
    example = rc.target_text({"items": [{"name": "NASI GORENG", "qty": "1", "price": "25.000"},
                                        {"name": "ES TEH", "qty": "1", "price": "35.000"}], "total": "60.000"})
    return f"""# prompt.md · ReceiptRush (`{rc.TAG}`)

ชุดเดียวที่ใช้ทั้ง **Baseline** (`{rc.BASE_MODEL}` ไม่ใส่ adapter) · **โมเดลที่เทรน** (`{rc.SERVED_MODEL_NAME}`) ·
การเทรน · validation · การวัดชุดลับ และ Serving benchmark · โค้ดต้นฉบับ: `ai/train/rr_common.py`
(`SYSTEM_PROMPT` · `USER_TEXT`) · sha256(system + "\\n" + user) = `{rc.prompt_sha256()}`

## System prompt

```text
{rc.SYSTEM_PROMPT}
```

## ข้อความของผู้ใช้ (ภาพก่อน แล้วตามด้วยข้อความ)

```text
{rc.USER_TEXT}
```

## รูปแบบคำขอ (OpenAI Chat Completions ผ่าน NGINX :8080)

```json
{{"model": "{rc.SERVED_MODEL_NAME} | {rc.BASE_MODEL}", "temperature": 0, "max_tokens": {rc.MAX_TOKENS},
 "logprobs": true, "top_logprobs": 1,
 "messages": [
   {{"role": "system", "content": "<System prompt ด้านบน>"}},
   {{"role": "user", "content": [
     {{"type": "image_url", "image_url": {{"url": "data:image/jpeg;base64,..."}}}},
     {{"type": "text", "text": "{rc.USER_TEXT}"}}]}}]}}
```

- ภาพ: ย่อด้านยาวเป็น `image_size` (ค่าใน `train-config.json` · ไม่ขยายภาพเล็ก · BICUBIC) แปลงเป็น RGB
  แล้วเข้ารหัส JPEG quality {rc.JPEG_QUALITY} ก่อนส่ง (ตอนเทรนผ่านขั้นตอนเดียวกัน: `rr_common.prepare_image_bytes`)
- คำตอบที่คาดหวัง (และคำตอบที่ใช้เทรน) เป็น JSON 1 ก้อน เช่น

```json
{example}
```

- `answer` แปลงตาม DESIGN.md หัวข้อ 2.4 · `conf_pct` = ⌊exp(Σ logprob ของ token ค่าของ `total`) × 100⌋ (ไม่ให้โมเดลพิมพ์ความมั่นใจเอง)
"""


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    data_dir, results_dir = Path(args.data_dir).expanduser(), Path(args.results_dir).expanduser()
    data_dir.mkdir(parents=True, exist_ok=True)
    results_dir.mkdir(parents=True, exist_ok=True)

    splits: dict[str, list[dict[str, Any]]] = {}
    if args.dry_run:
        for prefix, n, seed in (("train", 16, 1), ("val", 4, 2)):
            splits[prefix] = rc.load_jsonl(rc.write_synthetic_split(data_dir, prefix, n, seed))
            for r in splits[prefix]:
                r["image"] = os.path.relpath(r["image"], data_dir)
    else:
        if not os.environ.get("HF_TOKEN"):
            print("WARNING: HF_TOKEN is not set — trying anonymous download", file=sys.stderr)
        if os.environ.get("HF_HUB_OFFLINE") == "1" or os.environ.get("HF_DATASETS_OFFLINE") == "1":
            print("WARNING: HF offline mode is set; download only works if the dataset is cached", file=sys.stderr)
        for hf_split, prefix in rc.HF_SPLITS.items():
            print(f"downloading {args.dataset} split={hf_split}", flush=True)
            rows = download_split(args, hf_split, prefix, data_dir)
            if len(rows) != rc.EXPECTED_COUNTS[prefix]:
                raise SystemExit(f"split {hf_split}: {len(rows)} rows, expected {rc.EXPECTED_COUNTS[prefix]}")
            splits[prefix] = rows

    for prefix, rows in splits.items():
        check_rows(rows)
        rc.write_jsonl(data_dir / f"{prefix}.jsonl", rows)
    all_sha = [r["sha256"] for rows in splits.values() for r in rows]
    if len(set(all_sha)) != len(all_sha):
        print("WARNING: duplicate image sha256 inside train/val", file=sys.stderr)

    split = {name: [{"id": r["id"], "sha256": r["sha256"]} for r in rows] for name, rows in splits.items()}
    (results_dir / "split.json").write_text(json.dumps(split, indent=1) + "\n", encoding="utf-8")
    (results_dir / "DATA-CARD.md").write_text(data_card(splits, args), encoding="utf-8")
    (results_dir / "prompt.md").write_text(prompt_md(), encoding="utf-8")
    print(f"train={len(splits['train'])} val={len(splits['val'])} -> {data_dir}")
    print(f"wrote {results_dir / 'split.json'} · DATA-CARD.md · prompt.md")

    if args.prefetch_model and not args.dry_run:
        from huggingface_hub import snapshot_download

        path = snapshot_download(args.model, token=os.environ.get("HF_TOKEN") or None)
        print(f"model cached at {path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
