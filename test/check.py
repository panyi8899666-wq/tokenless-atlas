# Local gate self-check against the published token-radar-01 constraints.
import json
import os
import re
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/atlas-out1"
fails = []

def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ") + name + (f" — {detail}" if detail else ""))
    if not ok:
        fails.append(name)

board = json.load(open(os.path.join(OUT, "board.json")))
rows = board["rows"]
check("board rows 100-4000", 100 <= len(rows) <= 4000, str(len(rows)))
check("ranks sequential", [r["rank"] for r in rows] == list(range(1, len(rows) + 1)))
vals = [r["implied_value_usd"] for r in rows]
check("implied distinct + non-increasing",
      all(vals[i] > vals[i + 1] for i in range(len(vals) - 1)))
check("watchlist covered", board["meta"]["watchlist_rows"] == board["meta"]["watchlist_in_snapshot"],
      f"{board['meta']['watchlist_rows']}/{board['meta']['watchlist_in_snapshot']}")
bad_steps = [r["slug"] for r in rows
             if not (3 <= len(r["farm_steps"]) <= 12)
             or any(not (20 <= len(s) <= 600) for s in r["farm_steps"])]
check("farm steps 3-12, each 20-600 chars", not bad_steps, ",".join(bad_steps[:5]))
all_steps = [s for r in rows for s in r["farm_steps"]]
check("farm steps mostly unique", len(set(all_steps)) / len(all_steps) > 0.9,
      f"{len(set(all_steps))}/{len(all_steps)} unique")

dash = os.path.join(OUT, "dashboard")
files = []
for base, _, names in os.walk(dash):
    for n in names:
        files.append(os.path.relpath(os.path.join(base, n), dash))
total = sum(os.path.getsize(os.path.join(dash, f)) for f in files)
check("dashboard has index.html + css + js",
      "index.html" in files and any(f.endswith(".css") for f in files)
      and any(f.endswith(".js") for f in files), ", ".join(sorted(files)))
check("dashboard <=400 files, <=4MiB", len(files) <= 400 and total <= 4 * 1024 * 1024,
      f"{len(files)} files, {total} bytes")
check("dashboard filenames clean",
      all(re.fullmatch(r"[A-Za-z0-9._/-]+", f) for f in files))
leaks = []
for f in files:
    if f.endswith((".html", ".css", ".js")):
        text = open(os.path.join(dash, f), encoding="utf8").read()
        if "http://" in text or "https://" in text:
            leaks.append(f)
check("dashboard has no http(s) URLs", not leaks, ",".join(leaks))

shots = sorted(os.listdir(os.path.join(OUT, "screenshots")))
check("screenshots 3-4", 3 <= len(shots) <= 4, ", ".join(shots))
shot_total = 0
for s in shots:
    path = os.path.join(OUT, "screenshots", s)
    size = os.path.getsize(path)
    shot_total += size
    w, h = Image.open(path).size
    check(f"screenshot {s}", size <= 2 * 1024 * 1024 and 320 <= w <= 2560 and 240 <= h <= 2560,
          f"{w}x{h}, {size} bytes")
check("screenshots total <=6MiB", shot_total <= 6 * 1024 * 1024, str(shot_total))

dossier_size = os.path.getsize(os.path.join(OUT, "dossier.json"))
check("dossier <=1.5MiB", dossier_size <= int(1.5 * 1024 * 1024), str(dossier_size))
for needed in ["main.ts", "LICENSE", "vendor/makefun-board.ts", "dashboard/index.html"]:
    check(f"repo has {needed}", os.path.exists(os.path.join(ROOT, needed)))

print("\n" + ("ALL GATES PASS" if not fails else f"{len(fails)} FAILURES: {fails}"))
sys.exit(1 if fails else 0)
