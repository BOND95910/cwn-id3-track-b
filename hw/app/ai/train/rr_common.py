"""Shared pieces of the ReceiptRush AI pipeline (block B09): prepare_data.py · train_lora.py · eval_val.py.

Everything that must agree between training, validation, the hidden-set evaluation and the web lives here:

* the ONE prompt (system prompt + user text + image) used by Baseline, the trained model and the
  Serving benchmark (written to results/train/prompt.md by prepare_data.py)
* the training target built from CORD-v2 ``gt_parse`` and the ground truth T · I · S (spec section 6)
* the answer converter of DESIGN.md section 2.4 (raw.text + logprobs -> answer {total, n_items,
  sum_items, conf_pct}) — the same rules as web/lib/rules.ts (block B04)
* the metrics json_valid_pct · total_exact_pct · items_exact_pct (1 decimal, half-up)
* the image pre-processing (long side -> image_size, JPEG re-encode) shared by every caller
* a tiny random Qwen2-VL built offline + synthetic CORD-like receipts for ``--dry-run`` on CPU

Only the standard library is imported at module level; Pillow / torch / transformers are imported
lazily inside the functions that need them, so scoring predictions needs no torch.
"""

from __future__ import annotations

import datetime as _dt
import hashlib
import io
import json
import math
import os
import random
import re
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path
from typing import Any, Iterable

# ----------------------------------------------------------------------------------------------
# Constants of this assignment (spec 08 · README "ค่าที่ได้จาก nonce")
# ----------------------------------------------------------------------------------------------
TAG = os.environ.get("STUDENT_TAG", "hw-3b-x8wala")
NONCE = "x8waladvy29q"
SEED = int(hashlib.sha256(NONCE.encode()).hexdigest()[:8], 16)  # = 1507384246
assert SEED == 1507384246, SEED

BASE_MODEL = "Qwen/Qwen3-VL-2B-Instruct"
SERVED_MODEL_NAME = "receiptrush-vlm"  # vLLM --lora-modules receiptrush-vlm=<adapter/>
DATASET = "naver-clova-ix/cord-v2"
HF_SPLITS = {"train": "train", "validation": "val"}  # the ONLY splits ever opened (no "test")
EXPECTED_COUNTS = {"train": 800, "val": 100}
MAX_TOKENS = 512
JPEG_QUALITY = 92  # image re-encode used by every caller (training, eval, loadgen, web)

SYSTEM_PROMPT = (
    "Read the receipt image. Reply with exactly one JSON object and nothing else, keys in this order: "
    '{"items": [{"name": "...", "qty": "...", "price": "..."}], "total": "..."}. '
    "Copy every amount exactly as printed. If the total cannot be read, use \"total\": null."
)
USER_TEXT = "Read this receipt."


def prompt_sha256() -> str:
    return hashlib.sha256((SYSTEM_PROMPT + "\n" + USER_TEXT).encode("utf-8")).hexdigest()


def default_results_dir() -> Path:
    return Path(os.environ.get("RESULTS_DIR") or Path.home() / "hw" / "results" / "train").expanduser()


def default_data_dir() -> Path:
    return Path(os.environ.get("DATA_DIR") or Path.home() / "hw" / "data" / "cord-v2").expanduser()


def utc_now_iso() -> str:
    """UTC, ISO 8601 with milliseconds and a trailing Z (README: 2026-12-20T08:15:30.123Z)."""
    return _dt.datetime.now(_dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def sha256_file(path: str | os.PathLike, chunk: int = 1 << 20) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(chunk), b""):
            h.update(block)
    return h.hexdigest()


def round1(x: float | Decimal) -> float:
    """Half-up to 1 decimal (spec section 6 / G9)."""
    return float(Decimal(str(x)).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))


# ----------------------------------------------------------------------------------------------
# Chat messages (the same for HF training/eval and the vLLM request of DESIGN 2.2)
# ----------------------------------------------------------------------------------------------
def build_messages(answer: str | None = None) -> list[dict[str, Any]]:
    """System prompt + user [image, text] (+ assistant answer when training)."""
    msgs: list[dict[str, Any]] = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": [{"type": "image"}, {"type": "text", "text": USER_TEXT}]},
    ]
    if answer is not None:
        msgs.append({"role": "assistant", "content": [{"type": "text", "text": answer}]})
    return msgs


def openai_messages(data_url: str) -> list[dict[str, Any]]:
    """The OpenAI/vLLM form of build_messages() (DESIGN 2.2)."""
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": [{"type": "image_url", "image_url": {"url": data_url}},
                                     {"type": "text", "text": USER_TEXT}]},
    ]


# ----------------------------------------------------------------------------------------------
# Images: long side -> image_size (downscale only), RGB, JPEG re-encode (same bytes as a data URL)
# ----------------------------------------------------------------------------------------------
def prepare_image_bytes(src: str | os.PathLike | bytes, image_size: int) -> bytes:
    from PIL import Image

    img = Image.open(io.BytesIO(src) if isinstance(src, (bytes, bytearray)) else src)
    img.load()
    img = img.convert("RGB")
    if image_size and max(img.size) > image_size:
        scale = image_size / max(img.size)
        img = img.resize((max(1, round(img.width * scale)), max(1, round(img.height * scale))),
                         Image.BICUBIC)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=JPEG_QUALITY)
    return buf.getvalue()


def load_image(path: str | os.PathLike, image_size: int):
    """PIL image exactly as the model sees it at serving time (resize + JPEG round trip)."""
    from PIL import Image

    img = Image.open(io.BytesIO(prepare_image_bytes(path, image_size)))
    img.load()
    return img.convert("RGB")


def image_data_url(path: str | os.PathLike, image_size: int) -> str:
    import base64

    return "data:image/jpeg;base64," + base64.b64encode(prepare_image_bytes(path, image_size)).decode()


# ----------------------------------------------------------------------------------------------
# Amount normalisation (spec section 2 · DESIGN 2.4 step 4)
# ----------------------------------------------------------------------------------------------
def js_string(v: Any) -> str:
    """String(v) as JavaScript would print it, so Python and web/lib/rules.ts agree."""
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, int):
        return str(v)
    if isinstance(v, float):
        if not math.isfinite(v):
            return "NaN" if v != v else ("Infinity" if v > 0 else "-Infinity")
        if v.is_integer() and abs(v) < 1e21:
            return str(int(v))
        return repr(v)
    if isinstance(v, list):
        return ",".join("" if x is None else js_string(x) for x in v)
    if isinstance(v, dict):
        return "[object Object]"
    return str(v)


def norm_amount(v: Any) -> int | None:
    """Keep only 0-9 of String(v), read as an integer · no digit left or v is null -> None.

    "60.000" -> 60000 · "Rp 1,346,000" -> 1346000 · None -> None · "abc" -> None
    """
    if v is None:
        return None
    digits = re.sub(r"[^0-9]", "", js_string(v))
    return int(digits) if digits else None


# ----------------------------------------------------------------------------------------------
# CORD-v2 ground truth -> training target + truth {total, n_items, sum_items}
# ----------------------------------------------------------------------------------------------
def _first(v: Any) -> Any:
    """CORD stores some fields as a list of strings; use the first one."""
    if isinstance(v, list):
        return v[0] if v else None
    return v


def _as_list(x: Any) -> list[Any]:
    if x is None:
        return []
    return x if isinstance(x, list) else [x]


def _text(v: Any) -> str | None:
    v = _first(v)
    if v is None:
        return None
    return str(v).strip()


def cord_target(gt_parse: dict[str, Any]) -> dict[str, Any]:
    """gt_parse -> the JSON object the model must answer (spec section 4, key order fixed).

    items = the entries of gt_parse.menu (list, or one object when there is a single item) with the
    amounts copied as printed; total = gt_parse.total.total_price as printed (null if absent).
    """
    items = []
    for m in _as_list(gt_parse.get("menu")):
        if not isinstance(m, dict):
            continue
        items.append({"name": _text(m.get("nm")) or "",
                      "qty": _text(m.get("cnt")) or "1",
                      "price": _text(m.get("price"))})
    tot = gt_parse.get("total")
    tot = _first(tot) if isinstance(tot, list) else tot
    total = _text(tot.get("total_price")) if isinstance(tot, dict) else None
    return {"items": items, "total": total}


def target_text(target: dict[str, Any]) -> str:
    """The exact string the model is trained to produce (same spacing as the DESIGN 2.3 example)."""
    return json.dumps({"items": target["items"], "total": target["total"]}, ensure_ascii=False)


def truth_of(target: dict[str, Any]) -> dict[str, Any]:
    """T = norm(total_price) · I = number of menu items · S = Σ norm(price) (unparseable price = 0)."""
    items = target["items"]
    return {"total": norm_amount(target["total"]), "n_items": len(items),
            "sum_items": sum(norm_amount(it.get("price")) or 0 for it in items)}


# ----------------------------------------------------------------------------------------------
# DESIGN 2.4 · raw.text (+ logprobs) -> answer
# ----------------------------------------------------------------------------------------------
_TOTAL_VALUE_RE = re.compile(r'"total"\s*:\s*("[^"]*"|null|[0-9][0-9.,]*)')


def _reject_constant(name: str) -> Any:  # JSON.parse rejects NaN / Infinity
    raise ValueError(f"invalid JSON constant {name}")


def parse_json_answer(text: str) -> tuple[dict[str, Any] | None, str | None]:
    """Steps 3 + 5 without logprobs: -> ({total, n_items, sum_items}, None) or (None, error)."""
    s = (text or "").strip()
    if s.startswith("```") and s.endswith("```") and len(s) >= 6:  # one code fence layer
        inner = s[3:-3]
        nl = inner.find("\n")
        first = inner[:nl] if nl >= 0 else inner
        if nl >= 0 and re.fullmatch(r"[A-Za-z0-9_-]*\s*", first):
            inner = inner[nl + 1:]
        s = inner.strip()
    try:
        obj = json.loads(s, parse_constant=_reject_constant)
    except (ValueError, TypeError) as exc:
        return None, f"json_parse: {str(exc)[:80]}"
    if not isinstance(obj, dict):
        return None, "not_an_object"
    if "items" not in obj or "total" not in obj:
        return None, "missing_items_or_total"
    items = obj["items"]
    if isinstance(items, dict):
        items = [items]
    if not isinstance(items, list):
        return None, "items_not_array"
    total = obj["total"]
    if total is not None and (isinstance(total, bool) or not isinstance(total, (str, int, float))):
        return None, "total_bad_type"
    sum_items = 0
    for it in items:
        price = it.get("price") if isinstance(it, dict) else None
        sum_items += norm_amount(price) or 0
    return {"total": norm_amount(total), "n_items": len(items), "sum_items": sum_items}, None


def total_value_span(text: str) -> tuple[int, int] | None:
    """Character span [start, end) of the value of the LAST "total" key (inside the quotes / `null`)."""
    last = None
    for m in _TOTAL_VALUE_RE.finditer(text):
        last = m
    if last is None:
        return None
    start, end = last.span(1)
    if last.group(1).startswith('"'):
        start, end = start + 1, end - 1
    return start, end


def total_logprobs(text: str, content: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Tokens whose character span overlaps the span of the total value (DESIGN 2.4 step 6)."""
    span = total_value_span(text)
    if span is None:
        return []
    s0, s1 = span
    out, pos = [], 0
    for tok in content:
        piece = tok.get("token") or ""
        t0, t1 = pos, pos + len(piece)
        pos = t1
        if t0 < s1 and t1 > s0:  # overlaps [s0, s1)
            out.append({"token": piece, "logprob": float(tok.get("logprob", 0.0))})
    return out


def convert_response(text: str | None, finish_reason: str | None,
                     logprobs_content: list[dict[str, Any]] | None,
                     completion_tokens: int | None = None) -> tuple[dict[str, Any], dict[str, Any] | None, str | None]:
    """-> (raw, answer | None, error | None) exactly as DESIGN 2.4 (track B raw schema)."""
    text = text or ""
    lp = total_logprobs(text, logprobs_content) if logprobs_content is not None else []
    raw = {"text": text, "logprobs": lp, "completion_tokens": completion_tokens}
    if finish_reason == "length":
        return raw, None, "truncated_max_tokens"
    ans, err = parse_json_answer(text)
    if ans is None:
        return raw, None, err
    if logprobs_content is None:
        return raw, None, "no_logprobs"
    conf = math.exp(sum(t["logprob"] for t in lp))
    ans["conf_pct"] = max(0, min(100, math.floor(conf * 100)))
    return raw, {"total": ans["total"], "n_items": ans["n_items"], "sum_items": ans["sum_items"],
                 "conf_pct": ans["conf_pct"]}, None


def recompute_answer(raw: dict[str, Any], finish_reason: str | None = None) -> dict[str, Any] | None:
    """Recompute answer from a stored raw (raw.logprobs already holds only the total tokens)."""
    ans, _ = parse_json_answer(raw.get("text") or "")
    if ans is None or finish_reason == "length":
        return None
    conf = math.exp(sum(float(t["logprob"]) for t in raw.get("logprobs") or []))
    ans["conf_pct"] = max(0, min(100, math.floor(conf * 100)))
    return ans


# ----------------------------------------------------------------------------------------------
# Metrics (spec section 6) — answer null counts as wrong on every metric
# ----------------------------------------------------------------------------------------------
def compute_metrics(pairs: Iterable[tuple[dict[str, Any] | None, dict[str, Any]]]) -> dict[str, Any]:
    pairs = list(pairs)
    m = len(pairs)
    valid = sum(a is not None for a, _ in pairs)
    tot = sum(a is not None and a.get("total") == t["total"] for a, t in pairs)
    items = sum(a is not None and a.get("n_items") == t["n_items"] and a.get("sum_items") == t["sum_items"]
                for a, t in pairs)
    pct = (lambda k: round1(Decimal(k) * 100 / m) if m else 0.0)
    return {"M": m, "json_valid": valid, "total_exact": tot, "items_exact": items,
            "json_valid_pct": pct(valid), "total_exact_pct": pct(tot), "items_exact_pct": pct(items)}


# ----------------------------------------------------------------------------------------------
# Data files written by prepare_data.py
# ----------------------------------------------------------------------------------------------
def load_jsonl(path: str | os.PathLike) -> list[dict[str, Any]]:
    """Rows {"id", "image", "target", "truth", ...}; relative image paths resolve against the file."""
    path = Path(path)
    rows = []
    with open(path, encoding="utf-8") as f:
        for n, line in enumerate(f, 1):
            line = line.strip()
            if not line:
                continue
            row = json.loads(line)
            for key in ("id", "image", "target"):
                if key not in row:
                    raise ValueError(f"{path}:{n}: missing '{key}'")
            img = Path(row["image"])
            row["image"] = str(img if img.is_absolute() else (path.parent / img).resolve())
            row.setdefault("truth", truth_of(row["target"]))
            rows.append(row)
    return rows


def write_jsonl(path: str | os.PathLike, rows: Iterable[dict[str, Any]]) -> None:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    os.replace(tmp, path)


def set_all_seeds(seed: int) -> None:
    """Python · NumPy · torch (CPU + every CUDA device) · transformers — the same seed on every rank."""
    os.environ["PYTHONHASHSEED"] = str(seed)
    random.seed(seed)
    try:
        import numpy as np

        np.random.seed(seed % (2**32))
    except ImportError:
        pass
    try:
        import torch

        torch.manual_seed(seed)
        if torch.cuda.is_available():
            torch.cuda.manual_seed_all(seed)
        torch.backends.cudnn.deterministic = True
        torch.backends.cudnn.benchmark = False
    except ImportError:
        pass
    try:
        from transformers import set_seed

        set_seed(seed)
    except ImportError:
        pass


# ----------------------------------------------------------------------------------------------
# Local (transformers) greedy generation with per-token logprobs — same output fields as vLLM
# ----------------------------------------------------------------------------------------------
def hf_generate(model, processor, images: list, max_new_tokens: int = MAX_TOKENS) -> list[dict[str, Any]]:
    """Greedy decode a batch -> [{"text", "finish_reason", "logprobs": [{"token","logprob"}], "completion_tokens"}].

    logprob of each chosen token = log_softmax of the raw logits (greedy = argmax, temperature 0),
    recorded by a LogitsProcessor so no (steps x vocab) score tensor is kept in memory.
    """
    import torch
    from transformers import LogitsProcessor, LogitsProcessorList

    class _Recorder(LogitsProcessor):
        def __init__(self):
            self.steps: list[torch.Tensor] = []

        def __call__(self, input_ids, scores):
            self.steps.append(torch.log_softmax(scores.float(), dim=-1).max(dim=-1).values.cpu())
            return scores

    tok = processor.tokenizer
    old_side = tok.padding_side
    tok.padding_side = "left"
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token
    prompt = processor.apply_chat_template(build_messages(), tokenize=False, add_generation_prompt=True)
    enc = processor(text=[prompt] * len(images), images=images, padding=True, return_tensors="pt")
    tok.padding_side = old_side
    device = next(model.parameters()).device
    enc = {k: (v.to(device) if hasattr(v, "to") else v) for k, v in enc.items()}
    rec = _Recorder()
    gen_cfg = getattr(model, "generation_config", None)
    eos = getattr(gen_cfg, "eos_token_id", None) or tok.eos_token_id
    eos_ids = set(eos if isinstance(eos, (list, tuple)) else [eos])
    eos_ids.add(tok.eos_token_id)
    im_end = tok.convert_tokens_to_ids("<|im_end|>")
    if isinstance(im_end, int) and im_end >= 0 and im_end != tok.unk_token_id:
        eos_ids.add(im_end)
    eos_ids.discard(None)
    with torch.no_grad():
        out = model.generate(**enc, max_new_tokens=max_new_tokens, do_sample=False, num_beams=1,
                             temperature=None, top_p=None, top_k=None, repetition_penalty=1.0,
                             use_cache=True, eos_token_id=sorted(eos_ids), pad_token_id=tok.pad_token_id,
                             logits_processor=LogitsProcessorList([rec]))
    new = out[:, enc["input_ids"].shape[1]:].cpu()
    lps = torch.stack(rec.steps, dim=1) if rec.steps else torch.zeros((len(images), 0))
    results = []
    for i in range(new.shape[0]):
        ids, logp, finished = [], [], False
        for j, t in enumerate(new[i].tolist()):
            if t in eos_ids:
                finished = True
                break
            if t == tok.pad_token_id:
                continue
            ids.append(t)
            logp.append(float(lps[i, j]) if j < lps.shape[1] else 0.0)
        pieces = [tok.decode([t], skip_special_tokens=True) for t in ids]
        text = tok.decode(ids, skip_special_tokens=True)
        results.append({"text": text, "finish_reason": "stop" if finished else "length",
                        "logprobs": [{"token": p, "logprob": lp} for p, lp in zip(pieces, logp)],
                        "completion_tokens": len(ids) + (1 if finished else 0)})
    return results


# ----------------------------------------------------------------------------------------------
# --dry-run helpers: synthetic CORD-like receipts + tiny random Qwen2-VL built offline
# ----------------------------------------------------------------------------------------------
_NAMES = ["NASI GORENG", "ES TEH", "MIE AYAM", "KOPI SUSU", "AYAM BAKAR", "SOTO", "TAHU", "JUS JERUK"]


def synthetic_gt(rng: random.Random) -> dict[str, Any]:
    n = rng.randint(1, 4)
    menu, s = [], 0
    for _ in range(n):
        price = rng.randint(5, 60) * 1000
        s += price
        menu.append({"nm": rng.choice(_NAMES), "cnt": str(rng.randint(1, 3)), "price": f"{price:,}".replace(",", ".")})
    total = s if rng.random() < 0.85 else s + rng.randint(1, 9) * 1000
    gt = {"menu": menu if n > 1 else menu[0], "total": {"total_price": f"{total:,}".replace(",", ".")}}
    if rng.random() < 0.1:
        gt["total"] = {"cashprice": "100.000"}  # no total_price -> T = null
    return gt


def render_receipt(target: dict[str, Any], size: tuple[int, int] = (224, 308)):
    from PIL import Image, ImageDraw

    img = Image.new("RGB", size, "white")
    draw = ImageDraw.Draw(img)
    y = 8
    for it in target["items"]:
        draw.text((8, y), f"{it['qty']} {it['name'][:12]:<12} {it['price'] or ''}", fill="black")
        y += 18
    draw.text((8, y + 6), f"TOTAL {target['total'] or '-'}", fill="black")
    return img


def write_synthetic_split(out_dir: str | os.PathLike, prefix: str, n: int, seed: int) -> Path:
    """Synthetic receipts in the same JSONL format prepare_data.py writes (for --dry-run only)."""
    out_dir = Path(out_dir)
    (out_dir / "images").mkdir(parents=True, exist_ok=True)
    rng = random.Random(f"{seed}-{prefix}")
    rows = []
    for i in range(n):
        rid = f"{prefix}_{i:03d}"
        target = cord_target(synthetic_gt(rng))
        rel = f"images/{rid}.jpg"
        render_receipt(target).save(out_dir / rel, quality=90)
        rows.append({"id": rid, "split": prefix, "image": rel, "sha256": sha256_file(out_dir / rel),
                     "target": target, "truth": truth_of(target)})
    write_jsonl(out_dir / f"{prefix}.jsonl", rows)
    return out_dir / f"{prefix}.jsonl"


_TINY_CHAT_TEMPLATE = (
    "{% for message in messages %}"
    "{% if loop.first and message['role'] != 'system' %}<|im_start|>system\nYou are a helpful assistant.<|im_end|>\n{% endif %}"
    "<|im_start|>{{ message['role'] }}\n"
    "{% if message['content'] is string %}{{ message['content'] }}"
    "{% else %}{% for content in message['content'] %}"
    "{% if content['type'] == 'image' %}<|vision_start|><|image_pad|><|vision_end|>"
    "{% elif content['type'] == 'text' %}{{ content['text'] }}{% endif %}"
    "{% endfor %}{% endif %}<|im_end|>\n"
    "{% endfor %}"
    "{% if add_generation_prompt %}<|im_start|>assistant\n{% endif %}"
)
_TINY_SPECIALS = ["<|endoftext|>", "<|im_start|>", "<|im_end|>", "<|vision_start|>", "<|vision_end|>",
                  "<|image_pad|>", "<|video_pad|>"]


def build_tiny_vlm(out_dir: str | os.PathLike, seed: int = SEED) -> Path:
    """~1M-parameter random Qwen2-VL with a byte-level tokenizer, built offline (no download)."""
    import torch
    from tokenizers import Tokenizer, decoders, models, pre_tokenizers
    from transformers import (PreTrainedTokenizerFast, Qwen2VLConfig, Qwen2VLForConditionalGeneration,
                              Qwen2VLImageProcessor, Qwen2VLProcessor)

    out_dir = Path(out_dir)
    if (out_dir / "config.json").exists() and (out_dir / "tokenizer.json").exists():
        return out_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    byte_vocab = {ch: i for i, ch in enumerate(pre_tokenizers.ByteLevel.alphabet())}
    tok = Tokenizer(models.BPE(vocab=byte_vocab, merges=[]))
    tok.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False, use_regex=True)
    tok.decoder = decoders.ByteLevel()
    tokenizer = PreTrainedTokenizerFast(tokenizer_object=tok, eos_token="<|im_end|>", pad_token="<|endoftext|>",
                                        additional_special_tokens=_TINY_SPECIALS[1:],
                                        chat_template=_TINY_CHAT_TEMPLATE)
    tokenizer.add_special_tokens({"additional_special_tokens": _TINY_SPECIALS[1:]})
    ids = {t: tokenizer.convert_tokens_to_ids(t) for t in _TINY_SPECIALS}
    image_processor = Qwen2VLImageProcessor(min_pixels=56 * 56, max_pixels=224 * 308)
    extra = {}
    try:
        from transformers import Qwen2VLVideoProcessor

        extra["video_processor"] = Qwen2VLVideoProcessor()
    except ImportError:  # pragma: no cover
        pass
    processor = Qwen2VLProcessor(image_processor=image_processor, tokenizer=tokenizer,
                                 chat_template=_TINY_CHAT_TEMPLATE, **extra)
    torch.manual_seed(seed)
    config = Qwen2VLConfig(
        text_config=dict(
            vocab_size=len(tokenizer), hidden_size=64, intermediate_size=128, num_hidden_layers=2,
            num_attention_heads=4, num_key_value_heads=2, max_position_embeddings=4096,
            rope_parameters={"rope_type": "default", "rope_theta": 10000.0, "mrope_section": [2, 3, 3]},
            bos_token_id=ids["<|endoftext|>"], eos_token_id=ids["<|im_end|>"], pad_token_id=ids["<|endoftext|>"],
        ),
        vision_config=dict(depth=1, embed_dim=32, hidden_size=64, num_heads=2, mlp_ratio=2,
                           patch_size=14, spatial_merge_size=2, temporal_patch_size=2),
        image_token_id=ids["<|image_pad|>"], video_token_id=ids["<|video_pad|>"],
        vision_start_token_id=ids["<|vision_start|>"], vision_end_token_id=ids["<|vision_end|>"],
    )
    model = Qwen2VLForConditionalGeneration(config)
    model.generation_config.eos_token_id = ids["<|im_end|>"]
    model.generation_config.pad_token_id = ids["<|endoftext|>"]
    model.save_pretrained(out_dir)
    processor.save_pretrained(out_dir)
    return out_dir
