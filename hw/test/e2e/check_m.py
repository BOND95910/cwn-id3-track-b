"""TC-M-1 / TC-M-2: check the committed phase-M files (run with cwd = hw, after phase M)."""
import csv, io, json, re, subprocess, sys

def show(p):
    return subprocess.run(["git", "show", f"HEAD:./{p}"], capture_output=True, text=True, check=True).stdout

HEX64 = re.compile(r"^[0-9a-f]{64}$")
tc = sys.argv[1]
if tc == "TC-M-1":
    c = json.loads(show("results/train/train-config.json"))
    s = json.loads(show("results/train/split.json"))
    assert c["seed"] == 1507384246, c["seed"]
    assert c["tag"] == "hw-3b-x8wala", c["tag"]
    assert c["method"] in ("lora", "qlora"), c["method"]
    assert isinstance(c["image_size"], int), c["image_size"]
    assert c["selected_checkpoint"], "selected_checkpoint empty"
    assert len(s["train"]) == 800 and len(s["val"]) == 100, (len(s["train"]), len(s["val"]))
    ids = [x["id"] for x in s["train"] + s["val"]]
    assert len(ids) == len(set(ids)), "duplicate id"
    assert all(HEX64.match(x["sha256"]) for x in s["train"] + s["val"]), "bad sha256"
elif tc == "TC-M-2":
    m = json.loads(show("results/train/model-card.json"))
    assert m["tag"] == "hw-3b-x8wala", m["tag"]
    assert m["train_seconds"] <= 3600, m["train_seconds"]
    for f in m["files"]:
        assert f["name"] and HEX64.match(f["sha256"]) and f["bytes"] > 0, f
    rows = list(csv.DictReader(io.StringIO(show("results/train/train-log.csv"))))
    assert rows, "train-log.csv has no data rows"
    steps = [r.get("step") for r in rows]
    assert len(steps) == len(set(steps)), "one row per step expected"
else:
    sys.exit(f"unknown {tc}")
print(f"{tc} PASS")
