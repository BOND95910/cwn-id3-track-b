#!/usr/bin/env python3
"""M2 · LoRA fine-tuning of Qwen/Qwen3-VL-2B-Instruct on CORD-v2 (train 800) with DDP on 2 GPUs.

    # phase `train` on the rented box (2 GPUs, one process per GPU)
    torchrun --standalone --nproc_per_node 2 ai/train/train_lora.py \
        --image-size 1024 --max-pixels 1048576 --lora-r 16 --lora-alpha 32 \
        --learning-rate 1e-4 --epochs 3 --batch-size 16 --per-device-batch-size 2
    # CPU smoke test: tiny random VLM built offline + synthetic receipts (no download, no GPU)
    python ai/train/train_lora.py --dry-run
    torchrun --standalone --nproc_per_node 2 ai/train/train_lora.py --dry-run      # 2 CPU ranks (gloo)

Every value is an argument (defaults = B02's decision, ai/train/DECISION.md: image_size 1024 ·
max_pixels 1048576 (min 65536) · LoRA r16/alpha32/dropout0.05 · lr 1e-4 cosine · 3 epochs ·
2 per GPU x accum 4 x 2 GPU = global 16). The script:

* seeds Python · NumPy · torch · CUDA · transformers with ``--seed`` (default SEED = 1507384246) on
  every rank, and shuffles the data with the same seed (identical order on every rank, disjoint shards)
* trains LoRA on the language model only (vision tower frozen) with a hand-written DDP loop:
  ``--batch-size`` is the GLOBAL batch per optimizer step; grad accumulation =
  batch_size / (per_device_batch_size x world_size); linear warm-up for ``--warmup-steps`` optimizer
  steps (an integer — transformers 5 dropped warmup_ratio) then cosine decay
* stops by itself before ``--time-budget-min`` (env TIME_BUDGET_MIN, counted from process start):
  before every optimizer step it checks that one more step + one validation pass + saving still fit
* after every epoch (and after an early stop) evaluates the validation split: teacher-forced
  ``val_loss`` and ``val_metric`` = total_exact_pct of greedy answers (max_new_tokens 512) parsed by the
  DESIGN.md 2.4 converter (rr_common.convert_response) — and keeps that epoch's adapter
* selects the checkpoint with the best validation total_exact_pct (tie: lower val_loss, then earlier)

Writes to ``--results-dir`` (env RESULTS_DIR, default ~/hw/results/train):
  train-log.csv  tag,ts_utc,step,epoch,train_loss,lr,gpu_mem_mb   (1 line per optimizer step, flushed live)
  val-log.csv    tag,ts_utc,epoch,step,val_loss,val_metric        (1 line per epoch)
  curves.png · train-config.json · model-card.json · adapter/ · weights/adapter.tar.gz (Release asset)
and per-epoch checkpoints + validation predictions to ``--output-dir`` (env RUN_DIR, default ~/hw/runs/train).

Do NOT set HF_HUB_OFFLINE=1 for this script (README) — download the base model in phase `setup`
with ``prepare_data.py --prefetch-model``; the cache is then reused without network traffic.
"""

from __future__ import annotations

import time

T_START = time.time()  # the time budget counts from process start (before the heavy imports)

import argparse  # noqa: E402
import contextlib  # noqa: E402
import csv  # noqa: E402
import gzip  # noqa: E402
import io  # noqa: E402
import json  # noqa: E402
import logging  # noqa: E402
import math  # noqa: E402
import os  # noqa: E402
import random  # noqa: E402
import shutil  # noqa: E402
import sys  # noqa: E402
import tarfile  # noqa: E402
from datetime import timedelta  # noqa: E402
from pathlib import Path  # noqa: E402
from typing import Any  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent))
import rr_common as rc  # noqa: E402

LOG = logging.getLogger("train_lora")
TRAIN_LOG_HEADER = ["tag", "ts_utc", "step", "epoch", "train_loss", "lr", "gpu_mem_mb"]
VAL_LOG_HEADER = ["tag", "ts_utc", "epoch", "step", "val_loss", "val_metric"]
# LoRA on the language model only; matches transformers 4.x and 5.x module names of Qwen-VL models.
# An explicit name list (not a regex) keeps adapter_config.json simple for vLLM --enable-lora; the Qwen-VL
# vision towers use other names (qkv / proj / fc1 / linear_fc1 ...) and are excluded explicitly as well.
LORA_TARGETS = {
    "language": ["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
    "attention": ["q_proj", "k_proj", "v_proj", "o_proj"],
}
LORA_EXCLUDE = r".*(?:visual|vision).*"


# ----------------------------------------------------------------------------------------------
# Arguments
# ----------------------------------------------------------------------------------------------
def _env_float(name: str, default: float) -> float:
    try:
        return float(os.environ.get(name, default))
    except ValueError:
        return default


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    g = p.add_argument_group("data / model / output")
    g.add_argument("--model", default=rc.BASE_MODEL, help="HF id or local path of the base VLM")
    g.add_argument("--data-dir", default=str(rc.default_data_dir()), help="output of prepare_data.py (env DATA_DIR)")
    g.add_argument("--train-file", help="default: <data-dir>/train.jsonl")
    g.add_argument("--val-file", help="default: <data-dir>/val.jsonl")
    g.add_argument("--results-dir", default=str(rc.default_results_dir()), help="env RESULTS_DIR")
    g.add_argument("--output-dir", default=os.environ.get("RUN_DIR") or str(Path.home() / "hw" / "runs" / "train"),
                   help="per-epoch checkpoints + validation predictions (env RUN_DIR)")
    g.add_argument("--tag", default=rc.TAG, help="written in every line of train-log.csv / val-log.csv")
    g.add_argument("--image-size", type=int, default=1024, help="long side of the image in pixels (downscale only)")
    g.add_argument("--max-pixels", type=int, default=1048576, help="Qwen-VL processor max_pixels (0 = model default)")
    g.add_argument("--min-pixels", type=int, default=65536, help="Qwen-VL processor min_pixels (0 = model default)")
    g.add_argument("--attn-implementation", default="sdpa", help="sdpa | flash_attention_2 | eager")

    g = p.add_argument_group("optimisation")
    g.add_argument("--epochs", type=int, default=3)
    g.add_argument("--batch-size", type=int, default=16, help="GLOBAL effective batch per optimizer step")
    g.add_argument("--per-device-batch-size", type=int, default=2)
    g.add_argument("--learning-rate", type=float, default=1e-4)
    g.add_argument("--lr-scheduler", choices=["cosine", "linear", "constant"], default="cosine")
    g.add_argument("--warmup-steps", type=int, default=10, help="optimizer steps of linear warm-up (integer)")
    g.add_argument("--weight-decay", type=float, default=0.0)
    g.add_argument("--max-grad-norm", type=float, default=1.0)
    g.add_argument("--precision", choices=["auto", "bf16", "fp16", "fp32"], default="auto")
    g.add_argument("--no-gradient-checkpointing", dest="gradient_checkpointing", action="store_false")
    g.add_argument("--seed", type=int, default=rc.SEED)
    g.add_argument("--num-workers", type=int, default=2, help="dataloader workers per rank")
    g.add_argument("--max-steps", type=int, default=0, help=">0: stop after this many optimizer steps (debug)")

    g = p.add_argument_group("LoRA")
    g.add_argument("--lora-r", type=int, default=16)
    g.add_argument("--lora-alpha", type=int, default=32, help="0 = 2 x lora_r")
    g.add_argument("--lora-dropout", type=float, default=0.05)
    g.add_argument("--lora-target", default="language", help="'language' · 'attention' · or a regex over module names")

    g = p.add_argument_group("time budget / validation")
    g.add_argument("--time-budget-min", type=float, default=_env_float("TIME_BUDGET_MIN", 50.0),
                   help="hard stop (minutes from process start) incl. validation and saving (env TIME_BUDGET_MIN)")
    g.add_argument("--val-reserve-min", type=float, default=4.0,
                   help="time kept for one validation pass before the first one has been measured")
    g.add_argument("--save-reserve-sec", type=float, default=60.0, help="time kept for saving/packaging")
    g.add_argument("--val-batch-size", type=int, default=8, help="images per generate() call per rank")
    g.add_argument("--val-max-new-tokens", type=int, default=rc.MAX_TOKENS)
    g.add_argument("--val-limit", type=int, default=0, help=">0: validate on the first N receipts only (debug)")
    g.add_argument("--val-at-start", action="store_true", help="also validate the base model before training (epoch 0)")
    g.add_argument("--dry-run", action="store_true",
                   help="CPU smoke test: tiny random Qwen2-VL built offline + synthetic receipts, a few steps")
    args = p.parse_args(argv)

    if args.dry_run:
        base = Path(args.output_dir) / "_dryrun"
        args.results_dir = str(Path(args.results_dir) / "_dryrun") if "RESULTS_DIR" not in os.environ \
            else args.results_dir
        args.data_dir = str(base / "data")
        args.train_file = args.val_file = None
        args.output_dir = str(base / "run")
        args.precision = "fp32"
        args.num_workers = 0
        args.image_size = min(args.image_size, 320)
        args.batch_size = 4 if args.batch_size in (8, 16) else args.batch_size
        args.max_pixels = args.min_pixels = 0  # tiny offline processor keeps its own limits
        args.warmup_steps = min(args.warmup_steps, 1)
        args.val_batch_size = 2
        args.val_max_new_tokens = min(args.val_max_new_tokens, 24)
        args.val_reserve_min = min(args.val_reserve_min, 0.5)
        args.save_reserve_sec = min(args.save_reserve_sec, 5.0)
        args.attn_implementation = "sdpa"
    args.train_file = args.train_file or str(Path(args.data_dir) / "train.jsonl")
    args.val_file = args.val_file or str(Path(args.data_dir) / "val.jsonl")
    if args.lora_alpha <= 0:
        args.lora_alpha = 2 * args.lora_r
    for name in ("epochs", "batch_size", "per_device_batch_size", "lora_r", "image_size", "val_batch_size"):
        if getattr(args, name) <= 0:
            p.error(f"--{name.replace('_', '-')} must be > 0")
    if args.warmup_steps < 0:
        p.error("--warmup-steps must be >= 0")
    return args


# ----------------------------------------------------------------------------------------------
# Distributed helpers
# ----------------------------------------------------------------------------------------------
def dist_env() -> tuple[int, int, int]:
    return int(os.environ.get("WORLD_SIZE", 1)), int(os.environ.get("RANK", 0)), int(os.environ.get("LOCAL_RANK", 0))


def init_distributed(world: int, local_rank: int, use_cuda: bool):
    import torch
    import torch.distributed as dist

    if use_cuda:
        if world > torch.cuda.device_count():
            raise SystemExit(f"{world} processes but only {torch.cuda.device_count()} visible GPU(s)")
        torch.cuda.set_device(local_rank)
        device = torch.device("cuda", local_rank)
    else:
        device = torch.device("cpu")
    if world > 1 and not dist.is_initialized():
        # long timeout: ranks wait for each other while one finishes its share of validation generate()
        dist.init_process_group("nccl" if use_cuda else "gloo", timeout=timedelta(minutes=60))
    return device


def all_reduce(values: list[float], op: str = "sum") -> list[float]:
    import torch
    import torch.distributed as dist

    if not (dist.is_available() and dist.is_initialized()):
        return values
    backend = dist.get_backend()
    dev = torch.device("cuda", torch.cuda.current_device()) if backend == "nccl" else torch.device("cpu")
    t = torch.tensor(values, dtype=torch.float64, device=dev)
    dist.all_reduce(t, op=dist.ReduceOp.MAX if op == "max" else dist.ReduceOp.SUM)
    return t.cpu().tolist()


def gather_objects(obj: Any) -> list[Any]:
    import torch.distributed as dist

    if not (dist.is_available() and dist.is_initialized()):
        return [obj]
    out: list[Any] = [None] * dist.get_world_size()
    dist.all_gather_object(out, obj)
    return out


def barrier() -> None:
    import torch.distributed as dist

    if dist.is_available() and dist.is_initialized():
        dist.barrier()


# ----------------------------------------------------------------------------------------------
# Data
# ----------------------------------------------------------------------------------------------
class ReceiptDataset:
    """JSONL row -> {"image", "prompt_text", "full_text"} with the chat template applied."""

    def __init__(self, rows: list[dict[str, Any]], processor, image_size: int):
        self.rows, self.processor, self.image_size = rows, processor, image_size
        self.prompt_text = processor.apply_chat_template(rc.build_messages(), tokenize=False, add_generation_prompt=True)

    def __len__(self) -> int:
        return len(self.rows)

    def __getitem__(self, idx: int) -> dict[str, Any]:
        row = self.rows[idx]
        full_text = self.processor.apply_chat_template(
            rc.build_messages(rc.target_text(row["target"])), tokenize=False, add_generation_prompt=False)
        if not full_text.startswith(self.prompt_text):
            raise ValueError("chat template: the generation prompt is not a prefix of prompt+answer")
        return {"image": rc.load_image(row["image"], self.image_size), "prompt_text": self.prompt_text,
                "full_text": full_text, "id": row["id"]}


class ReceiptCollator:
    """Images + texts through the processor; loss only on the assistant answer (+ its end token)."""

    def __init__(self, processor):
        self.processor = processor
        self.tok = processor.tokenizer
        if self.tok.pad_token is None:
            self.tok.pad_token = self.tok.eos_token

    def __call__(self, batch: list[dict[str, Any]]) -> dict[str, Any]:
        import torch

        self.tok.padding_side = "right"
        enc = self.processor(text=[b["full_text"] for b in batch], images=[b["image"] for b in batch],
                             padding=True, return_tensors="pt")
        labels = enc["input_ids"].clone()
        labels[enc["attention_mask"] == 0] = -100
        for i, b in enumerate(batch):
            suffix_ids = self.tok(b["full_text"][len(b["prompt_text"]):], add_special_tokens=False)["input_ids"]
            length = int(enc["attention_mask"][i].sum())
            start = length - len(suffix_ids)
            if start <= 0 or enc["input_ids"][i, start:length].tolist() != suffix_ids:
                # the tokenizer merged across the prompt/answer boundary: measure the prompt directly
                start = self.processor(text=[b["prompt_text"]], images=[b["image"]],
                                       return_tensors="pt")["input_ids"].shape[1]
            labels[i, :start] = -100
        if not torch.any(labels != -100):
            raise ValueError("batch has no supervised tokens")
        enc["labels"] = labels
        return dict(enc)


def epoch_order(n: int, epoch: int, seed: int, global_bs: int, rank: int, world: int) -> tuple[list[int], int]:
    """This rank's sample order for one epoch (same shuffle on every rank, disjoint shards).

    The epoch is padded by wrapping around to a whole number of optimizer steps, like DistributedSampler.
    """
    idx = list(range(n))
    random.Random(seed + epoch).shuffle(idx)
    steps = math.ceil(n / global_bs)
    idx = [idx[k % n] for k in range(steps * global_bs)]
    mine: list[int] = []
    for s in range(steps):
        mine += idx[s * global_bs:(s + 1) * global_bs][rank::world]
    return mine, steps


# ----------------------------------------------------------------------------------------------
# Model
# ----------------------------------------------------------------------------------------------
def resolve_dtype(precision: str, use_cuda: bool):
    import torch

    if precision == "auto":
        if use_cuda:
            return torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
        return torch.float32
    return {"bf16": torch.bfloat16, "fp16": torch.float16, "fp32": torch.float32}[precision]


def load_processor(model_path: str, args: argparse.Namespace):
    from transformers import AutoProcessor

    kwargs: dict[str, Any] = {"trust_remote_code": True}
    if args.max_pixels > 0:
        kwargs["max_pixels"] = args.max_pixels
    if getattr(args, "min_pixels", 0) > 0:
        kwargs["min_pixels"] = args.min_pixels
    try:
        return AutoProcessor.from_pretrained(model_path, **kwargs)
    except (TypeError, ValueError):
        kwargs.pop("max_pixels", None)
        kwargs.pop("min_pixels", None)
        return AutoProcessor.from_pretrained(model_path, **kwargs)


def load_base_model(model_path: str, args: argparse.Namespace, dtype):
    import transformers

    try:
        from transformers import AutoModelForImageTextToText as AutoVLM
    except ImportError:  # transformers < 4.46
        from transformers import AutoModelForVision2Seq as AutoVLM
    kwargs: dict[str, Any] = {"trust_remote_code": True, "attn_implementation": args.attn_implementation}
    kwargs["dtype" if int(transformers.__version__.split(".")[0]) >= 5 else "torch_dtype"] = dtype
    model = AutoVLM.from_pretrained(model_path, **kwargs)
    for cfg in (model.config, getattr(model.config, "text_config", None)):
        if cfg is not None:
            cfg.use_cache = False
    return model


def add_lora(model, args: argparse.Namespace):
    import inspect

    from peft import LoraConfig, get_peft_model

    kwargs: dict[str, Any] = {"r": args.lora_r, "lora_alpha": args.lora_alpha, "lora_dropout": args.lora_dropout,
                              "target_modules": LORA_TARGETS.get(args.lora_target, args.lora_target),
                              "bias": "none", "task_type": "CAUSAL_LM"}
    if args.lora_target in LORA_TARGETS and "exclude_modules" in inspect.signature(LoraConfig).parameters:
        kwargs["exclude_modules"] = LORA_EXCLUDE
    model = get_peft_model(model, LoraConfig(**kwargs))
    bad = [n for n, p in model.named_parameters() if p.requires_grad and ("visual" in n or "vision" in n)]
    if bad and args.lora_target in LORA_TARGETS:
        raise SystemExit(f"LoRA landed on the vision tower: {bad[:3]}")
    if args.gradient_checkpointing:
        gc_kwargs = {"gradient_checkpointing_kwargs": {"use_reentrant": False}}
        enable = getattr(model, "activation_checkpointing_enable", None)
        if enable is not None:  # transformers >= 5.x name
            try:
                enable(**gc_kwargs)
            except TypeError:
                enable()
        else:
            model.gradient_checkpointing_enable(**gc_kwargs)
        model.enable_input_require_grads()
    return model


def lr_at(step: int, total: int, args: argparse.Namespace) -> float:
    """LR multiplier for optimizer step `step` (0-based): linear warm-up, then cosine / linear / constant."""
    if args.warmup_steps > 0 and step < args.warmup_steps:
        return (step + 1) / args.warmup_steps
    if args.lr_scheduler == "constant":
        return 1.0
    progress = (step - args.warmup_steps) / max(1, total - args.warmup_steps)
    progress = min(max(progress, 0.0), 1.0)
    if args.lr_scheduler == "linear":
        return 1.0 - progress
    return 0.5 * (1.0 + math.cos(math.pi * progress))


def to_device(batch: dict[str, Any], device) -> dict[str, Any]:
    return {k: (v.to(device, non_blocking=True) if hasattr(v, "to") else v) for k, v in batch.items()}


# ----------------------------------------------------------------------------------------------
# Validation: val_loss (teacher forcing) + total_exact_pct (greedy generate + DESIGN 2.4 converter)
# ----------------------------------------------------------------------------------------------
def validate(model, processor, rows: list[dict[str, Any]], args: argparse.Namespace, device, dtype,
             rank: int, world: int, epoch_label: str) -> tuple[float, dict[str, Any], list[dict[str, Any]]]:
    import torch

    use_amp = device.type == "cuda" and dtype != torch.float32
    was_training = model.training
    model.eval()
    shard = rows[rank::world]
    ds = ReceiptDataset(shard, processor, args.image_size)
    collate = ReceiptCollator(processor)
    loss_sum, tok_sum = 0.0, 0
    with torch.no_grad():
        for i in range(len(shard)):
            batch = to_device(collate([ds[i]]), device)
            with torch.autocast(device_type=device.type, dtype=dtype, enabled=use_amp):
                out = model(**batch)
            n_tok = int((batch["labels"][:, 1:] != -100).sum())
            loss_sum += float(out.loss) * n_tok
            tok_sum += n_tok
    preds: list[dict[str, Any]] = []
    for i in range(0, len(shard), args.val_batch_size):
        chunk = shard[i:i + args.val_batch_size]
        images = [rc.load_image(r["image"], args.image_size) for r in chunk]
        t_send = rc.utc_now_iso()
        with torch.autocast(device_type=device.type, dtype=dtype, enabled=use_amp):
            results = rc.hf_generate(model, processor, images, max_new_tokens=args.val_max_new_tokens)
        t_recv = rc.utc_now_iso()
        for row, res in zip(chunk, results):
            raw, answer, err = rc.convert_response(res["text"], res["finish_reason"], res["logprobs"],
                                                   res["completion_tokens"])
            preds.append({"tag": args.tag, "id": row["id"], "model": "trained", "request_id": None,
                          "x_upstream": None, "t_send": t_send, "t_recv": t_recv, "status": 200, "raw": raw,
                          "answer": answer, "truth": row["truth"], "error": err, "checkpoint": epoch_label,
                          "backend": "hf-train"})
    loss_sum, tok_sum = all_reduce([loss_sum, float(tok_sum)])
    order = {r["id"]: k for k, r in enumerate(rows)}
    all_preds = sorted((p for part in gather_objects(preds) for p in part), key=lambda p: order[p["id"]])
    metrics = rc.compute_metrics((p["answer"], p["truth"]) for p in all_preds)
    if was_training:
        model.train()
    return loss_sum / max(tok_sum, 1.0), metrics, all_preds


# ----------------------------------------------------------------------------------------------
# Output files
# ----------------------------------------------------------------------------------------------
class CsvLog:
    def __init__(self, path: Path, header: list[str]):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.f = open(path, "w", newline="", encoding="utf-8")
        self.w = csv.writer(self.f)
        self.w.writerow(header)
        self.f.flush()

    def row(self, values: list[Any]) -> None:
        self.w.writerow(values)
        self.f.flush()
        os.fsync(self.f.fileno())

    def close(self) -> None:
        self.f.close()


def read_csv(path: Path) -> list[dict[str, str]]:
    if not path.exists():
        return []
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def _label_points(xs: list[float], ys: list[float], best) -> list[tuple[float, float]]:
    """Selective direct labels: every point when there are few, otherwise only the best and the last."""
    pts = list(zip(xs, ys))
    if len(pts) <= 6:
        return pts
    b = pts[ys.index(best(ys))]
    return [b] if b == pts[-1] else [b, pts[-1]]


def plot_curves(results_dir: Path, tag: str) -> Path | None:
    """curves.png: (left) train loss per step + val loss per epoch · (right) val total_exact_pct per epoch."""
    try:
        import matplotlib

        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except ImportError:
        LOG.warning("matplotlib not installed: curves.png skipped")
        return None
    train = read_csv(results_dir / "train-log.csv")
    val = read_csv(results_dir / "val-log.csv")
    ink, ink2, muted, grid, axis, surface = "#0b0b0b", "#52514e", "#898781", "#e1e0d9", "#c3c2b7", "#fcfcfb"
    c_train, c_val = "#2a78d6", "#eb6834"  # categorical slots 1-2 (validated: CVD ΔE 24.7, normal ΔE 33.6)
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12.8, 4.8), dpi=100, facecolor=surface)
    for ax in (ax1, ax2):
        ax.set_facecolor(surface)
        ax.grid(True, color=grid, linewidth=0.8)
        ax.set_axisbelow(True)
        for side in ("top", "right"):
            ax.spines[side].set_visible(False)
        for side in ("left", "bottom"):
            ax.spines[side].set_color(axis)
        ax.tick_params(colors=muted, labelsize=9)
        ax.set_xlabel("epoch", color=ink2, fontsize=10)
    xs = [float(r["epoch"]) for r in train]
    ys = [float(r["train_loss"]) for r in train]
    if xs:
        ax1.plot(xs, ys, color=c_train, linewidth=1.2, alpha=0.35)
        k = max(1, len(ys) // 25)  # moving average for readability
        sm = [sum(ys[max(0, i - k + 1):i + 1]) / len(ys[max(0, i - k + 1):i + 1]) for i in range(len(ys))]
        ax1.plot(xs, sm, color=c_train, linewidth=2, label=f"train loss (per step, {k}-step mean)")
    vx = [float(r["epoch"]) for r in val if r.get("val_loss") not in ("", None)]
    vy = [float(r["val_loss"]) for r in val if r.get("val_loss") not in ("", None)]
    if vx:
        ax1.plot(vx, vy, color=c_val, linewidth=2, marker="o", markersize=8,
                 markeredgecolor=surface, markeredgewidth=2, label="val loss (per epoch)")
        for x, y in _label_points(vx, vy, best=min):
            ax1.annotate(f"{y:.3f}", (x, y), textcoords="offset points", xytext=(0, 10), ha="center",
                         color=ink2, fontsize=9)
    ax1.set_title("Loss", color=ink, fontsize=12, loc="left")
    ax1.set_ylabel("cross-entropy (answer tokens)", color=ink2, fontsize=10)
    if xs or vx:
        ax1.legend(frameon=False, fontsize=9, labelcolor=ink2)
    mx = [float(r["epoch"]) for r in val if r.get("val_metric") not in ("", None)]
    my = [float(r["val_metric"]) for r in val if r.get("val_metric") not in ("", None)]
    if mx:
        ax2.plot(mx, my, color=c_val, linewidth=2, marker="o", markersize=8,
                 markeredgecolor=surface, markeredgewidth=2)
        for x, y in _label_points(mx, my, best=max):
            ax2.annotate(f"{y:.1f}", (x, y), textcoords="offset points", xytext=(0, 10), ha="center",
                         color=ink2, fontsize=9)
    ax2.set_ylim(0, 105)
    ax2.set_title("Validation total_exact_pct (greedy, DESIGN 2.4)", color=ink, fontsize=12, loc="left")
    ax2.set_ylabel("% receipts with exact total", color=ink2, fontsize=10)
    fig.suptitle(f"ReceiptRush LoRA · {tag}", color=ink, fontsize=13, x=0.01, ha="left")
    fig.tight_layout()
    out = results_dir / "curves.png"
    fig.savefig(out, facecolor=surface)
    plt.close(fig)
    return out


def deterministic_targz(src_dir: Path, out_path: Path, arcname: str = "adapter") -> None:
    """tar.gz with sorted names, mtime 0 and no owner -> the same bytes for the same adapter."""
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w", format=tarfile.PAX_FORMAT) as tar:
        for path in sorted(src_dir.rglob("*")):
            info = tar.gettarinfo(str(path), arcname=f"{arcname}/{path.relative_to(src_dir).as_posix()}")
            info.mtime, info.uid, info.gid, info.uname, info.gname = 0, 0, 0, "", ""
            info.mode = 0o755 if path.is_dir() else 0o644
            if path.is_file():
                with open(path, "rb") as f:
                    tar.addfile(info, f)
            else:
                tar.addfile(info)
    with open(out_path, "wb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0, filename="") as gz:
        gz.write(buf.getvalue())


def write_json(path: Path, obj: Any) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=2, default=str) + "\n", encoding="utf-8")
    os.replace(tmp, path)


def train_config(args: argparse.Namespace, world: int, accum: int, device_type: str, dtype, extra: dict) -> dict:
    return {
        "tag": args.tag,
        "base_model": args.model if not args.dry_run else "tiny-random-qwen2-vl (dry-run)",
        "method": "lora",
        "seed": args.seed,
        "epochs": args.epochs,
        "batch_size": args.batch_size,
        "learning_rate": args.learning_rate,
        "image_size": args.image_size,
        "max_pixels": args.max_pixels,
        "min_pixels": args.min_pixels,
        "lora_rank": args.lora_r,
        "gpus": world,
        "selected_checkpoint": extra.get("selected_checkpoint"),
        "selected_by": "validation total_exact_pct (tie: lower val_loss, then earlier epoch)",
        "device": device_type,
        "dry_run": args.dry_run,
        "lora_alpha": args.lora_alpha,
        "lora_dropout": args.lora_dropout,
        "lora_target": args.lora_target,
        "per_device_batch_size": args.per_device_batch_size,
        "gradient_accumulation_steps": accum,
        "warmup_steps": args.warmup_steps,
        "lr_scheduler": args.lr_scheduler,
        "weight_decay": args.weight_decay,
        "max_grad_norm": args.max_grad_norm,
        "precision": str(dtype).replace("torch.", ""),
        "gradient_checkpointing": args.gradient_checkpointing,
        "max_tokens": rc.MAX_TOKENS,
        "val_max_new_tokens": args.val_max_new_tokens,
        "time_budget_min": args.time_budget_min,
        "served_model_name": rc.SERVED_MODEL_NAME,
        "prompt_sha256": rc.prompt_sha256(),
        "train_file": args.train_file,
        "val_file": args.val_file,
        **{k: v for k, v in extra.items() if k != "selected_checkpoint"},
    }


# ----------------------------------------------------------------------------------------------
# Main
# ----------------------------------------------------------------------------------------------
def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    world, rank, local_rank = dist_env()
    logging.basicConfig(level=logging.INFO if rank == 0 else logging.WARNING,
                        format=f"%(asctime)s [rank{rank}] %(levelname)s %(message)s")
    for noisy in ("httpx", "huggingface_hub", "urllib3"):
        logging.getLogger(noisy).setLevel(logging.WARNING)
    if os.environ.get("HF_HUB_OFFLINE") == "1" and not args.dry_run:
        LOG.warning("HF_HUB_OFFLINE=1 is set: the README says not to use it for training (unset it)")

    import torch

    rc.set_all_seeds(args.seed)  # same seed on every rank (identical LoRA init, identical shuffles)
    use_cuda = torch.cuda.is_available() and not args.dry_run
    if not use_cuda and not args.dry_run:
        LOG.warning("CUDA not available: training on CPU (only sensible with --dry-run)")
    device = init_distributed(world, local_rank, use_cuda)
    dtype = resolve_dtype(args.precision, use_cuda)
    use_amp = use_cuda and dtype != torch.float32
    per_step = args.per_device_batch_size * world
    if args.batch_size % per_step:
        raise SystemExit(f"--batch-size {args.batch_size} must be a multiple of per-device "
                         f"{args.per_device_batch_size} x {world} rank(s) = {per_step}")
    accum = args.batch_size // per_step
    budget_s = args.time_budget_min * 60.0
    results_dir, out_dir = Path(args.results_dir).expanduser(), Path(args.output_dir).expanduser()

    # ---- data + model (rank 0 builds the dry-run assets first; the others wait) -------------------
    if rank == 0:
        results_dir.mkdir(parents=True, exist_ok=True)
        out_dir.mkdir(parents=True, exist_ok=True)
        if args.dry_run:
            args.model = str(rc.build_tiny_vlm(out_dir.parent / "tiny-model", seed=args.seed))
            if not Path(args.train_file).exists():
                rc.write_synthetic_split(args.data_dir, "train", 16, 1)
                rc.write_synthetic_split(args.data_dir, "val", 4, 2)
    barrier()
    if args.dry_run:
        args.model = str(out_dir.parent / "tiny-model")
    train_rows = rc.load_jsonl(args.train_file)
    val_rows = rc.load_jsonl(args.val_file)
    if args.val_limit > 0:
        val_rows = val_rows[:args.val_limit]
    if not train_rows or not val_rows:
        raise SystemExit("empty train or validation set")
    if len(train_rows) < args.batch_size:
        raise SystemExit(f"{len(train_rows)} training rows < --batch-size {args.batch_size}")
    if not args.dry_run and (len(train_rows), len(val_rows)) != (rc.EXPECTED_COUNTS["train"], rc.EXPECTED_COUNTS["val"]):
        LOG.warning("train=%d val=%d differs from the spec (800 / 100)", len(train_rows), len(val_rows))

    processor = load_processor(args.model, args)
    if rank == 0:  # download (if needed) once, then the other ranks read the cache
        model = load_base_model(args.model, args, dtype)
    barrier()
    if rank != 0:
        model = load_base_model(args.model, args, dtype)
    rc.set_all_seeds(args.seed)  # LoRA init from the same RNG state on every rank
    model = add_lora(model, args).to(device)
    trainable = [p for p in model.parameters() if p.requires_grad]
    n_train = sum(p.numel() for p in trainable)
    n_all = sum(p.numel() for p in model.parameters())
    if world > 1:
        from torch.nn.parallel import DistributedDataParallel as DDP

        ddp = DDP(model, device_ids=[local_rank] if use_cuda else None, find_unused_parameters=False)
    else:
        ddp = model
    core = model  # unwrapped PEFT model (generate / save_pretrained)

    opt_kwargs: dict[str, Any] = {"lr": args.learning_rate, "weight_decay": args.weight_decay}
    if use_cuda:
        opt_kwargs["fused"] = True
    optimizer = torch.optim.AdamW(trainable, **opt_kwargs)
    steps_per_epoch = math.ceil(len(train_rows) / args.batch_size)
    total_steps = steps_per_epoch * args.epochs
    if args.max_steps > 0:
        total_steps = min(total_steps, args.max_steps)
    scheduler = torch.optim.lr_scheduler.LambdaLR(optimizer, lambda s: lr_at(s, total_steps, args))

    LOG.info("ranks=%d device=%s dtype=%s · per-device batch %d x grad-accum %d x %d = global %d · "
             "%d steps/epoch x %d epochs = %d steps · warm-up %d", world, device.type, dtype,
             args.per_device_batch_size, accum, world, args.batch_size, steps_per_epoch, args.epochs,
             total_steps, args.warmup_steps)
    LOG.info("train=%d val=%d · LoRA r=%d alpha=%d · trainable %.2fM / %.1fM params · image_size=%d · budget %.1f min",
             len(train_rows), len(val_rows), args.lora_r, args.lora_alpha, n_train / 1e6, n_all / 1e6,
             args.image_size, args.time_budget_min)

    train_log = val_log = None
    run_info: dict[str, Any] = {"train_receipts": len(train_rows), "val_receipts": len(val_rows),
                                "steps_per_epoch": steps_per_epoch, "planned_steps": total_steps,
                                "trainable_params": n_train, "total_params": n_all}
    if rank == 0:
        train_log = CsvLog(results_dir / "train-log.csv", TRAIN_LOG_HEADER)
        val_log = CsvLog(results_dir / "val-log.csv", VAL_LOG_HEADER)
        write_json(results_dir / "train-config.json",
                   train_config(args, world, accum, device.type, dtype, {**run_info, "status": "running"}))

    history: list[dict[str, Any]] = []
    last_val_s: float | None = None

    def run_val(epoch_value: float, global_step: int, label: str) -> None:
        nonlocal last_val_s
        t0 = time.time()
        val_loss, metrics, preds = validate(core, processor, val_rows, args, device, dtype, rank, world, label)
        last_val_s = time.time() - t0
        if rank == 0:
            ckpt = out_dir / "checkpoints" / label
            if global_step > 0:
                core.save_pretrained(str(ckpt))
            rc.write_jsonl(out_dir / "val_epochs" / f"{label}.jsonl", preds)
            val_log.row([args.tag, rc.utc_now_iso(), f"{epoch_value:.4f}".rstrip("0").rstrip("."), global_step,
                         f"{val_loss:.6f}", f"{metrics['total_exact_pct']:.1f}"])
            history.append({"checkpoint": label, "epoch": epoch_value, "step": global_step,
                            "val_loss": round(val_loss, 6), "val_seconds": round(last_val_s, 1),
                            "has_adapter": global_step > 0, **metrics})
            LOG.info("[val %s] epoch=%.4g step=%d val_loss=%.4f total_exact_pct=%.1f json_valid_pct=%.1f "
                     "items_exact_pct=%.1f (%.0fs)", label, epoch_value, global_step, val_loss,
                     metrics["total_exact_pct"], metrics["json_valid_pct"], metrics["items_exact_pct"], last_val_s)
        barrier()

    if args.val_at_start:
        run_val(0.0, 0, "epoch-0")

    # ---- training loop ----------------------------------------------------------------------
    global_step, stopped_early, stop_reason = 0, False, "completed"
    step_times: list[float] = []
    t_train0 = time.time()
    ddp.train()
    for epoch in range(args.epochs):
        order, _ = epoch_order(len(train_rows), epoch, args.seed, args.batch_size, rank, world)
        ds = ReceiptDataset(train_rows, processor, args.image_size)
        gen = torch.Generator()
        gen.manual_seed(args.seed + epoch)
        loader = torch.utils.data.DataLoader(
            torch.utils.data.Subset(ds, order), batch_size=args.per_device_batch_size, shuffle=False,
            collate_fn=ReceiptCollator(processor), num_workers=args.num_workers, generator=gen,
            pin_memory=use_cuda, persistent_workers=False)
        it = iter(loader)
        steps_this_epoch = 0
        for _ in range(steps_per_epoch):
            # -- time budget: one more step + one validation + saving must still fit ---------------
            elapsed = time.time() - T_START
            avg_step = sum(step_times[-10:]) / len(step_times[-10:]) if step_times else 0.0
            reserve = (last_val_s if last_val_s is not None else args.val_reserve_min * 60.0) + args.save_reserve_sec
            stop = 1.0 if elapsed + avg_step + reserve > budget_s else 0.0
            if args.max_steps > 0 and global_step >= args.max_steps:
                stop = 2.0
            stop = all_reduce([stop], op="max")[0]  # every rank takes the same decision
            if stop:
                stopped_early = True
                stop_reason = "time_budget" if stop == 1.0 else "max_steps"
                break
            t_step = time.time()
            loss_acc = 0.0
            if use_cuda:
                torch.cuda.reset_peak_memory_stats(device)
            for k in range(accum):
                batch = to_device(next(it), device)
                sync_ctx = ddp.no_sync() if (world > 1 and k < accum - 1) else contextlib.nullcontext()
                with sync_ctx:
                    with torch.autocast(device_type=device.type, dtype=dtype, enabled=use_amp):
                        loss = ddp(**batch).loss / accum
                    loss.backward()
                loss_acc += float(loss.detach())
            if args.max_grad_norm > 0:
                torch.nn.utils.clip_grad_norm_(trainable, args.max_grad_norm)
            lr_now = scheduler.get_last_lr()[0]
            optimizer.step()
            scheduler.step()
            optimizer.zero_grad(set_to_none=True)
            global_step += 1
            steps_this_epoch += 1
            mem_mb = torch.cuda.max_memory_reserved(device) / 2**20 if use_cuda else 0.0
            loss_sum = all_reduce([loss_acc])[0]
            mem_mb = all_reduce([mem_mb], op="max")[0]
            step_times.append(time.time() - t_step)
            if rank == 0:
                ep = epoch + steps_this_epoch / steps_per_epoch
                train_log.row([args.tag, rc.utc_now_iso(), global_step, f"{ep:.4f}", f"{loss_sum / world:.6f}",
                               f"{lr_now:.3e}", int(round(mem_mb))])
                if global_step == 1 or global_step % 10 == 0:
                    LOG.info("step %d/%d epoch %.3f loss %.4f lr %.2e mem %.0f MB (%.1fs/step, %.1f min elapsed)",
                             global_step, total_steps, ep, loss_sum / world, lr_now, mem_mb, step_times[-1],
                             (time.time() - T_START) / 60)
        if steps_this_epoch:
            ep = epoch + steps_this_epoch / steps_per_epoch
            label = f"epoch-{epoch + 1}" if steps_this_epoch == steps_per_epoch else f"step-{global_step}"
            run_val(ep, global_step, label)
        if stopped_early:
            break
    train_seconds = time.time() - t_train0

    # ---- select the checkpoint on validation, package, write the cards --------------------------
    if rank == 0:
        train_log.close()
        val_log.close()
        cands = [h for h in history if h["has_adapter"]]
        if not cands:
            raise SystemExit("no checkpoint was trained (time budget too small?)")
        best = sorted(cands, key=lambda h: (-h["total_exact_pct"], h["val_loss"], h["step"]))[0]
        adapter_dir = results_dir / "adapter"
        if adapter_dir.exists():
            shutil.rmtree(adapter_dir)
        shutil.copytree(out_dir / "checkpoints" / best["checkpoint"], adapter_dir)
        (adapter_dir / "README.md").unlink(missing_ok=True)  # PEFT boilerplate, not needed by vLLM
        tar_path = results_dir / "weights" / "adapter.tar.gz"  # README K5: Release weights under results/train/weights/
        tar_path.parent.mkdir(parents=True, exist_ok=True)
        deterministic_targz(adapter_dir, tar_path)
        shutil.copyfile(out_dir / "val_epochs" / f"{best['checkpoint']}.jsonl",
                        out_dir / "val_predictions_selected_hf.jsonl")
        plot_curves(results_dir, args.tag)
        total_seconds = time.time() - T_START
        extra = {**run_info, "selected_checkpoint": best["checkpoint"], "status": "done",
                 "stopped_early": stopped_early, "stop_reason": stop_reason, "steps_done": global_step,
                 "train_seconds": round(train_seconds, 1), "wall_seconds": round(total_seconds, 1),
                 "history": history}
        write_json(results_dir / "train-config.json", train_config(args, world, accum, device.type, dtype, extra))
        best_epoch = best["epoch"] if not float(best["epoch"]).is_integer() else int(best["epoch"])
        write_json(results_dir / "model-card.json", {
            "tag": args.tag,
            "base_model": args.model if not args.dry_run else "tiny-random-qwen2-vl (dry-run)",
            "train_seconds": round(train_seconds, 1),
            "best_epoch": best_epoch,
            "files": [{"name": tar_path.name, "sha256": rc.sha256_file(tar_path), "bytes": tar_path.stat().st_size}],
            "selected_checkpoint": best["checkpoint"],
            "served_model_name": rc.SERVED_MODEL_NAME,
            "method": "lora",
            "gpus": world,
            "val_metrics_selected": {k: best[k] for k in ("val_loss", "json_valid_pct", "total_exact_pct",
                                                           "items_exact_pct", "M")},
            "adapter_contents": [{"name": p.relative_to(adapter_dir).as_posix(), "sha256": rc.sha256_file(p),
                                  "bytes": p.stat().st_size} for p in sorted(adapter_dir.rglob("*")) if p.is_file()],
            "prompt_sha256": rc.prompt_sha256(),
            "serve": f"vllm serve {rc.BASE_MODEL} --enable-lora --max-lora-rank {max(16, args.lora_r)} "
                     f"--lora-modules {rc.SERVED_MODEL_NAME}=<adapter/>",
        })
        LOG.info("selected %s (total_exact_pct %.1f, val_loss %.4f) -> %s · %s sha256 %s",
                 best["checkpoint"], best["total_exact_pct"], best["val_loss"], adapter_dir, tar_path.name,
                 rc.sha256_file(tar_path)[:16])
        LOG.info("done in %.1f min (budget %.1f, stopped_early=%s/%s)", total_seconds / 60, args.time_budget_min,
                 stopped_early, stop_reason)
        if args.dry_run:
            LOG.info("DRY-RUN PASSED: %d step(s) on %d CPU rank(s), outputs in %s", global_step, world, results_dir)
    barrier()
    import torch.distributed as dist

    if dist.is_available() and dist.is_initialized():
        dist.destroy_process_group()
    return 0


if __name__ == "__main__":
    sys.exit(main())
