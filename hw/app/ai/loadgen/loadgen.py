#!/usr/bin/env python3
"""ReceiptRush · Serving benchmark (track B) · block B11.

Closed-loop streaming load generator. It runs ON the rented machine and always sends to NGINX
(http://127.0.0.1:8080) so every request gets a `$request_id` in nginx_access.log.

Protocol (spec README "การวัด Serving", track B · spec 08 SLO):
  * request = the real request of the system (DESIGN 2.2: same system prompt, image_size, temperature 0,
    max_tokens 512, logprobs true / top_logprobs 1) plus "stream": true and
    "stream_options": {"include_usage": true}
  * N simulated users, think time 0: send -> read the stream to [DONE] -> send the next item at once.
    User u (from 0) sends its request j (from 0) with ORDER[(u + j) % len(ORDER)]; ORDER = manifest ids
    sorted by sha256(f"{NONCE}:{id}")
  * levels N = 1, 2, 4, 8, 16, 32, 64, 128, 256, 512 · each level: warm-up 10 s + measure 60 s; no new
    request starts after 70 s, requests in flight are read to the end (they are recorded too)
  * stop after 2 failing levels in a row, or when every level has run
  * per request: t_start (sent) · t_first (first chunk whose delta.content is not empty; the opening
    chunk with content "" does not count) · t_end ([DONE] or the moment the request failed)
    ttft_ms = t_first - t_start · speed_tps = (completion_tokens - 1) / max(t_end - t_first, 0.001 s)
  * error = HTTP not 200 · timeout (60 s up to the last chunk) · connection failure · stream ended
    before [DONE] (stream_broken) · completion_tokens < 2
  * SLO of one level: p95 ttft_ms <= 2000 AND p5 speed_tps >= 15.0 AND error rate < 1 %
  * percentile = nearest rank: xs sorted ascending, p(q) = xs[ceil(q * len(xs)) - 1]

Files (default ~/hw/results/serving/, override with --out-dir or RESULTS_DIR=<..>/results):
  loadgen_raw.jsonl  one line per request ever sent (warm-up and errors included), appended, never
                     truncated. Each repeat of (config, n) gets the next `run` number.
  summary.json       `slo`, `c1` `c2` `c3` (capacity + levels) recomputed from loadgen_raw.jsonl ONLY with
                     the hw_checker definitions; every other key (e.g. `failover` written by failover.py)
                     is kept as it is.

Usage
  python3 ai/loadgen/loadgen.py run --config c3                       # full sweep for one layout
  python3 ai/loadgen/loadgen.py run --config c1 --levels 1,2,4        # part of the sweep
  python3 ai/loadgen/loadgen.py summary                               # rebuild summary.json
  python3 ai/loadgen/loadgen.py order                                 # print ORDER (check only)
  mock mode: AI_API_KEY=hw-mock-key python3 ai/loadgen/loadgen.py run --config c3 --no-resize ...

Inputs: --hidden-dir (default ~/hw/hidden_eval) holds manifest.csv (id, sha256) and one image per id
(file name = id + extension). The images are read locally and sent ONLY to the loopback NGINX; a URL
whose host is not 127.0.0.1 / localhost / ::1 is refused unless --allow-remote-url (mock tests in a
docker network only).

API key: env AI_API_KEY, else the file --key-file (default ~/.receiptrush/api_key, written by
ai/serve/serve.sh). The key is never printed nor written to any output.

Library use (failover.py): load_items(), Target, run_level(), summarize_level(), nearest_rank(),
iso_ms(), parse_iso_ms(), append_jsonl(), next_run().

Only the standard library is needed (Pillow for the image resize, as everywhere else in ai/).
"""

from __future__ import annotations

import argparse
import base64
import csv
import datetime as _dt
import hashlib
import http.client
import json
import math
import os
import socket
import sys
import threading
import time
import urllib.parse
from pathlib import Path
from typing import Any, Callable, Iterable

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "train"))
import rr_common as rc  # noqa: E402  (stdlib-only at import time)

# ---------------------------------------------------------------------------------------------
# Fixed protocol values
# ---------------------------------------------------------------------------------------------
TAG = rc.TAG
NONCE = rc.NONCE
LEVELS = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512]
WARMUP_S = 10
MEASURE_S = 60
REQUEST_TIMEOUT_S = 60.0
MAX_TOKENS = rc.MAX_TOKENS  # 512
SLO = {"ttft_p95_ms_max": 2000, "speed_p5_tps_min": 15.0, "error_rate_pct_lt": 1.0}
CONFIGS = ("c1", "c2", "c3")
DEFAULT_IMAGE_SIZE = 1024  # ai/train/DECISION.md (B02) · overridden by train-config.json image_size
DEFAULT_URL = "http://127.0.0.1:8080"
LOOPBACK = {"127.0.0.1", "localhost", "::1"}


def default_out_dir() -> Path:
    r = os.environ.get("RESULTS_DIR")
    base = Path(r).expanduser() if r else Path.home() / "hw" / "results"
    if base.name in ("train", "quality", "serving"):  # RESULTS_DIR may point at results/train
        base = base.parent
    return base / "serving"


# ---------------------------------------------------------------------------------------------
# Time: one wall-clock anchor + a monotonic clock, ISO 8601 UTC with milliseconds
# ---------------------------------------------------------------------------------------------
_T0_WALL = time.time()
_T0_PERF = time.perf_counter()
_EPOCH = _dt.datetime(1970, 1, 1, tzinfo=_dt.timezone.utc)


def now() -> float:
    """Wall-clock seconds that never jump (NTP steps during a level do not move the timestamps)."""
    return _T0_WALL + (time.perf_counter() - _T0_PERF)


def iso_ms(t: float | None) -> str | None:
    if t is None:
        return None
    ms = int(math.floor(t * 1000.0))
    d = _EPOCH + _dt.timedelta(milliseconds=ms)
    return d.strftime("%Y-%m-%dT%H:%M:%S.") + f"{ms % 1000:03d}Z"


def parse_iso_ms(s: str | None) -> int | None:
    """ISO 8601 UTC string -> integer milliseconds since the epoch (exact, no float rounding)."""
    if not s:
        return None
    s = s.strip()
    if s.endswith("Z"):
        s = s[:-1] + "+00:00"
    d = _dt.datetime.fromisoformat(s)
    if d.tzinfo is None:
        d = d.replace(tzinfo=_dt.timezone.utc)
    return (d - _EPOCH) // _dt.timedelta(milliseconds=1)


# ---------------------------------------------------------------------------------------------
# Hidden set: manifest.csv -> ORDER -> request bodies (encoded once)
# ---------------------------------------------------------------------------------------------
IMAGE_EXT = (".jpg", ".jpeg", ".png", ".JPG", ".JPEG", ".PNG")


def read_manifest(path: Path) -> list[dict[str, str]]:
    with open(path, newline="", encoding="utf-8-sig") as f:
        rows = [{k.strip(): (v or "").strip() for k, v in r.items() if k} for r in csv.DictReader(f)]
    if not rows or "id" not in rows[0]:
        raise SystemExit(f"{path}: needs a header with column 'id' (and 'sha256')")
    ids = [r["id"] for r in rows]
    if len(set(ids)) != len(ids):
        raise SystemExit(f"{path}: duplicate id")
    return rows


def make_order(ids: Iterable[str], nonce: str = NONCE) -> list[str]:
    """README 'ค่าที่ได้จาก nonce': ORDER = sorted(IDS, key=sha256(f"{NONCE}:{id}"))."""
    return sorted(ids, key=lambda i: hashlib.sha256(f"{nonce}:{i}".encode()).hexdigest())


def find_image(hidden_dir: Path, item_id: str) -> Path:
    for ext in IMAGE_EXT:
        p = hidden_dir / f"{item_id}{ext}"
        if p.is_file():
            return p
    hits = [p for p in hidden_dir.glob(f"{item_id}.*") if p.is_file() and p.suffix.lower() != ".csv"]
    if len(hits) == 1:
        return hits[0]
    raise SystemExit(f"no image file for id {item_id} in {hidden_dir}")


def resolve_image_size(cli: int | None) -> int:
    if cli:
        return cli
    if os.environ.get("IMAGE_SIZE"):
        return int(os.environ["IMAGE_SIZE"])
    for p in (Path.home() / "hw" / "results" / "train" / "train-config.json",
              HERE.parents[1] / "results" / "train" / "train-config.json"):
        try:
            v = json.loads(p.read_text(encoding="utf-8")).get("image_size")
            if v:
                return int(v)
        except (OSError, ValueError, TypeError):
            pass
    return DEFAULT_IMAGE_SIZE


def data_url(path: Path, image_size: int, no_resize: bool) -> str:
    if no_resize:  # mock tests on a machine without Pillow: the original bytes, untouched
        mime = "image/png" if path.suffix.lower() == ".png" else "image/jpeg"
        return f"data:{mime};base64," + base64.b64encode(path.read_bytes()).decode()
    return rc.image_data_url(path, image_size)  # long side -> image_size, JPEG q92 (same as eval/web)


def build_body(model: str, url: str) -> bytes:
    """DESIGN 2.2 request + the streaming fields of the Serving benchmark."""
    body = {
        "model": model,
        "temperature": 0,
        "max_tokens": MAX_TOKENS,
        "logprobs": True,
        "top_logprobs": 1,
        "stream": True,
        "stream_options": {"include_usage": True},
        "messages": rc.openai_messages(url),
    }
    return json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


def load_items(hidden_dir: Path, manifest: Path | None, model: str, image_size: int,
               no_resize: bool = False, verify_sha: bool = True) -> tuple[list[str], dict[str, dict]]:
    """-> (ORDER, {id: {"body": bytes, "filename": str}}). Bodies are encoded once, before any level."""
    manifest = manifest or hidden_dir / "manifest.csv"
    rows = read_manifest(manifest)
    order = make_order(r["id"] for r in rows)
    items: dict[str, dict] = {}
    for r in rows:
        p = find_image(hidden_dir, r["id"])
        if verify_sha and r.get("sha256"):
            got = rc.sha256_file(p)
            if got.lower() != r["sha256"].lower():
                raise SystemExit(f"sha256 mismatch for {r['id']} ({p.name}) — manifest {r['sha256'][:12]}… file {got[:12]}…")
        items[r["id"]] = {"body": build_body(model, data_url(p, image_size, no_resize)), "filename": p.name}
    return order, items


# ---------------------------------------------------------------------------------------------
# Target (NGINX) + API key
# ---------------------------------------------------------------------------------------------
class Target:
    def __init__(self, url: str, api_key: str, allow_remote: bool = False):
        u = urllib.parse.urlparse(url)
        if u.scheme != "http":
            raise SystemExit("only http:// to the local NGINX is supported")
        host = u.hostname or ""
        if host not in LOOPBACK and not allow_remote:
            raise SystemExit(f"refusing to send hidden-set images to {host!r}: the target must be the NGINX "
                             "on this machine (127.0.0.1:8080). Use --allow-remote-url only for mock tests.")
        self.host, self.port = host, u.port or 80
        self.path = (u.path.rstrip("/") or "") + "/v1/chat/completions"
        self._auth = "Bearer " + api_key

    def headers(self, item_id: str, filename: str) -> dict[str, str]:
        return {"Content-Type": "application/json", "Accept": "text/event-stream",
                "Authorization": self._auth, "X-Item-Id": item_id,
                "X-Item-Filename": filename, "X-Item-Attempt": "1"}

    def connect(self) -> http.client.HTTPConnection:
        return http.client.HTTPConnection(self.host, self.port, timeout=REQUEST_TIMEOUT_S)


def read_api_key(key_file: str | None) -> str:
    k = os.environ.get("AI_API_KEY", "").strip()
    if k:
        return k
    p = Path(key_file or Path.home() / ".receiptrush" / "api_key").expanduser()
    try:
        k = p.read_text(encoding="utf-8").splitlines()[0].strip()
    except (OSError, IndexError):
        k = ""
    if not k:
        raise SystemExit(f"no API key: set AI_API_KEY or create {p} (ai/serve/serve.sh does that)")
    return k


# ---------------------------------------------------------------------------------------------
# One streamed request
# ---------------------------------------------------------------------------------------------
class _Conn:
    """Keep-alive connection of one simulated user (closed after any error)."""

    def __init__(self, target: Target):
        self.target, self.c = target, None

    def get(self) -> http.client.HTTPConnection:
        if self.c is None:
            self.c = self.target.connect()
        return self.c

    def drop(self) -> None:
        if self.c is not None:
            try:
                self.c.close()
            except Exception:
                pass
        self.c = None


def stream_request(conn: _Conn, item_id: str, item: dict, timeout: float = REQUEST_TIMEOUT_S) -> dict[str, Any]:
    """Send one request, read the SSE stream to [DONE]. Times are wall-clock seconds (float)."""
    target = conn.target
    rec: dict[str, Any] = {"status": 0, "request_id": None, "x_upstream": None, "t_start": None,
                           "t_first": None, "t_end": None, "completion_tokens": None,
                           "stream_broken": False, "error": None, "finish_reason": None}
    p_start = time.perf_counter()
    deadline = p_start + timeout
    rec["t_start"] = now()
    got_status = False
    done = False
    content_chunks = 0
    usage_tokens = None
    sock = None
    try:
        c = conn.get()
        c.timeout = timeout
        c.request("POST", target.path, body=item["body"], headers=target.headers(item_id, item["filename"]))
        sock = c.sock
        if sock is not None:
            sock.settimeout(max(0.001, deadline - time.perf_counter()))
        resp = c.getresponse()
        got_status = True
        rec["status"] = resp.status
        rec["request_id"] = resp.getheader("X-Request-Id")
        rec["x_upstream"] = resp.getheader("X-Upstream")
        if resp.status != 200:
            try:
                resp.read()
            except Exception:
                conn.drop()
            rec["error"] = f"http_{resp.status}"
            rec["t_end"] = now()
            if resp.will_close:
                conn.drop()
            return rec
        while True:
            rem = deadline - time.perf_counter()
            if rem <= 0:
                raise socket.timeout("deadline")
            if sock is not None:
                sock.settimeout(rem)
            line = resp.readline()
            if not line:
                break  # EOF before [DONE]
            line = line.strip()
            if not line.startswith(b"data:"):
                continue
            data = line[5:].strip()
            if data == b"[DONE]":
                done = True
                rec["t_end"] = now()
                break
            try:
                ev = json.loads(data)
            except ValueError:
                continue
            if isinstance(ev, dict) and ev.get("error"):
                rec["error"] = "stream_error_event"
                break
            for ch in ev.get("choices") or ():
                piece = (ch.get("delta") or {}).get("content")
                if piece:
                    content_chunks += 1
                    if rec["t_first"] is None:
                        rec["t_first"] = now()
                if ch.get("finish_reason"):
                    rec["finish_reason"] = ch["finish_reason"]
            u = ev.get("usage")
            if isinstance(u, dict) and u.get("completion_tokens") is not None:
                usage_tokens = int(u["completion_tokens"])
        if done:
            try:  # consume the end of the chunked body so the connection can be reused
                if sock is not None:
                    sock.settimeout(5)
                resp.read()
            except Exception:
                conn.drop()
            if resp.will_close:
                conn.drop()
        else:
            conn.drop()
    except (socket.timeout, TimeoutError):
        conn.drop()
        rec["error"] = "timeout_60s"
        rec["status"] = 0  # schema: 0 when connection failed or timeout
        rec["t_end"] = now()
        rec["completion_tokens"] = usage_tokens if usage_tokens is not None else content_chunks
        return rec
    except Exception as e:  # refused / reset / IncompleteRead / RemoteDisconnected ...
        conn.drop()
        rec["t_end"] = now()
        if got_status:  # 200 received, the stream broke before [DONE]
            rec["stream_broken"] = True
            rec["error"] = f"stream_broken:{type(e).__name__}"
        else:
            rec["status"] = 0
            rec["error"] = f"connect:{type(e).__name__}"
        rec["completion_tokens"] = usage_tokens if usage_tokens is not None else content_chunks
        return rec

    rec["completion_tokens"] = usage_tokens if usage_tokens is not None else content_chunks
    if rec["t_end"] is None:
        rec["t_end"] = now()
    if rec["error"] is None and not done:
        rec["stream_broken"] = True
        rec["error"] = "stream_broken:eof_before_done"
    elif rec["error"] == "stream_error_event":
        rec["stream_broken"] = True
    elif rec["error"] is None:
        if rec["t_end"] - rec["t_start"] > timeout:
            rec["error"] = "timeout_60s"
            rec["status"] = 0
        elif rec["t_first"] is None:
            rec["error"] = "no_content"
        elif (rec["completion_tokens"] or 0) < 2:
            rec["error"] = "completion_tokens_lt_2"
    return rec


# ---------------------------------------------------------------------------------------------
# One level: N closed-loop users for warmup + measure seconds
# ---------------------------------------------------------------------------------------------
def to_row(rec: dict[str, Any], *, config: str, n: int, run: int, user: int, j: int, item_id: str,
           level_start: float, model: str, warmup_s: float, measure_s: float) -> dict[str, Any]:
    ts, tf, te = iso_ms(rec["t_start"]), iso_ms(rec["t_first"]), iso_ms(rec["t_end"])
    row = {"tag": TAG, "config": config, "n": n, "run": run, "user": user, "j": j, "item_id": item_id,
           "model": model, "level_start": iso_ms(level_start),
           "t_start": ts, "t_first": tf, "t_end": te,
           "status": rec["status"], "request_id": rec["request_id"], "x_upstream": rec["x_upstream"],
           "completion_tokens": rec["completion_tokens"], "stream_broken": bool(rec["stream_broken"]),
           "finish_reason": rec["finish_reason"], "error": rec["error"],
           "ttft_ms": None, "speed_tps": None}
    if (warmup_s, measure_s) != (WARMUP_S, MEASURE_S):
        row["warmup_s"], row["measure_s"] = warmup_s, measure_s
    m = _row_metrics(row)
    row["ttft_ms"] = m["ttft_ms"]
    row["speed_tps"] = None if m["speed_tps"] is None else round(m["speed_tps"], 3)
    return row


def run_level(target: Target, order: list[str], items: dict[str, dict], *, config: str, n: int, run: int,
              model: str, warmup_s: float = WARMUP_S, measure_s: float = MEASURE_S,
              sink: Callable[[dict], None] | None = None, level_start: float | None = None,
              on_start: Callable[[float], None] | None = None) -> tuple[float, list[dict]]:
    """Run one level; every finished request goes to sink(row) at once. -> (level_start, rows).

    No request starts at or after level_start + warmup_s + measure_s; the ones in flight are read to the
    end (each has its own 60 s limit). failover.py: config="failover", warmup_s=0, measure_s=90.
    """
    rows: list[dict] = []
    lock = threading.Lock()
    L = len(order)
    t_level = level_start if level_start is not None else now()
    t_stop = t_level + warmup_s + measure_s

    def user_loop(u: int) -> None:
        conn = _Conn(target)
        j = 0
        try:
            while now() < t_stop:
                item_id = order[(u + j) % L]
                rec = stream_request(conn, item_id, items[item_id])
                row = to_row(rec, config=config, n=n, run=run, user=u, j=j, item_id=item_id,
                             level_start=t_level, model=model, warmup_s=warmup_s, measure_s=measure_s)
                with lock:
                    rows.append(row)
                    if sink:
                        sink(row)
                j += 1
        finally:
            conn.drop()

    threading.stack_size(512 * 1024)
    threads = [threading.Thread(target=user_loop, args=(u,), name=f"user{u}", daemon=True) for u in range(n)]
    wait = t_level - now()
    if wait > 0:
        time.sleep(wait)
    if on_start:
        on_start(t_level)
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    return t_level, rows


# ---------------------------------------------------------------------------------------------
# Statistics (hw_checker definitions, computed from the ISO strings of loadgen_raw.jsonl)
# ---------------------------------------------------------------------------------------------
def nearest_rank(xs: list[float], q: float) -> float | None:
    if not xs:
        return None
    s = sorted(xs)
    k = math.ceil(q * len(s)) - 1
    return s[min(max(k, 0), len(s) - 1)]


def _row_metrics(row: dict) -> dict[str, Any]:
    ts, tf, te = parse_iso_ms(row.get("t_start")), parse_iso_ms(row.get("t_first")), parse_iso_ms(row.get("t_end"))
    ttft = (tf - ts) if (tf is not None and ts is not None) else None
    speed = None
    ct = row.get("completion_tokens")
    if tf is not None and te is not None and ct is not None:
        speed = (ct - 1) / max((te - tf) / 1000.0, 0.001)  # unrounded: the SLO compares this to 15.0
    return {"ts": ts, "ttft_ms": ttft, "speed_tps": speed}


def is_error(row: dict) -> bool:
    return bool(row.get("error")) or row.get("status") != 200 or bool(row.get("stream_broken")) \
        or (row.get("completion_tokens") or 0) < 2 or row.get("t_first") is None


def summarize_level(rows: list[dict]) -> dict[str, Any]:
    """rows of ONE (config, n, run). Window [level_start + warm-up, level_start + warm-up + 60 s)."""
    if not rows:
        return {"requests": 0}
    r0 = rows[0]
    ls = parse_iso_ms(r0["level_start"])
    w = int(round(float(r0.get("warmup_s", WARMUP_S)) * 1000))
    m = int(round(float(r0.get("measure_s", MEASURE_S)) * 1000))
    lo, hi = ls + w, ls + w + m
    counted, ok = [], []
    for r in rows:
        mt = _row_metrics(r)
        if mt["ts"] is None or not (lo <= mt["ts"] < hi):
            continue
        counted.append(r)
        if not is_error(r):
            ok.append((r, mt))
    errors = len(counted) - len(ok)
    err_pct = (errors * 100.0 / len(counted)) if counted else 100.0
    ttfts = [mt["ttft_ms"] for _, mt in ok]
    speeds = [mt["speed_tps"] for _, mt in ok]
    secs = m / 1000.0
    p95 = nearest_rank(ttfts, 0.95)
    p5 = nearest_rank(speeds, 0.05)
    tokens = sum(int(r.get("completion_tokens") or 0) for r, _ in ok)
    passed = bool(counted) and bool(ok) and err_pct < SLO["error_rate_pct_lt"] \
        and p95 is not None and p95 <= SLO["ttft_p95_ms_max"] and p5 is not None and p5 >= SLO["speed_p5_tps_min"]
    return {"n": r0["n"], "run": r0["run"], "level_start": r0["level_start"],
            "requests": len(counted), "ok": len(ok), "errors": errors,
            "error_rate_pct": round(err_pct, 4),
            "throughput_rps": round(len(ok) / secs, 4),
            "ttft_p95_ms": p95, "speed_p5_tps": None if p5 is None else round(p5, 3),
            "tokens_per_s": round(tokens / secs, 3),
            "pass": passed,
            "sent_total": len(rows),
            "stream_broken": sum(1 for r in counted if r.get("stream_broken"))}


def read_raw(path: Path) -> list[dict]:
    rows = []
    if not path.exists():
        return rows
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line:
                try:
                    rows.append(json.loads(line))
                except ValueError:
                    pass  # a line cut by a crash; never rewritten
    return rows


def next_run(raw_rows: list[dict], config: str, n: int) -> int:
    runs = [int(r.get("run") or 0) for r in raw_rows if r.get("config") == config and r.get("n") == n]
    return (max(runs) if runs else 0) + 1


def summarize_config(raw_rows: list[dict], config: str) -> dict[str, Any] | None:
    groups: dict[tuple[int, int], list[dict]] = {}
    for r in raw_rows:
        if r.get("config") == config:
            groups.setdefault((int(r["n"]), int(r["run"])), []).append(r)
    if not groups:
        return None
    levels = [summarize_level(groups[k]) for k in sorted(groups)]
    first = [x for x in levels if x["run"] == 1]  # hw_checker uses the first run of every level
    cap = max([x["n"] for x in first if x["pass"]], default=0)
    return {"capacity": cap, "levels": levels}


def write_summary(out_dir: Path, raw_rows: list[dict] | None = None) -> dict[str, Any]:
    raw_path = out_dir / "loadgen_raw.jsonl"
    raw_rows = read_raw(raw_path) if raw_rows is None else raw_rows
    sp = out_dir / "summary.json"
    try:
        summary = json.loads(sp.read_text(encoding="utf-8"))
        if not isinstance(summary, dict):
            summary = {}
    except (OSError, ValueError):
        summary = {}
    summary["tag"] = TAG
    summary["slo"] = {"ttft_p95_ms": SLO["ttft_p95_ms_max"], "speed_p5_tps": SLO["speed_p5_tps_min"],
                      "error_rate_pct_lt": SLO["error_rate_pct_lt"], "max_tokens": MAX_TOKENS,
                      "warmup_s": WARMUP_S, "measure_s": MEASURE_S, "timeout_s": REQUEST_TIMEOUT_S,
                      "percentile": "nearest-rank"}
    for cfg in CONFIGS:
        s = summarize_config(raw_rows, cfg)
        if s is not None:
            summary[cfg] = s
    tmp = sp.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, sp)
    return summary


class JsonlAppender:
    """Thread-safe line appender (flush per line: a crash keeps every finished request)."""

    def __init__(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.f = open(path, "a", encoding="utf-8")
        self.lock = threading.Lock()

    def __call__(self, row: dict) -> None:
        line = json.dumps(row, ensure_ascii=False) + "\n"
        with self.lock:
            self.f.write(line)
            self.f.flush()

    def close(self) -> None:
        with self.lock:
            self.f.flush()
            os.fsync(self.f.fileno())
            self.f.close()


def append_jsonl(path: Path) -> JsonlAppender:
    return JsonlAppender(path)


# ---------------------------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------------------------
def _fmt(v: Any, nd: int = 1) -> str:
    return "-" if v is None else (f"{v:.{nd}f}" if isinstance(v, float) else str(v))


def _progress(out_dir: Path, msg: str) -> None:
    line = f"[loadgen {iso_ms(now())}] {msg}"
    print(line, flush=True)
    try:
        with open(out_dir / "loadgen_progress.log", "a", encoding="utf-8") as f:
            f.write(line + "\n")
    except OSError:
        pass


def cmd_run(a: argparse.Namespace) -> int:
    out_dir = Path(a.out_dir).expanduser() if a.out_dir else default_out_dir()
    out_dir.mkdir(parents=True, exist_ok=True)
    hidden = Path(a.hidden_dir).expanduser()
    levels = [int(x) for x in a.levels.split(",")] if a.levels else list(LEVELS)
    if a.warmup != WARMUP_S or a.measure != MEASURE_S:
        print(f"WARNING: warm-up {a.warmup}s / measure {a.measure}s differ from the protocol (10 s / 60 s) — "
              "test run only, do not submit these rows", file=sys.stderr)
    target = Target(a.url, read_api_key(a.key_file), allow_remote=a.allow_remote_url)
    image_size = resolve_image_size(a.image_size)
    if not a.no_resize:
        try:
            import PIL  # noqa: F401
        except ImportError:
            raise SystemExit("Pillow is needed to resize the images to image_size (pip install pillow); "
                             "--no-resize is for mock tests only")
    t_load = time.perf_counter()
    order, items = load_items(hidden, Path(a.manifest).expanduser() if a.manifest else None,
                              a.model, image_size, no_resize=a.no_resize, verify_sha=not a.no_verify)
    _progress(out_dir, f"config={a.config} model={a.model} items={len(order)} image_size="
                       f"{'original' if a.no_resize else image_size} levels={levels} "
                       f"target={target.host}:{target.port} (bodies ready in {time.perf_counter() - t_load:.1f}s)")
    raw_path = out_dir / "loadgen_raw.jsonl"
    raw_rows = read_raw(raw_path)
    sink = append_jsonl(raw_path)
    fails_in_row = 0
    try:
        for n in levels:
            run = next_run(raw_rows, a.config, n)
            _progress(out_dir, f"level n={n} run={run} start (warm-up {a.warmup}s + measure {a.measure}s)")
            _, rows = run_level(target, order, items, config=a.config, n=n, run=run, model=a.model,
                                warmup_s=a.warmup, measure_s=a.measure, sink=sink)
            raw_rows.extend(rows)
            s = summarize_level(rows)
            ups: dict[str, int] = {}
            for r in rows:
                ups[str(r.get("x_upstream"))] = ups.get(str(r.get("x_upstream")), 0) + 1
            _progress(out_dir, f"level n={n} run={run} {'PASS' if s['pass'] else 'FAIL'} · counted {s['requests']} "
                               f"(sent {s['sent_total']}) · err {s['errors']} ({_fmt(s['error_rate_pct'], 2)}%) · "
                               f"ttft p95 {_fmt(s['ttft_p95_ms'])} ms · speed p5 {_fmt(s['speed_p5_tps'], 2)} tok/s · "
                               f"{_fmt(s['throughput_rps'], 2)} req/s · {_fmt(s['tokens_per_s'], 1)} tok/s · "
                               f"upstreams {ups}")
            fails_in_row = 0 if s["pass"] else fails_in_row + 1
            if fails_in_row >= 2:
                _progress(out_dir, f"stop: 2 levels in a row failed the SLO (last n={n})")
                break
    finally:
        sink.close()
        summary = write_summary(out_dir)
    cs = summary.get(a.config) or {}
    _progress(out_dir, f"{a.config} capacity = {cs.get('capacity')} · {out_dir / 'summary.json'}")
    return 0


def cmd_summary(a: argparse.Namespace) -> int:
    out_dir = Path(a.out_dir).expanduser() if a.out_dir else default_out_dir()
    s = write_summary(out_dir)
    for cfg in CONFIGS:
        if cfg in s:
            print(f"{cfg}: capacity {s[cfg]['capacity']} · " + " ".join(
                f"n{x['n']}r{x['run']}={'P' if x['pass'] else 'F'}" for x in s[cfg]["levels"]))
    print(out_dir / "summary.json")
    return 0


def cmd_order(a: argparse.Namespace) -> int:
    hidden = Path(a.hidden_dir).expanduser()
    rows = read_manifest(Path(a.manifest).expanduser() if a.manifest else hidden / "manifest.csv")
    for i, x in enumerate(make_order(r["id"] for r in rows)):
        print(i, x)
    return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="ReceiptRush Serving benchmark (track B, streaming TTFT)")
    sub = ap.add_subparsers(dest="cmd", required=True)

    def common(p: argparse.ArgumentParser) -> None:
        p.add_argument("--out-dir", help="default ~/hw/results/serving")
        p.add_argument("--hidden-dir", default=os.environ.get("HIDDEN_DIR", "~/hw/hidden_eval"))
        p.add_argument("--manifest", help="default <hidden-dir>/manifest.csv")

    p = sub.add_parser("run", help="run the level sweep for one layout")
    common(p)
    p.add_argument("--config", required=True, choices=CONFIGS)
    p.add_argument("--levels", help="comma list, default 1,2,4,...,512")
    p.add_argument("--url", default=os.environ.get("LB_URL", DEFAULT_URL))
    p.add_argument("--model", default=rc.SERVED_MODEL_NAME, help="default receiptrush-vlm (the trained model)")
    p.add_argument("--key-file", help="default ~/.receiptrush/api_key (env AI_API_KEY wins)")
    p.add_argument("--image-size", type=int, help="default train-config.json image_size, else 1024")
    p.add_argument("--no-resize", action="store_true", help="send the original image bytes (mock tests only)")
    p.add_argument("--no-verify", action="store_true", help="skip the sha256 check against manifest.csv")
    p.add_argument("--allow-remote-url", action="store_true", help="allow a non-loopback NGINX (mock tests only)")
    p.add_argument("--warmup", type=float, default=WARMUP_S, help=argparse.SUPPRESS)
    p.add_argument("--measure", type=float, default=MEASURE_S, help=argparse.SUPPRESS)
    p.set_defaults(fn=cmd_run)

    p = sub.add_parser("summary", help="recompute summary.json from loadgen_raw.jsonl")
    p.add_argument("--out-dir")
    p.set_defaults(fn=cmd_summary)

    p = sub.add_parser("order", help="print ORDER of the hidden set")
    common(p)
    p.set_defaults(fn=cmd_order)

    a = ap.parse_args(argv)
    return a.fn(a)


if __name__ == "__main__":
    sys.exit(main())
