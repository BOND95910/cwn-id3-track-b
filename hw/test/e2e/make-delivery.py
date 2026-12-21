"""Generate hw/DELIVERY.md (README phase E3 · E3a/E3b) from files already in the repository (numbers are never typed).

    python -X utf8 test/e2e/make-delivery.py        (cwd = hw)

Inputs: test/TEST-PLAN.md (TC levels · 5.3 US -> TC) · docs/USER-STORIES.md · docs/REQUIREMENTS.md 4 (US -> FR · BR · NFR) ·
test/e2e results*.json (D4 · postfix · g5slow · m) · classify.json · results/serving/summary.json ·
results/train/COMPARE.md (validation table · M4b table) · results/quality/*predictions.jsonl
"""
import json
import re
from pathlib import Path

HW = Path(__file__).resolve().parents[2]
E2E = HW / "test" / "e2e"
TC = re.compile(r"(TC-[A-Z]+\d*)-(\d+)(?:–(\d+))?")


def expand(cell):
    """'TC-G1-1–6 · TC-Q-1' -> [TC-G1-1 … TC-G1-6, TC-Q-1] (same rule as make-report.mjs ids())"""
    out = []
    for p, a, b in TC.findall(cell):
        out += [f"{p}-{i}" for i in range(int(a), int(b or a) + 1)]
    return out


def rows(path, start, first_cell):
    out, on = [], False
    for line in (HW / path).read_text(encoding="utf8").splitlines():
        if line.startswith("#"):
            on = line.startswith(start)
        elif on and re.match(first_cell, line):
            out.append([c.strip() for c in line.strip().strip("|").split("|")])
    return out


def statuses(*files):
    res = {}

    def walk(s):
        for sp in s.get("specs", []):
            for t in sp["tests"]:
                res[sp["title"].split(" ")[0]] = t["results"][-1]["status"] if t["results"] else "missing"
        for c in s.get("suites", []):
            walk(c)

    for f in files:
        for s in json.loads((E2E / f).read_text(encoding="utf8"))["suites"]:
            walk(s)
    return res


def ok(res, ts):
    return sum(res[t] == "passed" for t in ts)


def preds(name):
    return {r["id"]: (r["answer"] or {}).get("total") for r in map(json.loads, (HW / "results/quality" / name).open(encoding="utf8"))}


def main():
    level = {r[0]: r[3] for r in rows("test/TEST-PLAN.md", "### 4.", r"\| TC-")}
    plan = (HW / "test/TEST-PLAN.md").read_text(encoding="utf8")
    us_tcs = {r[0]: expand(r[1]) for r in rows("test/TEST-PLAN.md", "### 5.3", r"\| US-")}
    us_tcs |= {u: expand(tcs) for u, tcs in re.findall(r"(US-\d+) → ((?:TC-[A-Z]+\d*-\d+(?: · )?)+)", plan.split("### 5.3")[1].split("\n## ")[0])}
    names = {r[0]: f"{r[0]} {r[2]}" for r in rows("docs/USER-STORIES.md", "#", r"\| US-\d+ \|")}
    req = {re.search(r"US-\d+", r[0]).group(0): (r[1], " · ".join(x for x in r[2:5] if x != "—"))
           for r in rows("docs/REQUIREMENTS.md", "## 4", r"\| \*\*US-")}
    d4 = statuses("results.json", "results-g5slow.json", "results-m.json")
    post = statuses("results-postfix.json", "results-g5slow.json", "results-m.json")
    late = set(statuses("results-m.json"))
    classes = json.loads((E2E / "classify.json").read_text(encoding="utf8"))
    fixed = [t for t in classes if d4.get(t) == "failed" and post.get(t) == "passed"]
    open_defects = [t for t, c in classes.items() if c["class"] == "เว็บผิด" and post.get(t) != "passed"]

    missing = [t for tcs in us_tcs.values() for t in tcs if t not in level]
    assert not missing, f"Test Case in 5.3 but not in section 4: {missing}"
    assert set(level) == set(d4) == set(post), "plan and results disagree on the TC list"
    must = [u for u, (lv, _) in req.items() if lv == "Must"]
    assert must and all(u in us_tcs for u in must), "a Must story has no row in TEST-PLAN 5.3"

    tc_must = [t for t, lv in level.items() if lv == "Must"]
    tc_should = [t for t, lv in level.items() if lv == "Should"]
    must_ok, should_ok, d4_must_ok = ok(post, tc_must), ok(post, tc_should), ok(d4, tc_must)
    exit_ok = must_ok == len(tc_must) and should_ok >= 0.9 * len(tc_should) and not open_defects

    s = json.loads((HW / "results/serving/summary.json").read_text(encoding="utf8"))
    slo, fo = s["slo"], s["failover"]
    cap = {c: next(lv for lv in s[c]["levels"] if lv["n"] == s[c]["capacity"]) for c in ("c1", "c2", "c3")}
    fo_err = sum(fo[f"errors_{w}"] for w in ("0_30", "30_40", "40_90"))
    fo_req = sum(fo[f"requests_{w}"] for w in ("0_30", "30_40", "40_90"))
    serving_ok = fo["pass"] and all(lv["ttft_p95_ms"] <= slo["ttft_p95_ms"] and lv["speed_p5_tps"] >= slo["speed_p5_tps"]
                                    and lv["error_rate_pct"] < slo["error_rate_pct_lt"] for lv in cap.values())

    compare = (HW / "results/train/COMPARE.md").read_text(encoding="utf8")
    v = re.search(r"\*\*total_exact_pct\*\* \(หลัก\) \| ([\d.]+) \(\d+/\d+\) \| ([\d.]+) \(\d+/\d+\) \| ([+-][\d.]+)", compare)
    base_v, trained_v, gain_v = float(v.group(1)), float(v.group(2)), float(v.group(3))
    val_ok = trained_v >= 85.0 and gain_v >= 5.0
    # M4b rows: | # | `id` | true total (read from the image) | trained | baseline | cause | note |
    m4b = {m[0]: m[1:] for m in re.findall(r"^\| \d+ \| `([0-9a-f]{8})` \| (\d+) \| (\w+) \| (\w+) \|", compare, re.M)}
    t, b = preds("predictions.jsonl"), preds("baseline_predictions.jsonl")
    differ = [i for i in t if t[i] != b[i]]
    t_wrong = [i for i in differ if i in m4b]
    b_right = [i for i in t_wrong if m4b[i][2] == m4b[i][0]]
    gain_cap = len(differ) - len(t_wrong) - len(b_right)  # trained wins <= differ - t_wrong, baseline wins >= b_right
    hidden_ok = gain_cap >= 5
    ship = exit_ok and serving_ok and val_ok and hidden_ok

    L = []
    w = L.append
    w("# DELIVERY · ReceiptRush (ข้อ 8 · แทร็ก B · `hw-3b-x8wala`)")
    w("")
    w("สร้างจากไฟล์ใน repository ด้วย `hw/test/e2e/make-delivery.py` (ไม่ได้พิมพ์ตัวเลขเอง) · ที่มา: `test/TEST-PLAN.md` หัวข้อ 4 และ 5.3 · "
      "`docs/USER-STORIES.md` · `docs/REQUIREMENTS.md` หัวข้อ 4 · ผลรัน `test/e2e/results*.json` (สรุปใน `test/TEST-REPORT.md`) · "
      "`results/serving/summary.json` · `results/train/COMPARE.md` · `results/quality/*predictions.jsonl`")
    w("")
    w("## 1. สรุปผู้บริหาร")
    w("")
    w(f"**ข้อสรุป: {'ส่งมอบได้ (ship)' if ship else 'ยังส่งมอบไม่ได้ (no ship)'}** · เหตุผลอยู่ในหัวข้อ 5")
    w("")
    w(f"- **ทดสอบเว็บ (หลังแก้):** Must {must_ok} จาก {len(tc_must)} · Should {should_ok} จาก {len(tc_should)} · ข้อบกพร่องของเว็บที่ยังเปิด {len(open_defects)} ข้อ · "
      f"รอบ D4 ผ่าน Must {d4_must_ok} จาก {len(tc_must)} (ไม่ผ่าน {', '.join(fixed)} ซึ่งแก้แล้วและรันซ้ำผ่าน)")
    w(f"- **Serving บน 2 GPU:** ความจุ c1 {s['c1']['capacity']} · c2 {s['c2']['capacity']} · c3 {s['c3']['capacity']} ผู้ใช้พร้อมกัน "
      f"(TTFT p95 ≤ {slo['ttft_p95_ms']} ms · ความเร็ว p5 ≥ {slo['speed_p5_tps']} token/s · error < {slo['error_rate_pct_lt']}%) · "
      f"Failover {fo['n_users']} ผู้ใช้ error ช่วง 0–30 / 30–40 / 40–90 วินาที = {fo['errors_0_30']} / {fo['errors_30_40']} / {fo['errors_40_90']} จาก {fo_req} คำขอ ({'ผ่าน' if fo['pass'] else 'ไม่ผ่าน'})")
    w(f"- **โมเดล:** `total_exact_pct` บน Validation {trained_v} เทียบ Baseline {base_v} ({gain_v:+.1f} จุด) · "
      f"บนชุดวัดผลลับ 2 โมเดลตอบ `total` ต่างกันเพียง {len(differ)} จาก {len(t)} ใบ และดูด้วยตาแล้วโมเดลที่เทรนตอบผิด {len(t_wrong)} ใบในนั้น "
      f"(Baseline ตอบถูก {len(b_right)} ใบ) → โมเดลที่เทรนดีกว่า Baseline ได้ไม่เกิน {gain_cap:+.1f} จุด ต่ำกว่าเกณฑ์ NFR-05 (+5.0)")
    w("")
    w("## 2. User Story → Requirement → Test Case → ผล")
    w("")
    w(f"Must ครบ {len(must)} เรื่อง · ผล = จำนวน Test Case ที่ผ่าน · \"หลังแก้\" คือรอบ `test/e2e/results-postfix.json` + `results-g5slow.json` "
      f"(ไม่ได้รันซ้ำ เพราะการแก้แตะเฉพาะ route ภาพ) + {' · '.join(sorted(late))} รอบแยกหลังจบระยะ M (`results-m.json`)")
    w("")
    w("| User Story | ระดับ | Requirement (FR · BR · NFR) | Test Case | ผลรอบ D4 | ผลหลังแก้ | หมายเหตุ |")
    w("|---|---|---|---|---|---|---|")
    for u, (lv, r) in req.items():
        tcs = us_tcs.get(u, [])
        note = [f"{x} ไม่ผ่านในรอบ D4 · {classes[x]['class']} · แก้แล้วรันซ้ำผ่าน" for x in tcs if x in fixed]
        note += [f"{x} ไม่ผ่าน · {classes[x]['class']} (ไม่ใช่ข้อบกพร่องของเว็บ · TEST-REPORT)" for x in tcs if post[x] == "failed" and x in classes and x not in open_defects]
        if late & set(tcs):
            note.append(f"{' · '.join(sorted(late & set(tcs)))} รันหลังระยะ M (`results-m.json`)")
        if u == "US-19":
            note.append(f"Failover บน GPU: error {fo_err} จาก {fo_req} คำขอ ทั้งหมดอยู่ในช่วง 30–40 วินาทีหลังหยุด GPU 1" if fo_err == fo["errors_30_40"] else f"Failover บน GPU: error {fo_err} จาก {fo_req} คำขอ")
        if u == "US-21":
            note.append("วัดบน GPU ในระยะ C: " + " · ".join(f"{c} TTFT p95 {lv_['ttft_p95_ms']} ms · p5 {lv_['speed_p5_tps']:.1f} token/s" for c, lv_ in cap.items()))
        if u == "US-22":
            note.append(f"NFR-05 บน Validation {trained_v} ({gain_v:+.1f}) · บนชุดลับไม่เกิน {gain_cap:+.1f} (หัวข้อ 4)")
        if tcs:
            a, n, c_ = ok(d4, tcs), len(tcs), ok(post, tcs)
            r_d4, r_post = f"{a}/{n}", f"**{c_}/{n}**" if c_ == n else f"**{c_}/{n} ไม่ครบ**"
        else:
            r_d4 = r_post = "—"
        w(f"| {names.get(u, u)} | {lv} | {r} | {' · '.join(tcs) or '—'} | {r_d4} | {r_post} | {' · '.join(note)} |")
    w("")
    w("## 3. ผล Serving (`results/serving/summary.json` · รายละเอียด `results/serving/SERVING.md` · ขั้น C1 `results/deploy/E2E.md`)")
    w("")
    w(f"SLO: TTFT p95 ≤ {slo['ttft_p95_ms']} ms · ความเร็ว p5 ≥ {slo['speed_p5_tps']} token/s · error < {slo['error_rate_pct_lt']}% · "
      f"warm-up {slo['warmup_s']} วินาที + วัด {slo['measure_s']} วินาทีต่อขั้น · `max_tokens` {slo['max_tokens']}")
    w("")
    w("| ชุดตั้งค่า | ความจุ (ผู้ใช้พร้อมกัน) | TTFT p95 ที่ความจุ (ms) | ความเร็ว p5 ที่ความจุ (token/s) | error ที่ความจุ (%) | throughput ที่ความจุ (คำขอ/วินาที) |")
    w("|---|---:|---:|---:|---:|---:|")
    for c, lv in cap.items():
        w(f"| {c} | {s[c]['capacity']} | {lv['ttft_p95_ms']} | {lv['speed_p5_tps']:.2f} | {lv['error_rate_pct']} | {lv['throughput_rps']:.2f} |")
    w("")
    w(f"Failover (หยุดกลุ่ม GPU 1 ที่วินาทีที่ 30 · {fo['n_users']} ผู้ใช้): error ช่วง 0–30 วิ {fo['errors_0_30']}/{fo['requests_0_30']} · "
      f"30–40 วิ {fo['errors_30_40']}/{fo['requests_30_40']} · 40–90 วิ {fo['errors_40_90']}/{fo['requests_40_90']} · {'ผ่าน' if fo['pass'] else 'ไม่ผ่าน'}")
    w("")
    w("## 4. สิ่งที่ยังไม่ผ่านและข้อจำกัด")
    w("")
    w(f"- **NFR-05 บนชุดวัดผลลับ (ประมาณการ · คะแนนจริงคิดโดย `hw_checker` จากเฉลยลับ):** 2 โมเดลตอบ `total` ตรงกัน {len(t) - len(differ)} จาก {len(t)} ใบ "
      f"ใบที่ตรงกันได้คะแนนเท่ากันทั้ง 2 โมเดล · ใน {len(differ)} ใบที่ต่างกัน ดูด้วยตาแล้วโมเดลที่เทรนตอบผิด {len(t_wrong)} ใบ ({', '.join(f'`{i}`' for i in t_wrong)}) "
      f"และ Baseline ตอบถูก {len(b_right)} ใบในนั้น → ส่วนต่างสูงสุด {gain_cap:+.1f} จุด {'ถึง' if hidden_ok else 'ไม่ถึง'}เกณฑ์ +5.0 · "
      f"ข้อยกเว้น: ถ้าเฉลยลับของ {sum(m4b[i][1] == 'null' for i in t_wrong)} ใบที่โมเดลที่เทรนตอบ `null` ไม่มียอดรวม ส่วนต่างจะสูงขึ้น (`results/train/COMPARE.md` หัวข้อ 1–2)")
    w(f"- **บน Validation ผ่านพอดีเกณฑ์:** {trained_v} เทียบ {base_v} = {gain_v:+.1f} จุด · Baseline ห่อคำตอบด้วย code fence ทุกบรรทัด ตัวแปลงคำตอบตัด fence ออกก่อนแปลง JSON")
    w(f"- **ข้อบกพร่องของเว็บที่ยังเปิด:** {len(open_defects)} ข้อ" + (f" ({', '.join(open_defects)})" if open_defects else ""))
    for x in fixed:
        w(f"- **{x} (ปิดแล้ว):** ไม่ผ่านในรอบ D4 · {classes[x]['class']} ระดับ {classes[x].get('severity', '—')} · แก้แล้วและรันซ้ำผ่าน (`test/TEST-REPORT.md` ภาคผนวก)")
    for x, c in classes.items():
        if c["class"] != "เว็บผิด":
            w(f"- **{x} ({c['class']}):** {c['reason']}")
    w("- **สิ่งที่ควรทำต่อ:** ตาม `results/train/COMPARE.md` หัวข้อ 4 (หยุดเทรนที่ 2 epoch · เพิ่มตัวอย่างใบที่คำว่า Total กับจำนวนเงินอยู่คนละบรรทัด · รูปแบบเงิน `,00`)")
    w("")
    w("## 5. ข้อสรุปส่งมอบตาม Exit Criteria")
    w("")
    w("| เงื่อนไข | ผล | ที่มา |")
    w("|---|---|---|")
    w(f"| Exit Criteria X1–X7 ของรอบ D4 | ไม่ผ่าน X1 (Must {d4_must_ok}/{len(tc_must)}) | `test/TEST-REPORT.md` |")
    w(f"| Exit Criteria หลังแก้ | {'ผ่านครบ' if exit_ok else 'ยังไม่ผ่าน'} (Must {must_ok}/{len(tc_must)} · Should {should_ok}/{len(tc_should)} · ข้อบกพร่องเปิด {len(open_defects)}) | `test/TEST-REPORT.md` ภาคผนวก |")
    w(f"| NFR-01–NFR-04 Serving SLO ที่ความจุทั้ง 3 ชุด + Failover | {'ผ่าน' if serving_ok else 'ไม่ผ่าน'} | `results/serving/summary.json` |")
    w(f"| NFR-05 บน Validation (≥ 85.0 และ ≥ +5.0 จุด) | {'ผ่าน' if val_ok else 'ไม่ผ่าน'} ({trained_v} · {gain_v:+.1f}) | `results/train/COMPARE.md` |")
    w(f"| NFR-05 บนชุดวัดผลลับ (≥ +5.0 จุด · ประมาณการ) | {'ผ่าน' if hidden_ok else 'ไม่ผ่าน'} (ไม่เกิน {gain_cap:+.1f}) | หัวข้อ 4 |")
    w("")
    failed = [x for x, bad in (("Exit Criteria หลังแก้", not exit_ok), ("Serving SLO หรือ Failover", not serving_ok),
                               ("NFR-05 บน Validation", not val_ok), (f"NFR-05 บนชุดวัดผลลับ (ส่วนต่างไม่เกิน {gain_cap:+.1f} จุด)", not hidden_ok)) if bad]
    w(f"**{'ส่งมอบได้ (ship)' if ship else 'ยังส่งมอบไม่ได้ (no ship)'}:** " + (
        "ทุกเงื่อนไขในตารางผ่าน" if ship else f"ไม่ผ่าน {' · '.join(failed)}"
        + (" · เว็บและระบบ Serving พร้อมส่งมอบ แต่โมเดลที่เทรนยังไม่ควรใช้แทน Baseline จนกว่าเทรนรอบใหม่ผ่าน NFR-05" if exit_ok and serving_ok else "")))
    w("")
    w("## 6. commit ที่ส่ง (`hw_final_commit`)")
    w("")
    w("commit ใส่ hash ของตัวเองไม่ได้ จึงใช้วิธีนี้: commit สุดท้ายที่มีเนื้อหางาน = **X** · commit ถัดไปแก้เฉพาะ `submission.json` ให้ `hw_final_commit` = X "
      "และเป็น commit ที่ติด tag `hw-final` · ระหว่าง X กับ commit ที่ติด tag ต่างกันแค่ `submission.json`")
    (HW / "DELIVERY.md").write_text("\n".join(L) + "\n", encoding="utf8", newline="\n")
    print(f"DELIVERY.md: {'ship' if ship else 'no ship'} · Must stories {len(must)} · Must TC {must_ok}/{len(tc_must)} · "
          f"Should {should_ok}/{len(tc_should)} · serving {serving_ok} · val {trained_v} ({gain_v:+.1f}) · hidden gain <= {gain_cap:+d}")


if __name__ == "__main__":
    assert expand("TC-G1-1–3 · TC-Q-1 · TC-G12-5") == ["TC-G1-1", "TC-G1-2", "TC-G1-3", "TC-Q-1", "TC-G12-5"]
    main()
