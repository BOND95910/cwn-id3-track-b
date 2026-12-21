"""C1 (README:438 · C1a): build results/deploy/E2E.md from the gpu-e2e scene and check every request_id in NGINX's log.

    python -X utf8 make-e2e.py results-gpu-e2e.json                       # phase `serve`: log on the rented machine
    python -X utf8 make-e2e.py results-gpu-e2e.json --local <access log>  # rehearsal against a local log

Rows come from the scene's `e2e-rows` annotation (item · status · request_id · upstream, 90-gpu-scenes.spec.ts).
Remote mode greps ~/hw/results/serving/nginx_access.log over ssh ($SSH_TARGET root@host · $SSH_PORT) and copies
E2E.md to ~/hw/results/deploy/ while the phase is still `serve`, so the recorder hashes it. Exit 1 when a request_id
is missing from the log or only one GPU group answered (C1a would score 0); the file is still written for a look.
"""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

GROUP = {"8001": "GPU 0", "8002": "GPU 1"}  # README 2 แทร็ก: track B
LOG = "~/hw/results/serving/nginx_access.log"


def rows_of(report):
    def annotations(suite):
        for sp in suite.get("specs", []):
            for t in sp["tests"]:
                yield from t.get("annotations", [])
                for r in t["results"]:
                    yield from r.get("annotations", [])
        for child in suite.get("suites", []):
            yield from annotations(child)

    for s in json.loads(Path(report).read_text(encoding="utf-8"))["suites"]:
        for a in annotations(s):
            if a["type"] == "e2e-rows":
                return json.loads(a["description"])
    raise SystemExit(f"no e2e-rows annotation in {report}: run GPU_SCENE=e2e first")


def ssh(*args):
    return ["ssh", "-p", os.environ.get("SSH_PORT", "22"), "-o", "BatchMode=yes", os.environ["SSH_TARGET"], *args]


def main(argv):
    rows = rows_of(argv[0])
    assert len(rows) == 10, f"{len(rows)} rows, C1 needs 10"
    if "--local" in argv:
        text = Path(argv[argv.index("--local") + 1]).read_text(encoding="utf-8", errors="replace").splitlines()
        counts = [sum(line.startswith(r["request_id"] + "|") for line in text) for r in rows]
    else:
        cmd = "; ".join(f"grep -c '^{r['request_id']}|' {LOG} || true" for r in rows)
        out = subprocess.run(ssh(cmd), capture_output=True, text=True, check=True).stdout.split()
        counts = [int(x) for x in out if x.isdigit()]
        if len(counts) != 10:  # grep printed nothing: log missing or ssh output mangled
            raise SystemExit(f"read {len(counts)} counts from {LOG}, expected 10: is the phase `serve` and the log there?")
    group = [GROUP.get(r["upstream"].split(",")[-1].strip().rsplit(":", 1)[-1], "?") for r in rows]  # last address answered
    groups = set(group)
    found = sum(c >= 1 for c in counts)
    md = ["# E2E · C1 (serve) · ReceiptRush", "",
          "10 รายการแรกของ `ORDER` ส่งผ่านเว็บบนเครื่องเรา (โหมด GPU) → NGINX บนเครื่องเช่า (ข้อมูลจากฉาก `gpu-e2e`)", "",
          "| # | รายการ | สถานะ | request_id | x_upstream | กลุ่ม GPU | พบใน nginx_access.log |", "|---|---|---|---|---|---|---|"]
    for n, (r, c, g) in enumerate(zip(rows, counts, group), 1):
        md.append(f"| {n} | `{r['item']}` | {r['status']} | `{r['request_id']}` | `{r['upstream']}` | {g} | {c} บรรทัด |")
    md += ["", f"- พบ request_id ครบ {found}/10 ใน `nginx_access.log` · กลุ่ม GPU ที่ตอบ: {', '.join(sorted(groups))}", ""]
    text_md = "\n".join(md)
    print(text_md)
    ok = found == 10 and {"GPU 0", "GPU 1"} <= groups
    if "--local" in argv:
        out_path = Path(tempfile.gettempdir()) / "E2E.md"
        out_path.write_text(text_md, encoding="utf-8", newline="\n")
        print(f"local only -> {out_path}")
    else:
        tmp = Path(tempfile.mkdtemp()) / "E2E.md"
        tmp.write_text(text_md, encoding="utf-8", newline="\n")
        subprocess.run(ssh("mkdir -p ~/hw/results/deploy"), check=True)
        subprocess.run(["scp", "-q", "-P", os.environ.get("SSH_PORT", "22"), "-o", "BatchMode=yes", tmp,
                        f"{os.environ['SSH_TARGET']}:~/hw/results/deploy/E2E.md"], check=True)
        print("uploaded -> ~/hw/results/deploy/E2E.md")
    if not ok:
        print("C1a NOT MET: a request_id is missing from the log or only one GPU group answered", file=sys.stderr)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
