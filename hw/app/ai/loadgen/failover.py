#!/usr/bin/env python3
"""ReceiptRush · Failover test (track B) · README "การวัด Serving" -> Failover · runs on the rented machine after c3.

N_f = max(1, floor(capacity(c3) * 0.5)) closed-loop streaming users for 90 s through NGINX :8080, no warm-up,
second 0 = first send. At second 30 every process of GPU group 1 (vLLM on 127.0.0.1:8002) is killed with
`serve.sh kill-port 8002`; it stays down until second 90, then `serve.sh up c3` brings the layout back.
Requests are the same as loadgen.py (same ORDER, prompt, streaming, 60 s limit per request).

Files (same directory as loadgen.py, default ~/hw/results/serving/):
  loadgen_raw.jsonl       rows with config="failover" (appended, flushed per line)
  failover_timeline.json  tag · t0_utc · stop_utc · restart_utc · stopped_upstreams · n_users (+ run, rc of the
                          commands). A second run writes failover_timeline_run<k>.json: hw_checker uses run 1.
  summary.json            key `failover` (run 1): n_users · errors_0_30 · errors_30_40 · errors_40_90 · pass ·
                          stream_broken_0_30 · stream_broken_30_40 · stream_broken_40_90 (+ requests_*);
                          every other key is kept, and loadgen.py keeps this one.

Counting: by t_start - t0 in [0,30) · [30,40) · [40,90); a request that started before the stop and had not ended
when the upstream was stopped counts in [30,40). An error is loadgen.is_error (HTTP != 200, timeout, connection
failure, stream ended before [DONE], completion_tokens < 2). pass = errors_40_90 == 0.

Usage
  python3 ai/loadgen/failover.py run                 # N_f from the c3 capacity in loadgen_raw.jsonl
  python3 ai/loadgen/failover.py run --users 8
  python3 ai/loadgen/failover.py summary             # recompute the `failover` key from the raw rows
  python3 ai/loadgen/failover.py self-test           # counting rules on synthetic rows, no network
  mock: AI_API_KEY=hw-mock-key python3 ai/loadgen/failover.py run --users 4 --hidden-dir .smoke/hidden_eval \\
        --out-dir .smoke/serving --no-resize --stop-cmd "docker compose -p <p> stop mock-ai-1" \\
        --restart-cmd "docker compose -p <p> start mock-ai-1"
"""

from __future__ import annotations

import argparse
import json
import math
import os
import re
import shlex
import subprocess
import sys
import threading
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import loadgen as lg

DURATION_S = 90
STOP_AT_S = 30
GPU1 = "127.0.0.1:8002"
SERVE_SH = HERE.parent / "serve" / "serve.sh"



def buckets(stop_at: float, duration: float) -> list[tuple[str, float, float]]:
    """README names stay fixed (errors_0_30 ...); the bounds move only for a shortened mock run."""
    return [("0_30", 0, stop_at), ("30_40", stop_at, stop_at + 10), ("40_90", stop_at + 10, duration)]


def failover_stats(rows: list[dict], t0_ms: int, stop_ms: int | None, stop_at: float = STOP_AT_S,
                   duration: float = DURATION_S) -> dict:
    bs = buckets(stop_at, duration)
    out = {f"{k}_{name}": 0 for name, _, _ in bs for k in ("requests", "errors", "stream_broken")}
    for r in rows:
        ts, te = lg.parse_iso_ms(r["t_start"]), lg.parse_iso_ms(r.get("t_end"))
        rel = ts - t0_ms
        if rel < stop_at * 1000 and stop_ms is not None and ts < stop_ms and (te is None or te > stop_ms):
            name = "30_40"  # in flight when the upstream was stopped
        else:
            name = next((n for n, lo, hi in bs if lo * 1000 <= rel < hi * 1000), None)
        if name is None:
            continue
        out[f"requests_{name}"] += 1
        out[f"errors_{name}"] += int(lg.is_error(r))
        out[f"stream_broken_{name}"] += int(bool(r.get("stream_broken")))
    out["pass"] = out["errors_40_90"] == 0
    return out


def run_cmd(cmd: str) -> tuple[int, str]:
    p = subprocess.run(cmd, shell=True, capture_output=True, text=True, check=False)
    return p.returncode, (p.stdout + p.stderr).strip()


def write_json(path: Path, doc: dict) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, path)


def update_summary(out_dir: Path) -> dict | None:
    """summary.json key `failover` from run 1 rows + failover_timeline.json (hw_checker uses run 1)."""
    tl_path = out_dir / "failover_timeline.json"
    rows = [r for r in lg.read_raw(out_dir / "loadgen_raw.jsonl") if r.get("config") == "failover" and r.get("run") == 1]
    if not rows or not tl_path.exists():
        return None
    tl = json.loads(tl_path.read_text(encoding="utf-8"))
    st = failover_stats(rows, lg.parse_iso_ms(tl["t0_utc"]), lg.parse_iso_ms(tl.get("stop_utc")),
                        tl.get("stop_at_planned_s", STOP_AT_S), tl.get("duration_s", DURATION_S))
    sp = out_dir / "summary.json"
    try:
        summary = json.loads(sp.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        summary = {}
    summary["failover"] = {"n_users": tl["n_users"], **st}
    write_json(sp, summary)
    return summary["failover"]


def cmd_run(a: argparse.Namespace) -> int:
    out_dir = Path(a.out_dir).expanduser() if a.out_dir else lg.default_out_dir()
    out_dir.mkdir(parents=True, exist_ok=True)
    raw_path = out_dir / "loadgen_raw.jsonl"
    raw = lg.read_raw(raw_path)
    if a.users:
        n = a.users
    else:
        c3 = lg.summarize_config(raw, "c3")
        if c3 is None:
            raise SystemExit("no c3 rows in loadgen_raw.jsonl: run `loadgen.py run --config c3` first, or give --users")
        n = max(1, math.floor(c3["capacity"] * 0.5))
        print(f"capacity(c3) = {c3['capacity']} -> N_f = max(1, floor({c3['capacity']} * 0.5)) = {n}", flush=True)
    run = max([int(r.get("run") or 0) for r in raw if r.get("config") == "failover"], default=0) + 1
    tl_path = out_dir / ("failover_timeline.json" if run == 1 else f"failover_timeline_run{run}.json")
    if run > 1:
        print(f"NOTE failover already ran {run - 1} time(s); hw_checker uses run 1. This is run {run}.", flush=True)
    if a.duration != DURATION_S or a.stop_at != STOP_AT_S:
        print(f"WARNING duration {a.duration}s / stop at {a.stop_at}s differ from the protocol (90 s / 30 s): "
              "test run only, do not submit these rows", file=sys.stderr)
    stop_cmd = a.stop_cmd or f"bash {shlex.quote(str(SERVE_SH))} kill-port 8002"
    restart_cmd = a.restart_cmd if a.restart_cmd is not None else f"bash {shlex.quote(str(SERVE_SH))} up c3"
    target = lg.Target(a.url, lg.read_api_key(a.key_file), allow_remote=a.allow_remote_url)
    order, items = lg.load_items(Path(a.hidden_dir).expanduser(), Path(a.manifest).expanduser() if a.manifest else None,
                                 a.model, lg.resolve_image_size(a.image_size), no_resize=a.no_resize,
                                 verify_sha=not a.no_verify)
    stop: dict = {}

    def stopper(t0: float) -> None:
        time.sleep(max(0.0, t0 + a.stop_at - lg.now()))
        stop.update(ms=int(lg.now() * 1000), rc=-1, out=["stop command did not finish"])  # kept if it raises
        rc, txt = run_cmd(stop_cmd)
        m = re.search(r"stop_utc=(\S+)", txt)  # serve.sh takes its time right before the kill
        if m:
            stop["ms"] = lg.parse_iso_ms(m.group(1))
        stop.update(rc=rc, out=txt.splitlines()[-1:] or [""])

    threads: list[threading.Thread] = []

    def on_start(t0: float) -> None:
        # the gpu-failover scene's clock (FAILOVER_T0): item 10 guessed it from the launch time and missed run 1
        print(f"failover t0_utc={lg.iso_ms(t0)} t0_ms={int(t0 * 1000)}", flush=True)
        th = threading.Thread(target=stopper, args=(t0,), daemon=True)
        th.start()
        threads.append(th)

    print(f"failover run {run}: {n} users · {a.duration}s · stop at second {a.stop_at}: {stop_cmd}", flush=True)
    sink = lg.append_jsonl(raw_path)
    try:
        t0, rows = lg.run_level(target, order, items, config="failover", n=n, run=run, model=a.model,
                                warmup_s=0, measure_s=a.duration, sink=sink, on_start=on_start)
    finally:
        sink.close()
    for th in threads:
        th.join()
    time.sleep(max(0.0, t0 + a.duration - lg.now()))  # never bring the group back before second 90
    restart_s = lg.now()
    rc, _ = run_cmd(restart_cmd) if restart_cmd else (None, "")
    timeline = {"tag": lg.TAG, "t0_utc": lg.iso_ms(t0), "stop_utc": lg.iso_ms(stop["ms"] / 1000),
                "restart_utc": lg.iso_ms(restart_s) if restart_cmd else None, "stopped_upstreams": [GPU1],
                "n_users": n, "run": run, "duration_s": a.duration, "stop_at_planned_s": a.stop_at,
                "stop_at_s": round((stop["ms"] - t0 * 1000) / 1000, 3), "stop_cmd_rc": stop["rc"],
                "restart_cmd_rc": rc}
    write_json(tl_path, timeline)
    # same inputs as update_summary (the timeline strings), so the printed result equals summary.json
    st = failover_stats(rows, lg.parse_iso_ms(timeline["t0_utc"]), lg.parse_iso_ms(timeline["stop_utc"]),
                        a.stop_at, a.duration)
    print(f"stop at second {timeline['stop_at_s']} (rc {stop['rc']}: {stop['out'][0]}) · restart rc {rc}", flush=True)
    print("  " + "  ".join(f"[{nm}) err {st['errors_' + nm]}/{st['requests_' + nm]} broken {st['stream_broken_' + nm]}"
                           for nm, _, _ in buckets(a.stop_at, a.duration)) + f"  -> {'PASS' if st['pass'] else 'FAIL'}",
          flush=True)
    if abs(timeline["stop_at_s"] - a.stop_at) > 2:
        print("WARNING the stop was more than 2 s away from the planned second", file=sys.stderr)
    update_summary(out_dir)
    print(f"-> {tl_path} · {out_dir / 'summary.json'}", flush=True)
    return 0 if stop["rc"] == 0 else 1


def cmd_summary(a: argparse.Namespace) -> int:
    out_dir = Path(a.out_dir).expanduser() if a.out_dir else lg.default_out_dir()
    fo = update_summary(out_dir)
    print(json.dumps(fo, ensure_ascii=False) if fo else "no failover run 1 (rows + failover_timeline.json) found")
    return 0 if fo else 1


def cmd_self_test(_: argparse.Namespace) -> int:
    t0 = 1_700_000_000_000
    iso = lambda ms: lg.iso_ms(ms / 1000)
    row = lambda s, e, err=None, broken=False: {"t_start": iso(t0 + s), "t_end": iso(t0 + e), "status": 200,
                                                 "error": err, "stream_broken": broken, "completion_tokens": 20,
                                                 "t_first": iso(t0 + s + 100)}
    rows = [row(0, 1_000), row(29_999, 30_500, "stream ended", True),  # in flight at the stop -> [30,40)
            row(29_000, 29_400),                                        # ended before the stop -> [0,30)
            row(30_200, 31_000, "connect"), row(39_999, 40_100),        # [30,40)
            row(40_000, 41_000), row(89_999, 95_000)]                   # [40,90); a late end still counts
    st = failover_stats(rows, t0, t0 + 30_100)
    want = {"requests_0_30": 2, "errors_0_30": 0, "requests_30_40": 3, "errors_30_40": 2, "stream_broken_30_40": 1,
            "requests_40_90": 2, "errors_40_90": 0, "pass": True}
    bad = {k: (st[k], v) for k, v in want.items() if st[k] != v}
    assert not bad, f"failover_stats wrong: {bad}"
    assert not failover_stats(rows + [row(50_000, 51_000, "HTTP 502")], t0, t0 + 30_100)["pass"]
    print("SELF-TEST PASSED: buckets, in-flight rule, stream_broken, pass")
    return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="ReceiptRush failover test (track B)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("run", help="90 s failover run against c3")
    p.add_argument("--users", type=int, help="default max(1, floor(capacity(c3) * 0.5))")
    p.add_argument("--out-dir", help="default ~/hw/results/serving")
    p.add_argument("--hidden-dir", default=os.environ.get("HIDDEN_DIR", "~/hw/hidden_eval"))
    p.add_argument("--manifest", help="default <hidden-dir>/manifest.csv")
    p.add_argument("--url", default=os.environ.get("LB_URL", lg.DEFAULT_URL))
    p.add_argument("--model", default=lg.rc.SERVED_MODEL_NAME)
    p.add_argument("--key-file", help="default ~/.receiptrush/api_key (env AI_API_KEY wins)")
    p.add_argument("--image-size", type=int)
    p.add_argument("--no-resize", action="store_true", help="mock tests only")
    p.add_argument("--no-verify", action="store_true")
    p.add_argument("--allow-remote-url", action="store_true", help="mock tests only")
    p.add_argument("--stop-cmd", help="default: bash ai/serve/serve.sh kill-port 8002")
    p.add_argument("--restart-cmd", help="default: bash ai/serve/serve.sh up c3 ('' = do not restart)")
    p.add_argument("--duration", type=float, default=DURATION_S, help=argparse.SUPPRESS)
    p.add_argument("--stop-at", type=float, default=STOP_AT_S, help=argparse.SUPPRESS)
    p.set_defaults(fn=cmd_run)
    p = sub.add_parser("summary", help="recompute summary.json `failover` from the raw rows")
    p.add_argument("--out-dir")
    p.set_defaults(fn=cmd_summary)
    sub.add_parser("self-test", help="check the counting rules").set_defaults(fn=cmd_self_test)
    a = ap.parse_args(argv)
    return a.fn(a)


if __name__ == "__main__":
    sys.exit(main())
