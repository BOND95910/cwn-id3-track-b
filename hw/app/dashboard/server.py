#!/usr/bin/env python3
"""Live Training Dashboard 1280x720 (stdlib only). Run: python3 server.py [--port 3431]

Panels: 1 Vast.ai instances image | 2 nvidia-smi (GPU0, GPU1) | 3 train/val loss + metric
        | 4 eval progress | corner: UTC clock (s), nonce, short sha of ~/evidence, PHASE.
Env: RESULTS_DIR (~/hw/results/train) · QUALITY_DIR (~/hw/results/quality) · EVIDENCE_REPO (~/evidence)
     PHASE_FILE (~/hw/PHASE) · NONCE · TAG · VAST_IMAGE (png/jpg of the blurred Vast.ai Instances page)
     EVAL_TOTAL (default: lines of QUALITY_DIR/manifest.csv)
"""
import argparse, base64, csv, html, json, os, subprocess, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

H = Path.home()
RESULTS = Path(os.environ.get("RESULTS_DIR", H / "hw/results/train"))
QUALITY = Path(os.environ.get("QUALITY_DIR", H / "hw/results/quality"))
EVID = Path(os.environ.get("EVIDENCE_REPO", H / "evidence"))
PHASE_FILE = Path(os.environ.get("PHASE_FILE", H / "hw/PHASE"))
NONCE = os.environ.get("NONCE", "x8waladvy29q")
TAG = os.environ.get("TAG", "hw-3b-x8wala")
VAST_IMAGE = os.environ.get("VAST_IMAGE", str(H / "hw/dashboard/vast.jpg"))  # capture.sh copies it here


def sh(cmd, timeout=4):
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout).stdout.strip()
    except Exception:
        return ""


def read_csv(p):
    try:
        with open(p, newline="") as f:
            return list(csv.DictReader(f))
    except Exception:
        return []


def fnum(v):
    try:
        x = float(v)
        return x if x == x else None
    except Exception:
        return None


def gpus():
    out = sh(["nvidia-smi", "--query-gpu=index,name,utilization.gpu,memory.used,memory.total,temperature.gpu,power.draw",
              "--format=csv,noheader,nounits"])
    rows = []
    for ln in out.splitlines():
        p = [x.strip() for x in ln.split(",")]
        if len(p) >= 5:
            rows.append(p)
    return rows


def jsonl_stats(p):
    n = err = 0
    ups = {}
    try:
        with open(p) as f:
            for ln in f:
                try:
                    d = json.loads(ln)
                except Exception:
                    continue
                n += 1
                if d.get("error") or d.get("status") != 200:
                    err += 1
                u = str(d.get("x_upstream") or "-").split(",")[0].strip()
                ups[u] = ups.get(u, 0) + 1
    except Exception:
        pass
    return n, err, ups


def chart(train, val):
    W, Hh, L, B, T, R = 600, 235, 46, 22, 14, 46
    xs = [fnum(r.get("step")) for r in train + val]
    xs = [x for x in xs if x is not None]
    tl = [(fnum(r.get("step")), fnum(r.get("train_loss"))) for r in train]
    tl = [(a, b) for a, b in tl if a is not None and b is not None]
    vl = [(fnum(r.get("step")), fnum(r.get("val_loss"))) for r in val]
    vl = [(a, b) for a, b in vl if a is not None and b is not None]
    vm = [(fnum(r.get("step")), fnum(r.get("val_metric"))) for r in val]
    vm = [(a, b) for a, b in vm if a is not None and b is not None]
    if not xs or not (tl or vl):
        return f'<svg width="{W}" height="{Hh}"><text x="20" y="110" fill="#8b98a5" font-size="16">รอ train-log.csv … (no data yet)</text></svg>'
    x0, x1 = min(xs), max(max(xs), min(xs) + 1)
    ys = [b for _, b in tl + vl]
    y1 = max(ys) * 1.05 or 1
    y0 = 0.0
    px = lambda x: L + (x - x0) / (x1 - x0) * (W - L - R)
    py = lambda y: T + (1 - (y - y0) / (y1 - y0)) * (Hh - T - B)
    mx = max([b for _, b in vm] + [1e-9])
    pm = lambda y: T + (1 - y / (mx * 1.05)) * (Hh - T - B)

    def path(pts, f, col, dots=False):
        if not pts:
            return ""
        s = f'<polyline fill="none" stroke="{col}" stroke-width="1.8" points="' + " ".join(f"{px(a):.1f},{f(b):.1f}" for a, b in pts) + '"/>'
        if dots:
            s += "".join(f'<circle cx="{px(a):.1f}" cy="{f(b):.1f}" r="3.5" fill="{col}"/>' for a, b in pts)
        return s

    g = f'<line x1="{L}" y1="{Hh-B}" x2="{W-R}" y2="{Hh-B}" stroke="#3a4654"/><line x1="{L}" y1="{T}" x2="{L}" y2="{Hh-B}" stroke="#3a4654"/>'
    g += f'<text x="4" y="{T+10}" fill="#8b98a5" font-size="11">{y1:.2f}</text><text x="4" y="{Hh-B}" fill="#8b98a5" font-size="11">0</text>'
    g += f'<text x="{L}" y="{Hh-6}" fill="#8b98a5" font-size="11">step {x0:.0f}</text><text x="{W-R-60}" y="{Hh-6}" fill="#8b98a5" font-size="11">step {x1:.0f}</text>'
    g += f'<text x="{W-R+4}" y="{T+10}" fill="#f2b84b" font-size="11">{mx:.1f}</text>'
    return (f'<svg width="{W}" height="{Hh}" font-family="monospace">{g}' + path(tl, py, "#4ea1ff") + path(vl, py, "#ff6b6b", True)
            + path(vm, pm, "#f2b84b", True) + "</svg>")


def render():
    now = time.strftime("%Y-%m-%d %H:%M:%S", time.gmtime())
    phase = PHASE_FILE.read_text().strip() if PHASE_FILE.exists() else "-"
    sha = sh(["git", "-C", str(EVID), "rev-parse", "--short", "HEAD"]) or "-"
    train, val = read_csv(RESULTS / "train-log.csv"), read_csv(RESULTS / "val-log.csv")
    # panel 1
    img = ""
    if os.path.isfile(VAST_IMAGE):
        mime = "image/png" if VAST_IMAGE.endswith(".png") else "image/jpeg"
        img = f'<img src="data:{mime};base64,{base64.b64encode(open(VAST_IMAGE, "rb").read()).decode()}" style="width:100%;height:238px;object-fit:contain">'
    else:
        img = '<div class="dim">ไม่พบภาพหน้า Vast.ai (VAST_IMAGE) — Playwright ต้องบันทึกภาพที่เบลอแล้วไว้ที่ dashboard/vast_instances.png</div>'
    # panel 2
    g = gpus()
    if g:
        p2 = ""
        for i, r in enumerate(g[:2] if len(g) >= 2 else g):
            util, mu, mt = fnum(r[2]) or 0, fnum(r[3]) or 0, fnum(r[4]) or 1
            extra = f" · {r[5]}°C" if len(r) > 5 else ""
            extra += f" · {r[6]}W" if len(r) > 6 else ""
            p2 += (f'<div class="gpu"><b>GPU {r[0]}</b> {html.escape(r[1])}{extra}'
                   f'<div class="lbl">util {util:.0f}%</div><div class="bar"><i style="width:{min(util,100):.0f}%;background:#3ddc84"></i></div>'
                   f'<div class="lbl">mem {mu:.0f} / {mt:.0f} MiB</div><div class="bar"><i style="width:{min(mu/mt*100,100):.0f}%;background:#4ea1ff"></i></div></div>')
        if len(g) < 2:
            p2 += '<div class="dim">พบ GPU เพียง 1 ใบ (ต้องการ 2)</div>'
    else:
        p2 = '<div class="gpu"><b style="color:#ff6b6b">ไม่พบ GPU</b> (nvidia-smi ใช้ไม่ได้ · no GPU found)</div>'
    # panel 3
    last = train[-1] if train else {}
    lv = val[-1] if val else {}
    s3 = (f'step {last.get("step","-")} · epoch {last.get("epoch","-")} · train_loss {last.get("train_loss","-")}'
          f'<br>val_loss {lv.get("val_loss","-")} · val_metric (total_exact%) {lv.get("val_metric","-")}')
    # panel 4
    total = os.environ.get("EVAL_TOTAL")
    if total is None:
        try:
            total = str(max(sum(1 for _ in open(QUALITY / "manifest.csv")) - 1, 0))
        except Exception:
            total = "?"
    p4 = ""
    for name in ("baseline_predictions.jsonl", "predictions.jsonl"):
        n, e, ups = jsonl_stats(QUALITY / name)
        pct = min(n / int(total) * 100, 100) if total.isdigit() and int(total) else 0
        u = " · ".join(f"{html.escape(k)}: {v}" for k, v in sorted(ups.items())) or "-"
        p4 += (f'<div class="lbl">{name}: <b>{n} / {total}</b> · errors {e}</div>'
               f'<div class="bar"><i style="width:{pct:.0f}%;background:#f2b84b"></i></div><div class="dim">upstream: {u}</div>')
    return f'''<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="4"><title>Live Training Dashboard</title>
<style>*{{box-sizing:border-box}}body{{margin:0;width:1280px;height:720px;overflow:hidden;background:#0d1117;color:#e6edf3;font:13px/1.4 monospace}}
.top{{height:44px;display:flex;justify-content:space-between;align-items:center;padding:0 14px;background:#161b22;border-bottom:1px solid #30363d;font-size:14px}}
.top b{{color:#f2b84b}}.grid{{display:grid;grid-template-columns:640px 640px;grid-template-rows:338px 338px}}
.p{{border:1px solid #30363d;padding:8px 12px;overflow:hidden}}.p h2{{margin:0 0 6px;font-size:14px;color:#8fb7ff}}
.bar{{height:14px;background:#21262d;border-radius:3px;margin:2px 0 6px}}.bar i{{display:block;height:100%;border-radius:3px}}
.dim{{color:#8b98a5}}.lbl{{margin-top:4px}}.gpu{{margin-bottom:10px}}</style></head><body>
<div class="top"><span>Live Training Dashboard · {html.escape(TAG)}</span>
<span>UTC <b id="clk">{now}</b> · nonce <b>{html.escape(NONCE)}</b> · commit <b>{html.escape(sha)}</b> · phase <b>{html.escape(phase)}</b></span></div>
<div class="grid">
<div class="p"><h2>1 · Vast.ai Instances</h2>{img}</div>
<div class="p"><h2>2 · nvidia-smi (GPU 0 / GPU 1)</h2>{p2}</div>
<div class="p"><h2>3 · <span style="color:#4ea1ff">train loss</span> · <span style="color:#ff6b6b">val loss</span> · <span style="color:#f2b84b">val metric</span></h2>{chart(train, val)}<div>{s3}</div></div>
<div class="p"><h2>4 · Eval progress</h2>{p4}</div></div>
<script>setInterval(function(){{document.getElementById('clk').textContent=new Date().toISOString().slice(0,19).replace('T',' ')}},250)</script>
</body></html>'''


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith("/health"):
            body, ct = b"ok", "text/plain"
        else:
            body, ct = render().encode(), "text/html; charset=utf-8"
        self.send_response(200)
        self.send_header("Content-Type", ct)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=int(os.environ.get("DASH_PORT", 3431)))
    a = ap.parse_args()
    print(f"dashboard on http://{a.host}:{a.port}/", flush=True)
    ThreadingHTTPServer((a.host, a.port), Handler).serve_forever()
