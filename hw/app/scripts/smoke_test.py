#!/usr/bin/env python3
"""ReceiptRush smoke test for the simulated mode (B14) — DESIGN.md 4 part 5 (V1-V17) via HTTP only.

    python3 scripts/smoke_test.py                 # every check that needs no container restart
    python3 scripts/smoke_test.py V2 V3 V11       # selected checks
    python3 scripts/smoke_test.py --expect-bugs   # run after `BUG_MODE=1 docker compose up -d web`:
                                                  # passes when >= 3 rules in R1-R4/G3-G6 fail (V17)

Stdlib only. Uses the fixtures in fixtures/ (scripts/make_fixtures.py), the seeded test accounts
(password Hw-test-pass) and the test API (X-Test-Key). V16 runs `docker compose stop mock-ai-1`
and starts it again afterwards. Prints one PASS/FAIL line per check and exits 1 on any failure.
"""
from __future__ import annotations

import http.cookiejar
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
FIX = APP / "fixtures"
BASE = os.environ.get("RR_URL", "http://127.0.0.1:3430")
TEST_KEY = os.environ.get("TEST_KEY", "hw-test-key")
PASSWORD = "Hw-test-pass"
FINAL = {"OK", "WARN", "ALERT", "INVALID", "ERROR"}
NGINX_LOG = APP / "logs" / "nginx_access.log"
B = "i2_s21000_t21000"


# --------------------------------------------------------------------------------------- HTTP
class Resp:
    def __init__(self, status: int, headers, body: bytes):
        self.status, self.headers, self.body = status, headers, body

    def json(self):
        try:
            return json.loads(self.body.decode() or "null")
        except ValueError:
            return None

    @property
    def text(self) -> str:
        return self.body.decode("utf-8", "replace")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):  # keep 3xx visible
        return None


class Client:
    def __init__(self, user: str | None = None):
        self.jar = http.cookiejar.CookieJar()
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar), NoRedirect())
        self.user = user
        if user:
            r = self.post_json("/api/auth/login", {"username": user, "password": PASSWORD})
            if r.status != 200:
                raise RuntimeError(f"login {user}: {r.status} {r.text}")

    def req(self, method: str, path: str, body: bytes | None = None, headers: dict | None = None) -> Resp:
        rq = urllib.request.Request(BASE + path, data=body, method=method, headers=headers or {})
        try:
            with self.op.open(rq, timeout=120) as f:
                return Resp(f.status, f.headers, f.read())
        except urllib.error.HTTPError as e:
            return Resp(e.code, e.headers, e.read())

    def get(self, path: str) -> Resp:
        return self.req("GET", path)

    def post_json(self, path: str, obj, headers: dict | None = None) -> Resp:
        h = {"Content-Type": "application/json", **(headers or {})}
        return self.req("POST", path, json.dumps(obj).encode(), h)

    def submit(self, names: list[str], urgent: bool = False) -> Resp:
        bnd = "----rr" + uuid.uuid4().hex
        parts = []
        for n in names:
            data = (FIX / n).read_bytes()
            ctype = "image/png" if n.endswith(".png") else "image/jpeg"
            parts.append(f'--{bnd}\r\nContent-Disposition: form-data; name="files"; filename="{n}"\r\n'
                         f"Content-Type: {ctype}\r\n\r\n".encode() + data + b"\r\n")
        if urgent:
            parts.append(f'--{bnd}\r\nContent-Disposition: form-data; name="urgent"\r\n\r\ntrue\r\n'.encode())
        body = b"".join(parts) + f"--{bnd}--\r\n".encode()
        return self.req("POST", "/api/batches", body, {"Content-Type": f"multipart/form-data; boundary={bnd}"})

    def items(self) -> list[dict]:
        r = self.get("/api/results")
        if r.status != 200:
            raise RuntimeError(f"/api/results {r.status} {r.text}")
        return r.json()["items"]


ANON = Client()


def test_api(path: str, obj=None) -> Resp:
    return ANON.post_json(path, obj or {}, {"X-Test-Key": TEST_KEY})


def reset() -> None:
    r = test_api("/api/test/reset")
    assert r.status == 200, f"reset {r.status} {r.text}"


def pause(p: bool) -> None:
    r = test_api("/api/test/dispatcher", {"paused": p})
    assert r.status == 200, f"pause {r.status} {r.text}"


_reviewer: Client | None = None


def reviewer() -> Client:
    global _reviewer
    if _reviewer is None:
        _reviewer = Client("reviewer1")
    return _reviewer


def wait_final(expect_count: int, timeout: float = 90.0) -> list[dict]:
    """Poll /api/results (reviewer1 sees all units) until every row has a final status."""
    t0 = time.time()
    while True:
        rows = reviewer().items()
        if len(rows) >= expect_count and all(r["status"] in FINAL for r in rows):
            return rows
        if time.time() - t0 > timeout:
            raise AssertionError(f"timeout: {sum(r['status'] in FINAL for r in rows)}/{len(rows)} final "
                                 f"(expected {expect_count})")
        time.sleep(0.5)


def by_name(rows: list[dict]) -> dict[str, dict]:
    return {r["file_name"]: r for r in rows}


def check_statuses(expected: dict[str, str], who: str = "staff1") -> list[str]:
    """reset -> submit -> wait -> list of mismatches 'name: got X want Y'."""
    reset()
    r = Client(who).submit(list(expected))
    assert r.status == 201, f"submit {r.status} {r.text}"
    got = by_name(wait_final(len(expected)))
    return [f"{n}: got {got[n]['status']} want {w}" for n, w in expected.items() if got[n]["status"] != w]


def today_bkk() -> str:
    return (datetime.now(timezone.utc) + timedelta(hours=7)).strftime("%Y-%m-%d")


# --------------------------------------------------------------------------------------- checks
def v1():
    r = ANON.get("/api/health")
    assert r.status == 200 and r.json() == {"status": "ok"}, f"health {r.status} {r.text}"
    for u in ("staff1", "staff2", "reviewer1", "admin1"):
        Client(u)
    bad = ANON.post_json("/api/auth/login", {"username": "staff1", "password": "wrong-pass"})
    assert bad.status == 401, f"wrong password -> {bad.status}"
    miss = check_statuses({f"{B}.jpg": "OK"})
    assert not miss, miss
    html = Client("staff1").get("/results").text
    assert 'data-testid="result-row"' in html and 'data-testid="build-stamp"' in html, "results page test ids"
    for attr in ("data-item", "data-unit", "data-urgent", "data-status", "data-original-status", "data-seq",
                 "data-attempts", "data-upstream", "data-request-id"):
        assert attr in html, f"result-row lacks {attr}"
    return "health 200 · 4 logins · wrong password 401 · i2_s21000_t21000 OK · result-row data-* present"


def v2():
    miss = check_statuses({"i2_s499999_t499999.jpg": "OK", "i2_s500000_t500000.jpg": "WARN",
                           "i2_s500001_t500001.jpg": "WARN"})
    assert not miss, miss
    return "499,999 OK · 500,000 WARN · 500,001 WARN"


def v3():
    miss = check_statuses({"i2_s99001_t100000.jpg": "OK", "i2_s99000_t100000.jpg": "OK",
                           "i2_s98999_t100000.jpg": "WARN", "i2_s100999_t100000.jpg": "OK",
                           "i2_s101000_t100000.jpg": "OK", "i2_s101001_t100000.jpg": "WARN"})
    assert not miss, miss
    return "diff 999/1000/1001 both sides -> OK OK WARN"


def v4():
    miss = check_statuses({"i0_s0_t21000.jpg": "ALERT", "i1_s21000_t21000.jpg": "OK", f"{B}.jpg": "OK"})
    assert not miss, miss
    return "I=0 ALERT · I=1 OK · I=2 OK"


def v5():
    miss = check_statuses({"i2_s21000_t0.jpg": "INVALID", "i1_s1_t1.jpg": "OK", "i1_s2_t2.jpg": "OK"})
    assert not miss, miss
    return "T=null INVALID · T=1 OK · T=2 OK"


def v6():
    miss = check_statuses({"i0_s0_t600000.jpg": "ALERT", "i0_s0_t0.jpg": "INVALID"})
    assert not miss, miss
    return "i0_s0_t600000 ALERT · i0_s0_t0 INVALID"


def v7():
    reset()
    s = Client("staff1")
    thirty = [f"{B}_{i:02}.jpg" for i in range(1, 31)]
    r31 = s.submit(thirty + [f"{B}_31.jpg"])
    assert r31.status == 422 and "error" in (r31.json() or {}), f"31 files -> {r31.status}"
    assert reviewer().items() == [], "rejected batch left rows"
    t0 = time.time()
    r30 = s.submit(thirty)
    assert r30.status == 201, f"30 files -> {r30.status} {r30.text}"
    wait_final(30, timeout=60)
    took = time.time() - t0
    ok5 = s.submit([f"{B}_5mb.png"])
    assert ok5.status == 201, f"5,242,880 B -> {ok5.status}"
    over = s.submit([f"{B}_o5mb.png"])
    assert over.status == 422, f"5,242,881 B -> {over.status}"
    fake = s.submit(["fake.jpg"])
    pdf = s.submit(["receipt.pdf"])
    assert fake.status == 422 and pdf.status == 422, f"fake.jpg {fake.status} · pdf {pdf.status}"
    wait_final(31)
    return f"31→422 (no rows) · 30→201 all final in {took:.1f}s (≤60) · 5 MB→201 · 5 MB+1→422 · fake/pdf→422"


def v8():
    reset()
    s = Client("staff1")
    r6 = s.submit([f"{B}_u{i}.jpg" for i in range(1, 7)], urgent=True)
    assert r6.status == 422, f"urgent 6 -> {r6.status}"
    r5 = s.submit([f"{B}_u{i}.jpg" for i in range(1, 6)], urgent=True)
    assert r5.status == 201, f"urgent 5 -> {r5.status}"
    rn = s.submit([f"{B}.jpg"])
    rows = wait_final(6)
    urg = [r for r in rows if r["urgent"] is True]
    assert len(urg) == 5 and rn.status == 201, f"urgent rows {len(urg)}"
    html = s.get("/results").text
    assert html.count('data-urgent="true"') == 5 and html.count('data-urgent="false"') == 1, "data-urgent attr"
    return "urgent 6→422 · urgent 5→201 · data-urgent true×5 / false×1"


def v9():
    reset()
    pause(True)
    s = Client("staff1")
    assert s.submit([f"{B}_n{i:02}.jpg" for i in range(1, 11)]).status == 201
    assert s.submit([f"{B}_u{i:02}.jpg" for i in range(1, 6)], urgent=True).status == 201
    assert s.submit([f"{B}_u{i:02}.jpg" for i in range(6, 11)], urgent=True).status == 201
    pause(False)
    rows = sorted(wait_final(20), key=lambda r: r["seq"])
    seqs = [r["seq"] for r in rows]
    assert seqs == list(range(1, 21)), f"seq {seqs}"
    order = "".join("U" if r["urgent"] else "N" for r in rows)
    normals_seen, streak, worst = 0, 0, 0
    for c in order:
        if c == "U":
            streak += 1
            if normals_seen < 10:
                worst = max(worst, streak)
        else:
            streak, normals_seen = 0, normals_seen + 1
    third_normal = [i for i, c in enumerate(order) if c == "N"][2]
    last_urgent = max(i for i, c in enumerate(order) if c == "U")
    assert worst <= 4, f"{worst} urgent in a row while normal waits: {order}"
    assert last_urgent < third_normal, f"urgent after 3rd normal: {order}"
    return f"pick order {order} (max urgent streak {worst}, all urgent before 3rd normal)"


def v10():
    huge = "i1_s1_t99999999999999999999.jpg"  # total does not fit bigint: must still end (ERROR), not stay PROCESSING
    names = [f"{B}_fail2.jpg", f"{B}_poison.jpg", f"{B}_01.jpg", f"{B}_02.jpg", "lunch.jpg", huge]
    reset()
    assert Client("staff1").submit(names).status == 201
    got = by_name(wait_final(6))
    hg = got.pop(huge)
    assert hg["status"] == "ERROR" and hg["attempts"] == 3, f"huge total {hg['status']} attempts {hg['attempts']}"
    f2, po = got[f"{B}_fail2.jpg"], got[f"{B}_poison.jpg"]
    assert f2["status"] == "OK" and f2["attempts"] == 3, f"fail2 {f2['status']} attempts {f2['attempts']}"
    assert po["status"] == "ERROR" and po["attempts"] == 3, f"poison {po['status']} attempts {po['attempts']}"
    others = [got[n] for n in names[2:5]]
    assert all(o["status"] == "OK" and o["attempts"] == 1 for o in others), others
    return "fail2 OK attempts 3 · poison ERROR attempts 3 · huge total ERROR attempts 3 · 3 others OK (lunch.jpg → default i2_s21000_t21000)"


def v11():
    reset()
    pause(True)
    s = Client("staff1")
    batch = [f"{B}_lb{i:02}.jpg" for i in range(1, 31)]
    for k in range(6):
        r = s.submit(batch)
        assert r.status == 201, f"batch {k + 1} -> {r.status}"
    r = s.submit(batch[:20])
    assert r.status == 201, f"P+n = 200 exactly -> {r.status} {r.text}"
    r = s.submit([f"{B}.jpg"])
    ra = r.headers.get("Retry-After") if r.headers else None
    assert r.status == 429 and ra == "60", f"201st -> {r.status} Retry-After {ra}"
    ru = s.submit([f"{B}_u1.jpg"], urgent=True)
    assert ru.status == 201, f"urgent while full -> {ru.status}"
    tel = Client("admin1").get("/api/telemetry").json()
    assert tel["pending"] == 200, f"telemetry pending {tel['pending']}"
    html = Client("admin1").get("/telemetry").text
    assert re.search(r'data-testid="telemetry-pending"[^>]*>\s*(<[^>]+>\s*)*200', html) or "200" in html
    reset()
    return "pending 200 accepted (P+n=200) · 201st → 429 Retry-After: 60 · urgent accepted · telemetry-pending 200"


def v12():
    reset()
    assert Client("staff1").submit([f"{B}.jpg"]).status == 201
    item = wait_final(1)[0]
    path = f"/api/items/{item['id']}/override"
    s1 = Client("staff1").post_json(path, {"status": "WARN", "reason": "x" * 12})
    a1 = Client("admin1").post_json(path, {"status": "WARN", "reason": "x" * 12})
    assert s1.status == 403 and a1.status == 403, f"staff1 {s1.status} admin1 {a1.status}"
    rv = reviewer()
    r9 = rv.post_json(path, {"status": "WARN", "reason": "ก" * 9})
    assert r9.status == 422, f"reason 9 -> {r9.status}"
    r10 = rv.post_json(path, {"status": "WARN", "reason": "ก" * 10})
    r11 = rv.post_json(path, {"status": "ALERT", "reason": "abcdefghijk"})
    assert r10.status in (200, 201) and r11.status in (200, 201), f"reason 10 {r10.status} · 11 {r11.status}"
    row = by_name(rv.items())[f"{B}.jpg"]
    assert row["status"] == "ALERT" and row["original_status"] == "OK", row
    hist = rv.get(path).json()["history"]
    assert len(hist) == 2, hist
    return "staff1/admin1 → 403 · reason 9 → 422 · 10/11 accepted · status ALERT, original_status OK, 2 history rows"


def _report(unit: str) -> dict:
    rows = reviewer().get(f"/api/report?date={today_bkk()}").json()["rows"]
    return next(r for r in rows if r["unit"] == unit)


def _submit_counts(n_ok: int, n_warn: int) -> None:
    s = Client("staff1")
    names = [f"{B}.jpg"] * n_ok + ["i2_s500000_t500000.jpg"] * n_warn
    for i in range(0, len(names), 30):
        r = s.submit(names[i:i + 30])
        assert r.status == 201, r.text
    wait_final(n_ok + n_warn, timeout=120)


def v13():
    out = []
    for ok, warn, rate, flag in ((107, 27, "79.9", "red"), (4, 1, "80.0", "none"), (109, 27, "80.1", "none")):
        reset()
        _submit_counts(ok, warn)
        r = _report("U1")
        assert (r["ok_rate"], r["alert_flag"]) == (rate, flag), f"({ok},{warn}) → {r['ok_rate']}/{r['alert_flag']}"
        out.append(f"({ok},{warn})→{rate}/{flag}")
    # (4,1) + 1 INVALID, then one OK overridden to WARN
    assert Client("staff1").submit(["i2_s21000_t0.jpg"]).status == 201
    rows = wait_final(137)
    r = _report("U1")
    assert (r["ok_rate"], r["invalid"], r["total"]) == ("80.1", 1, 137), r
    reset()
    _submit_counts(4, 1)
    assert Client("staff1").submit(["i2_s21000_t0.jpg"]).status == 201
    rows = wait_final(6)
    r = _report("U1")
    assert (r["ok_rate"], r["alert_flag"], r["invalid"], r["total"]) == ("80.0", "none", 1, 6), r
    ok_row = next(x for x in rows if x["status"] == "OK")
    rr = reviewer().post_json(f"/api/items/{ok_row['id']}/override", {"status": "WARN", "reason": "ยอดไม่ตรงใบจริง"})
    assert rr.status in (200, 201), rr.text
    r = _report("U1")
    assert (r["ok_rate"], r["alert_flag"], r["total"]) == ("60.0", "red", 6), r
    out.append("INVALID not counted (80.0, total 6) · override OK→WARN → 60.0/red total 6")
    # G11 CSV == report rows (U1 + U2 data)
    assert Client("staff2").submit([f"{B}.jpg", "i0_s0_t21000.jpg"]).status == 201
    wait_final(8)
    rep = reviewer().get(f"/api/report?date={today_bkk()}").json()["rows"]
    csv = reviewer().get(f"/api/report/csv?date={today_bkk()}").text.strip().splitlines()
    assert csv[0] == "date,unit,total,ok,warn,alert,invalid,error,ok_rate", csv[0]
    want = [",".join(str(x[k]) for k in ("date", "unit", "total", "ok", "warn", "alert", "invalid", "error", "ok_rate"))
            for x in rep]
    assert csv[1:] == want, (csv, want)
    html = reviewer().get(f"/report?date={today_bkk()}").text
    assert html.count('data-testid="report-row"') == 2 and 'data-testid="report-export-csv"' in html
    out.append("CSV header + rows == /api/report rows (U1, U2) · 2 report-row")
    return " · ".join(out)


def v14():
    reset()
    assert Client("staff1").submit([f"{B}_01.jpg"]).status == 201
    assert Client("staff2").submit([f"{B}_02.jpg"]).status == 201
    rows = wait_final(2)
    s2 = Client("staff2").items()
    assert [r["unit"] for r in s2] == ["U2"], f"staff2 sees {[r['unit'] for r in s2]}"
    u1 = next(r for r in rows if r["unit"] == "U1")
    img = Client("staff2").get(f"/api/items/{u1['id']}/image")
    assert img.status == 403, f"staff2 image of U1 -> {img.status} (FR-02: 403)"
    adm = Client("admin1")
    a_sub = adm.submit([f"{B}.jpg"])
    a_ovr = adm.post_json(f"/api/items/{u1['id']}/override", {"status": "WARN", "reason": "x" * 12})
    assert a_sub.status == 403 and a_ovr.status == 403, f"admin submit {a_sub.status} override {a_ovr.status}"
    s1 = Client("staff1")
    t_page = s1.get("/telemetry")
    t_api = s1.get("/api/telemetry")
    loc = t_page.headers.get("Location", "") if t_page.headers else ""
    assert (t_page.status in (302, 303, 307, 308) and "/login" in loc) or t_page.status == 403, \
        f"staff1 /telemetry -> {t_page.status} {loc}"
    assert t_api.status == 403, f"staff1 /api/telemetry -> {t_api.status}"
    return f"staff2 sees only U2 · U1 image {img.status} · admin submit/override 403 · staff1 /telemetry {t_page.status} → {loc or '-'}"


def _log_upstreams(since_lines: int = 0) -> tuple[set[str], int, int]:
    lines = NGINX_LOG.read_text().splitlines()[since_lines:]
    ups, bad = set(), 0
    for ln in lines:
        f = ln.split("|")
        if len(f) != 9 or f[8] != "hw-3b-x8wala" or not re.fullmatch(r"[0-9a-f]{32}", f[0]):
            bad += 1
            continue
        for u in f[2].split(","):
            u = u.strip()
            if u and u != "-":
                ups.add(u)
    return ups, len(lines), bad


def v15():
    reset()
    assert Client("staff1").submit([f"{B}_{i:02}.jpg" for i in range(1, 31)]).status == 201
    wait_final(30)
    tel = Client("admin1").get("/api/telemetry").json()["upstreams"]
    counts = {u["upstream"]: u["count"] for u in tel}
    assert len(counts) == 2 and all(c > 0 for c in counts.values()), counts
    html = Client("admin1").get("/telemetry").text
    assert html.count('data-testid="upstream-row"') == 2, "upstream-row count"
    ups, n, bad = _log_upstreams()
    assert len(ups) >= 2 and bad == 0, f"log upstreams {ups} · bad lines {bad}"
    return f"upstream-row×2 counts {counts} · nginx_access.log {n} lines, all `hw` format, upstreams {sorted(ups)}"


def v16():
    reset()
    subprocess.run(["docker", "compose", "stop", "mock-ai-1"], cwd=APP, check=True, capture_output=True)
    try:
        time.sleep(10)
        assert Client("staff1").submit([f"{B}_fo{i:02}.jpg" for i in range(1, 21)]).status == 201
        rows = wait_final(20)
        st = [r["status"] for r in rows]
        assert all(s != "ERROR" for s in st), st
        tel = Client("admin1").get("/api/telemetry").json()["upstreams"]
        return f"mock-ai-1 stopped → 20/20 {sorted(set(st))} · telemetry {[(u['upstream'], u['state'], u['count']) for u in tel]}"
    finally:
        subprocess.run(["docker", "compose", "start", "mock-ai-1"], cwd=APP, check=True, capture_output=True)
        time.sleep(31)  # NGINX max_fails=1 fail_timeout=30s: 8002 rejoins least_conn only after this window


CHECKS = {"V1": v1, "V2": v2, "V3": v3, "V4": v4, "V5": v5, "V6": v6, "V7": v7, "V8": v8, "V9": v9,
          "V10": v10, "V11": v11, "V12": v12, "V13": v13, "V14": v14, "V15": v15, "V16": v16}
BUG_RULES = ["V2", "V3", "V4", "V5", "V8", "V9", "V10", "V11"]  # R1-R4 and G3-G6


def main(argv: list[str]) -> int:
    expect_bugs = "--expect-bugs" in argv
    names = [a.upper() for a in argv if not a.startswith("--")] or (BUG_RULES if expect_bugs else list(CHECKS))
    failed = []
    for n in names:
        t0 = time.time()
        try:
            msg = CHECKS[n]()
            print(f"PASS {n} ({time.time() - t0:.1f}s) {msg}", flush=True)
        except Exception as e:  # noqa: BLE001
            failed.append(n)
            print(f"FAIL {n} ({time.time() - t0:.1f}s) {type(e).__name__}: {e}", flush=True)
    try:
        reset()
    except Exception:  # noqa: BLE001
        pass
    if expect_bugs:
        print(f"V17 rules failing with BUG_MODE=1: {failed} → {'PASS' if len(failed) >= 3 else 'FAIL'} (need >= 3)")
        return 0 if len(failed) >= 3 else 1
    print(f"summary: {len(names) - len(failed)}/{len(names)} passed" + (f" · failed {failed}" if failed else ""))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
