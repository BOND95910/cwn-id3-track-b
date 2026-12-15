#!/usr/bin/env python3
"""M3 · Score Baseline and the trained model on our own validation split -> val_predictions.jsonl.

    # phase `eval` on the rented box: through NGINX :8080 exactly like the hidden-set evaluation
    AI_API_KEY=... python ai/train/eval_val.py --backend openai --url http://127.0.0.1:8080
    # local transformers (no vLLM): base model, and base + adapter
    python ai/train/eval_val.py --backend hf --adapter ~/hw/results/train/adapter
    # recompute the metrics of an existing file (what COMPARE.md must report — M4a)
    python ai/train/eval_val.py --backend score --predictions ~/hw/results/train/val_predictions.jsonl
    # offline self-test: fake vLLM server with logprobs, checks the converter and the metrics
    python ai/train/eval_val.py --dry-run

* ``model`` = ``baseline`` (Qwen/Qwen3-VL-2B-Instruct, no adapter) or ``trained`` (receiptrush-vlm) —
  same prompt (rr_common), image_size (from train-config.json), temperature 0, max_tokens 512.
* ``answer`` is computed from the response by the DESIGN.md 2.4 converter (rr_common.convert_response);
  a failed request (HTTP != 200, > 60 s, unparseable) keeps its line with ``answer: null`` + ``error``
  and counts as wrong. No retries.
* json_valid_pct · total_exact_pct · items_exact_pct: spec section 6 (1 decimal, half-up), written to
  val_metrics.json and printed as a Markdown table.
The API key is read from env AI_API_KEY (or VLLM_API_KEY) only.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
import rr_common as rc  # noqa: E402


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--backend", choices=["openai", "hf", "score"], default="openai")
    p.add_argument("--val-file", default=str(rc.default_data_dir() / "val.jsonl"))
    p.add_argument("--results-dir", default=str(rc.default_results_dir()), help="env RESULTS_DIR")
    p.add_argument("--out", help="default: <results-dir>/val_predictions.jsonl")
    p.add_argument("--models", default="baseline,trained", help="comma list of baseline / trained")
    p.add_argument("--image-size", type=int, default=0, help="0 = image_size of <results-dir>/train-config.json")
    p.add_argument("--max-tokens", type=int, default=rc.MAX_TOKENS)
    p.add_argument("--tag", default=rc.TAG)
    g = p.add_argument_group("openai backend (vLLM behind NGINX)")
    g.add_argument("--url", default=os.environ.get("AI_BASE_URL", "http://127.0.0.1:8080"))
    g.add_argument("--baseline-model", default=rc.BASE_MODEL)
    g.add_argument("--trained-model", default=os.environ.get("AI_MODEL", rc.SERVED_MODEL_NAME))
    g.add_argument("--concurrency", type=int, default=4)
    g.add_argument("--timeout", type=float, default=60.0)
    g = p.add_argument_group("hf backend")
    g.add_argument("--model", default=rc.BASE_MODEL)
    g.add_argument("--adapter", default=None, help="default: <results-dir>/adapter")
    g.add_argument("--batch-size", type=int, default=8)
    g = p.add_argument_group("score backend")
    g.add_argument("--predictions", help="existing val_predictions.jsonl to re-score")
    p.add_argument("--dry-run", action="store_true", help="offline self-test with a fake vLLM server")
    return p.parse_args(argv)


def resolve_image_size(args: argparse.Namespace) -> int:
    if args.image_size > 0:
        return args.image_size
    cfg = Path(args.results_dir) / "train-config.json"
    if cfg.exists():
        size = json.loads(cfg.read_text(encoding="utf-8")).get("image_size")
        if size:
            return int(size)
    raise SystemExit(f"--image-size not given and {cfg} has no image_size")


# ----------------------------------------------------------------------------------------------
# openai backend: one request per receipt through NGINX (DESIGN 2.2), no retries
# ----------------------------------------------------------------------------------------------
def call_openai(args: argparse.Namespace, label: str, served: str, row: dict[str, Any], image_size: int,
                key: str | None) -> dict[str, Any]:
    body = {"model": served, "temperature": 0, "max_tokens": args.max_tokens, "logprobs": True,
            "top_logprobs": 1, "stream": False, "messages": rc.openai_messages(rc.image_data_url(row["image"], image_size))}
    headers = {"Content-Type": "application/json", "X-Item-Id": row["id"],
               "X-Item-Filename": Path(row["image"]).name, "X-Item-Attempt": "1"}
    if key:
        headers["Authorization"] = f"Bearer {key}"
    req = urllib.request.Request(args.url.rstrip("/") + "/v1/chat/completions",
                                 data=json.dumps(body).encode(), headers=headers, method="POST")
    rec: dict[str, Any] = {"tag": args.tag, "id": row["id"], "model": label, "request_id": None, "x_upstream": None,
                           "t_send": rc.utc_now_iso(), "t_recv": None, "status": 0,
                           "raw": {"text": "", "logprobs": [], "completion_tokens": None},
                           "answer": None, "truth": row["truth"], "error": None}
    try:
        with urllib.request.urlopen(req, timeout=args.timeout) as resp:
            payload = resp.read()
            rec["status"] = resp.status
            rec["request_id"] = resp.headers.get("X-Request-Id")
            rec["x_upstream"] = resp.headers.get("X-Upstream")
    except urllib.error.HTTPError as exc:
        rec.update(status=exc.code, t_recv=rc.utc_now_iso(), error=f"http_{exc.code}",
                   request_id=exc.headers.get("X-Request-Id"), x_upstream=exc.headers.get("X-Upstream"))
        return rec
    except Exception as exc:  # timeout / connection refused
        rec.update(status=0, t_recv=rc.utc_now_iso(), error=f"{type(exc).__name__}: {str(exc)[:80]}")
        return rec
    rec["t_recv"] = rc.utc_now_iso()
    try:
        data = json.loads(payload)
        choice = data["choices"][0]
        lp = (choice.get("logprobs") or {}).get("content")
        raw, answer, err = rc.convert_response(choice["message"].get("content"), choice.get("finish_reason"), lp,
                                               (data.get("usage") or {}).get("completion_tokens"))
        rec.update(raw=raw, answer=answer, error=err)
    except Exception as exc:
        rec["error"] = f"bad_response: {str(exc)[:80]}"
    return rec


def run_openai(args: argparse.Namespace, rows: list[dict[str, Any]], labels: list[str], image_size: int) -> list[dict]:
    key = os.environ.get("AI_API_KEY") or os.environ.get("VLLM_API_KEY")
    out = []
    for label in labels:
        served = args.baseline_model if label == "baseline" else args.trained_model
        done = [0]
        lock = threading.Lock()

        def one(row):
            r = call_openai(args, label, served, row, image_size, key)
            with lock:
                done[0] += 1
                if done[0] % 10 == 0 or done[0] == len(rows):
                    print(f"  {label}: {done[0]}/{len(rows)}", flush=True)
            return r

        with ThreadPoolExecutor(max_workers=args.concurrency) as pool:
            out += list(pool.map(one, rows))
    return out


# ----------------------------------------------------------------------------------------------
# hf backend: local transformers, greedy decode with logprobs (rr_common.hf_generate)
# ----------------------------------------------------------------------------------------------
def run_hf(args: argparse.Namespace, rows: list[dict[str, Any]], labels: list[str], image_size: int) -> list[dict]:
    import torch
    import transformers
    from transformers import AutoProcessor

    try:
        from transformers import AutoModelForImageTextToText as AutoVLM
    except ImportError:
        from transformers import AutoModelForVision2Seq as AutoVLM
    use_cuda = torch.cuda.is_available()
    dtype = (torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16) if use_cuda else torch.float32
    kw = {"dtype" if int(transformers.__version__.split(".")[0]) >= 5 else "torch_dtype": dtype,
          "trust_remote_code": True}
    processor = AutoProcessor.from_pretrained(args.model, trust_remote_code=True)
    out = []
    for label in labels:
        model = AutoVLM.from_pretrained(args.model, **kw)
        if label == "trained":
            from peft import PeftModel

            adapter = args.adapter or str(Path(args.results_dir) / "adapter")
            model = PeftModel.from_pretrained(model, adapter)
        model = model.to("cuda" if use_cuda else "cpu").eval()
        for i in range(0, len(rows), args.batch_size):
            chunk = rows[i:i + args.batch_size]
            t_send = rc.utc_now_iso()
            res = rc.hf_generate(model, processor, [rc.load_image(r["image"], image_size) for r in chunk],
                                 max_new_tokens=args.max_tokens)
            t_recv = rc.utc_now_iso()
            for row, g in zip(chunk, res):
                raw, answer, err = rc.convert_response(g["text"], g["finish_reason"], g["logprobs"], g["completion_tokens"])
                out.append({"tag": args.tag, "id": row["id"], "model": label, "request_id": None, "x_upstream": None,
                            "t_send": t_send, "t_recv": t_recv, "status": 200, "raw": raw, "answer": answer,
                            "truth": row["truth"], "error": err})
            print(f"  {label}: {min(i + args.batch_size, len(rows))}/{len(rows)}", flush=True)
        del model
        if use_cuda:
            torch.cuda.empty_cache()
    return out


# ----------------------------------------------------------------------------------------------
# metrics
# ----------------------------------------------------------------------------------------------
def summarize(preds: list[dict[str, Any]], check_raw: bool = False) -> dict[str, Any]:
    summary: dict[str, Any] = {}
    for label in sorted({p["model"] for p in preds}, key=lambda m: (m != "baseline", m)):
        sub = [p for p in preds if p["model"] == label]
        ids = [p["id"] for p in sub]
        if len(ids) != len(set(ids)):
            raise SystemExit(f"{label}: duplicate ids")
        if check_raw:  # the answer must be reproducible from raw (M3b / K9)
            bad = [p["id"] for p in sub
                   if p.get("error") is None and rc.recompute_answer(p["raw"]) != p["answer"]]
            if bad:
                raise SystemExit(f"{label}: answer does not recompute from raw for {bad[:5]}")
        m = rc.compute_metrics((p["answer"], p["truth"]) for p in sub)
        m["errors"] = sum(p.get("error") is not None for p in sub)
        summary[label] = m
    return summary


def markdown(summary: dict[str, Any]) -> str:
    lines = ["| model | M | json_valid_pct | total_exact_pct | items_exact_pct | errors |", "|---|---|---|---|---|---|"]
    for label, m in summary.items():
        lines.append(f"| {label} | {m['M']} | {m['json_valid_pct']:.1f} | {m['total_exact_pct']:.1f} | "
                     f"{m['items_exact_pct']:.1f} | {m['errors']} |")
    if "baseline" in summary and "trained" in summary:
        d = summary["trained"]["total_exact_pct"] - summary["baseline"]["total_exact_pct"]
        lines.append(f"\ntrained − baseline (total_exact_pct) = {d:+.1f}")
    return "\n".join(lines)


# ----------------------------------------------------------------------------------------------
# --dry-run: fake vLLM server + synthetic validation set
# ----------------------------------------------------------------------------------------------
def dry_run(args: argparse.Namespace) -> int:
    import tempfile
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

    tmp = Path(tempfile.mkdtemp(prefix="rr_evalval_"))
    rows = rc.load_jsonl(rc.write_synthetic_split(tmp / "data", "val", 10, 2))
    targets = {r["id"]: r["target"] for r in rows}
    wrong_baseline = {rows[0]["id"], rows[1]["id"], rows[2]["id"]}  # baseline misreads 3 totals
    broken_trained = {rows[3]["id"]}  # trained returns invalid JSON once

    class Fake(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def do_POST(self):
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            iid = self.headers.get("X-Item-Id")
            t = json.loads(json.dumps(targets[iid]))
            if body["model"] == rc.BASE_MODEL and iid in wrong_baseline:
                t["total"] = "1.234"
            text = rc.target_text(t)
            if body["model"] != rc.BASE_MODEL and iid in broken_trained:
                text = text[:-2]
            toks = [{"token": text[i:i + 3], "logprob": -0.002 * (i % 7)} for i in range(0, len(text), 3)]
            out = json.dumps({"model": body["model"], "choices": [{"index": 0, "finish_reason": "stop",
                              "message": {"role": "assistant", "content": text}, "logprobs": {"content": toks}}],
                              "usage": {"prompt_tokens": 100, "completion_tokens": len(toks)}}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("X-Request-Id", os.urandom(16).hex())
            self.send_header("X-Upstream", "127.0.0.1:8001")
            self.send_header("Content-Length", str(len(out)))
            self.end_headers()
            self.wfile.write(out)

    srv = ThreadingHTTPServer(("127.0.0.1", 0), Fake)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    args.url = f"http://127.0.0.1:{srv.server_address[1]}"
    preds = run_openai(args, rows, ["baseline", "trained"], 320)
    srv.shutdown()
    out = tmp / "val_predictions.jsonl"
    rc.write_jsonl(out, preds)
    summary = summarize(rc_load(out), check_raw=True)
    print(markdown(summary))
    n = len(rows)
    t_ok = sum(r["truth"]["total"] is not None for r in rows)  # synthetic truth may have total null
    exp_base = rc.round1((sum(r["truth"]["total"] == rc.norm_amount("1.234") if r["id"] in wrong_baseline
                              else True for r in rows)) * 100 / n)
    exp_trained = rc.round1((n - len(broken_trained)) * 100 / n)
    assert summary["baseline"]["total_exact_pct"] == exp_base, (summary["baseline"], exp_base)
    assert summary["trained"]["total_exact_pct"] == exp_trained, (summary["trained"], exp_trained)
    assert summary["trained"]["json_valid_pct"] == exp_trained
    assert all(p["request_id"] and len(p["request_id"]) == 32 for p in preds)
    assert all(p["answer"] is None or 0 <= p["answer"]["conf_pct"] <= 100 for p in preds)
    print(f"DRY-RUN PASSED: {len(preds)} lines ({t_ok}/{n} receipts with a total) -> {out}")
    return 0


def rc_load(path: Path) -> list[dict[str, Any]]:
    with open(path, encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    if args.dry_run:
        return dry_run(args)
    out = Path(args.out or Path(args.results_dir) / "val_predictions.jsonl")
    if args.backend == "score":
        preds = rc_load(Path(args.predictions or out))
    else:
        rows = rc.load_jsonl(args.val_file)
        labels = [m.strip() for m in args.models.split(",") if m.strip()]
        if any(m not in ("baseline", "trained") for m in labels):
            raise SystemExit("--models accepts baseline and/or trained")
        image_size = resolve_image_size(args)
        print(f"{len(rows)} validation receipts · models {labels} · image_size {image_size} · backend {args.backend}")
        t0 = time.time()
        preds = run_openai(args, rows, labels, image_size) if args.backend == "openai" else \
            run_hf(args, rows, labels, image_size)
        rc.write_jsonl(out, preds)
        print(f"wrote {out} ({len(preds)} lines, {time.time() - t0:.0f}s)")
    summary = summarize(preds, check_raw=True)
    metrics_path = out.with_name("val_metrics.json")
    metrics_path.write_text(json.dumps({"tag": args.tag, "source": out.name, **summary}, indent=2) + "\n",
                            encoding="utf-8")
    print(markdown(summary))
    print(f"wrote {metrics_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
