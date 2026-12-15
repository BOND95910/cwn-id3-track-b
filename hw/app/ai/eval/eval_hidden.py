#!/usr/bin/env python3
"""C2 · hidden set -> results/quality/baseline_predictions.jsonl + predictions.jsonl
(README "การวัดคุณภาพบนชุดวัดผลลับ"). Runs ON the rented box in phase `eval`:

    echo eval > ~/hw/PHASE
    AI_API_KEY=... python3 ai/eval/eval_hidden.py --hidden-dir ~/hw/hidden_eval
    python3 ai/eval/eval_hidden.py --dry-run      # offline self-test on synthetic receipts

Every id of manifest.csv (sha256 checked) in ORDER, 1 request each, 4 at a time, through NGINX
http://127.0.0.1:8080, baseline first then trained. Same prompt · image_size · temperature 0 · converter as
eval_val.py (it reuses eval_val.run_openai). A failed request keeps its line with answer null + error; no retries.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import sys
import tempfile
import threading
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlparse

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent / "train"), str(HERE.parent / "loadgen")]
import eval_val as ev  # noqa: E402
import loadgen as lg  # noqa: E402
import rr_common as rc  # noqa: E402

OUT_NAME = {"baseline": "baseline_predictions.jsonl", "trained": "predictions.jsonl"}


def hidden_rows(hidden: Path) -> list[dict]:
    rows = lg.read_manifest(hidden / "manifest.csv")
    paths = {}
    for r in rows:
        p = lg.find_image(hidden, r["id"])
        if r.get("sha256") and rc.sha256_file(p).lower() != r["sha256"].lower():
            raise SystemExit(f"sha256 mismatch for {r['id']}")
        paths[r["id"]] = str(p)
    return [{"id": i, "image": paths[i], "truth": None} for i in lg.make_order(paths)]


def check_served(url: str, key: str | None, want: list[str]) -> None:
    """Stop before the first item if a model is not served: there is one attempt per item (README)."""
    req = urllib.request.Request(url.rstrip("/") + "/v1/models", headers={"Authorization": f"Bearer {key}"} if key else {})
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            have = {m["id"] for m in json.load(resp)["data"]}
    except Exception as e:  # any failure here means do not start
        raise SystemExit(f"GET {url}/v1/models failed ({e}); nothing was sent") from e
    if missing := [m for m in want if m not in have]:
        raise SystemExit(f"not served: {missing} (served: {sorted(have)}); nothing was sent - check `serve.sh up c3`")


def run(argv: list[str] | None = None) -> dict[str, Path]:
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    p.add_argument("--hidden-dir", default=str(Path.home() / "hw" / "hidden_eval"))
    p.add_argument("--out-dir", help="default: <results-dir>/../quality")
    p.add_argument("--dry-run", action="store_true")
    p.add_argument("--overwrite", action="store_true", help="only for a rehearsal: README forbids re-sending items")
    a, rest = p.parse_known_args(argv)
    if a.dry_run:
        dry_run()
        return {}
    args = ev.parse_args(rest)  # --url --concurrency --timeout --image-size --models --tag --results-dir ...
    if urlparse(args.url).hostname not in ("127.0.0.1", "localhost"):
        raise SystemExit(f"refusing to send hidden-set images to {args.url}: only NGINX on this machine")
    hidden = Path(a.hidden_dir).expanduser()
    rows = hidden_rows(hidden)
    size = ev.resolve_image_size(args)
    out_dir = Path(a.out_dir or Path(args.results_dir).parent / "quality").expanduser()
    out_dir.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(hidden / "manifest.csv", out_dir / "manifest.csv")  # committed copy + dashboard panel 4 total
    key = os.environ.get("AI_API_KEY") or os.environ.get("VLLM_API_KEY")
    labels = args.models.split(",")
    served_of = {"baseline": args.baseline_model, "trained": args.trained_model}
    for label in labels:  # refuse before sending anything, not half-way through
        out = out_dir / OUT_NAME[label]
        if out.exists() and out.stat().st_size and not a.overwrite:
            raise SystemExit(f"{out} already exists; README forbids re-sending items (--overwrite for a rehearsal)")
    check_served(args.url, key, [served_of[label] for label in labels])
    written = {}
    for label in labels:
        served = served_of[label]
        written[label] = out_dir / OUT_NAME[label]
        lock, errs = threading.Lock(), [0]
        # one line per finished request, flushed at once so dashboard panel 4 shows progress during `eval`
        with open(written[label], "w", encoding="utf-8") as f:
            def one(row: dict) -> None:
                r = ev.call_openai(args, label, served, row, size, key)
                r.pop("truth", None)  # README schema: truth only in val_predictions.jsonl
                with lock:
                    f.write(json.dumps(r, ensure_ascii=False) + "\n")
                    f.flush()
                    errs[0] += r["error"] is not None

            with ThreadPoolExecutor(max_workers=args.concurrency) as pool:
                list(pool.map(one, rows))  # submitted in ORDER
        print(f"{label}: {len(rows)} lines, {errs[0]} errors -> {written[label]}", flush=True)
    return written


def dry_run() -> None:
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

    tmp = Path(tempfile.mkdtemp(prefix="rr_hidden_"))
    src = rc.load_jsonl(rc.write_synthetic_split(tmp / "data", "val", 6, 3))
    hidden = tmp / "hidden_eval"
    hidden.mkdir()
    manifest = ["id,sha256"]
    for n, r in enumerate(src):
        iid = f"h{n:02d}x"  # random-looking ids like the real kit
        dst = hidden / f"{iid}{Path(r['image']).suffix}"
        dst.write_bytes(Path(r["image"]).read_bytes())
        manifest.append(f"{iid},{rc.sha256_file(dst)}")
    (hidden / "manifest.csv").write_text("\n".join(manifest) + "\n", encoding="utf-8")
    fail_id, seen, lock = "h02x", [], threading.Lock()

    class Fake(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def do_GET(self):
            ids = [rc.BASE_MODEL] + ([] if self.server.no_lora else [rc.SERVED_MODEL_NAME])
            out = json.dumps({"object": "list", "data": [{"id": i} for i in ids]}).encode()
            self.send_response(200 if self.path == "/v1/models" else 404)
            self.send_header("Content-Length", str(len(out)))
            self.end_headers()
            self.wfile.write(out)

        def do_POST(self):
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            iid = self.headers.get("X-Item-Id")
            with lock:
                seen.append((body["model"], iid))
            if iid == fail_id:
                self.send_response(500)
                self.send_header("X-Request-Id", os.urandom(16).hex())
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            text = rc.target_text(src[0]["target"])
            out = json.dumps({"choices": [{"finish_reason": "stop", "message": {"content": text},
                              "logprobs": {"content": [{"token": text, "logprob": -0.01}]}}],
                              "usage": {"completion_tokens": 20}}).encode()
            self.send_response(200)
            self.send_header("X-Request-Id", os.urandom(16).hex())
            self.send_header("X-Upstream", "127.0.0.1:8001")
            self.send_header("Content-Length", str(len(out)))
            self.end_headers()
            self.wfile.write(out)

    srv = ThreadingHTTPServer(("127.0.0.1", 0), Fake)
    srv.no_lora = True  # stack started in `baseline` mode: must stop before the first item
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{srv.server_address[1]}"
    try:
        run(["--hidden-dir", str(hidden), "--out-dir", str(tmp / "quality"), "--url", url, "--image-size", "320"])
        raise AssertionError("ran without the trained model being served")
    except SystemExit as e:
        assert "not served" in str(e) and not seen and not (tmp / "quality" / "baseline_predictions.jsonl").exists(), e
    srv.no_lora = False
    written = run(["--hidden-dir", str(hidden), "--out-dir", str(tmp / "quality"), "--url", url, "--image-size", "320"])
    srv.shutdown()
    order = lg.make_order([line.split(",")[0] for line in manifest[1:]])
    assert [r["id"] for r in hidden_rows(hidden)] == order, "requests are not sent in ORDER"
    assert (tmp / "quality" / "manifest.csv").read_bytes() == (hidden / "manifest.csv").read_bytes()
    for label, path in written.items():
        lines = ev.rc_load(path)
        assert sorted(x["id"] for x in lines) == sorted(order), f"{label}: not every id exactly once"
        assert all("truth" not in x and x["model"] == label for x in lines), label
        bad = [x for x in lines if x["error"]]
        assert [x["id"] for x in bad] == [fail_id] and bad[0]["answer"] is None and bad[0]["status"] == 500, bad
        assert all(x["answer"] for x in lines if not x["error"]), f"{label}: converter gave no answer"
    assert len(seen) == 2 * len(order) and sorted(set(seen)) == sorted(seen), "a request was retried or skipped"
    for bad_args, why in ((["--url", "http://10.0.0.5:8080"], "refusing"), (["--url", url], "already exists")):
        try:
            run(["--hidden-dir", str(hidden), "--out-dir", str(tmp / "quality"), "--image-size", "320", *bad_args])
            raise AssertionError(f"accepted: {bad_args}")
        except SystemExit as e:
            assert why in str(e), e
    print(f"DRY-RUN PASSED: 2 x {len(order)} lines (sent in ORDER), manifest copied, 1 failure kept with answer null, no retries, "
          f"missing model, non-loopback and re-send refused -> {tmp / 'quality'}")


if __name__ == "__main__":
    n_err = sum(json.loads(x)["error"] is not None for p in run().values() for x in p.read_text(encoding="utf-8").splitlines())
    if n_err:
        print(f"WARNING: {n_err} failed lines (kept as answer null; README: one attempt per item, do not re-send)")
    sys.exit(1 if n_err else 0)
