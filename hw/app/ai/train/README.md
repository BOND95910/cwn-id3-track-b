# ai/train · CORD-v2 → LoRA (DDP 2 GPU) → validation (block B09)

| File | Phase | What it does |
|---|---|---|
| `prepare_data.py` | `setup` (M1) | Downloads `naver-clova-ix/cord-v2` with `HF_TOKEN` from env, **only** `train` (800) + `validation` (100). Writes `$DATA_DIR/{images/,train.jsonl,val.jsonl}` and `$RESULTS_DIR/{split.json,DATA-CARD.md,prompt.md}`. `--prefetch-model` also caches the base model. |
| `train_lora.py` | `train` (M2) | LoRA on `Qwen/Qwen3-VL-2B-Instruct` with a hand-written DDP loop (`torchrun --nproc_per_node 2`). Stops by itself before `TIME_BUDGET_MIN`. Validates every epoch and selects the checkpoint on validation `total_exact_pct`. |
| `eval_val.py` | `eval` (M3) | Baseline + trained on validation → `val_predictions.jsonl` + `val_metrics.json` (through NGINX `:8080` by default, or `--backend hf`). `--backend score` recomputes the metrics of an existing file for COMPARE.md. |
| `rr_common.py` | — | Shared prompt, CORD → target, DESIGN 2.4 converter (`convert_response`), metrics, image pre-processing, dry-run helpers. |

```bash
export RESULTS_DIR=~/hw/results/train DATA_DIR=~/hw/data/cord-v2     # defaults
# setup  (HF_TOKEN only in the environment, never in a file; do NOT set HF_HUB_OFFLINE=1)
python ai/train/prepare_data.py --prefetch-model
# train  (<= 60 min phase; the script keeps TIME_BUDGET_MIN, default 50, from process start)
TIME_BUDGET_MIN=50 torchrun --standalone --nproc_per_node 2 ai/train/train_lora.py \
    --image-size 1024   # other values = script defaults = DECISION.md (lr 1e-4 · 3 epochs · global batch 16 · LoRA r 16)
# eval   (vLLM serves the base + --lora-modules receiptrush-vlm=$RESULTS_DIR/adapter behind NGINX)
AI_API_KEY=... python ai/train/eval_val.py --url http://127.0.0.1:8080
# CPU smoke tests (no GPU, no download)
python ai/train/prepare_data.py --dry-run
python ai/train/train_lora.py --dry-run
torchrun --standalone --nproc_per_node 2 ai/train/train_lora.py --dry-run
python ai/train/eval_val.py --dry-run
```

`train_lora.py` outputs (`$RESULTS_DIR`): `train-log.csv` (`tag,ts_utc,step,epoch,train_loss,lr,gpu_mem_mb`, one line per
optimizer step, flushed live for the dashboard) · `val-log.csv` (`tag,ts_utc,epoch,step,val_loss,val_metric`, one line per
epoch, `val_metric` = validation `total_exact_pct`) · `curves.png` · `train-config.json` (`gpus` = number of DDP ranks) ·
`model-card.json` (sha256 of `weights/adapter.tar.gz`, the Release asset; README K5 wants it under `results/train/weights/`) · `adapter/` (selected checkpoint).
Per-epoch adapters and validation predictions go to `$RUN_DIR` (default `~/hw/runs/train`).

Notes
- `--batch-size` is the global batch per optimizer step; grad accumulation = batch / (per-device × ranks).
- Warm-up is `--warmup-steps` (integer optimizer steps): transformers 5 dropped `warmup_ratio`.
- Seeds: `--seed` (default SEED 1507384246 from the nonce) for Python, NumPy, torch, CUDA and transformers on every rank, and for the data shuffle.
- The image goes through the same steps everywhere: long side → `image_size` (downscale only, BICUBIC), RGB, JPEG q92. `eval`, `loadgen` and the web must do the same.
- vLLM: `--enable-lora --max-lora-rank >= lora_r --lora-modules receiptrush-vlm=<adapter/>`.
