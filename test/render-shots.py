# Renders preview screenshots from board.json with PIL when no browser is
# available (CI / sandbox). For submission, retake the three shots in a real
# browser from dashboard/index.html, ?detail=top and ?watch=1&sort=farm.
import json
import math
import sys
from PIL import Image, ImageDraw, ImageFont

BOARD = sys.argv[1] if len(sys.argv) > 1 else "/tmp/atlas-out1/board.json"
OUT = sys.argv[2] if len(sys.argv) > 2 else "screenshots"
data = json.load(open(BOARD))
rows, meta = data["rows"], data["meta"]

BG = (10, 15, 26); PANEL = (17, 27, 48); LINE = (34, 51, 84)
INK = (232, 238, 252); MUTED = (147, 164, 199); FAINT = (100, 118, 158)
AMBER = (255, 180, 84); GREEN = (74, 222, 128); SKY = (56, 189, 248); BAD = (251, 113, 133)

def font(size, bold=False):
    paths = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold
        else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf" if bold
        else "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
    ]
    for p in paths:
        try:
            return ImageFont.truetype(p, size)
        except OSError:
            continue
    return ImageFont.load_default()

def money(v):
    if abs(v) >= 1e9: return f"${v/1e9:.2f}B"
    if abs(v) >= 1e6: return f"${v/1e6:.1f}M"
    if abs(v) >= 1e3: return f"${v/1e3:.0f}K"
    return f"${v:.0f}"

def canvas():
    img = Image.new("RGB", (1440, 1000), BG)
    d = ImageDraw.Draw(img)
    for r in range(420, 0, -60):
        d.ellipse([1180-r, -r, 1180+r, r], outline=(24, 38, 68))
    return img, d

def header(d, title, sub):
    d.text((56, 44), "T O K E N L E S S   A T L A S", font=font(15, True), fill=AMBER)
    d.text((56, 74), title, font=font(42, True), fill=INK)
    d.text((56, 128), sub, font=font(17), fill=MUTED)

def table(d, items, y0, limit=11):
    cols = [(56, "#"), (110, "Protocol"), (430, "Category"), (640, "TVL"),
            (790, "7d"), (920, "Implied value"), (1150, "x TVL"), (1260, "Farm")]
    for x, label in cols:
        d.text((x, y0), label.upper(), font=font(12, True), fill=FAINT)
    d.line([56, y0+26, 1384, y0+26], fill=LINE, width=1)
    y = y0 + 40
    maxv = rows[0]["implied_value_usd"]
    for r in items[:limit]:
        d.text((56, y), str(r["rank"]), font=font(16, True), fill=AMBER)
        d.text((110, y), r["name"][:30], font=font(16, True), fill=INK)
        if r["watchlist"]:
            d.text((110, y+22), "watchlist", font=font(12), fill=SKY)
        d.text((430, y), r["category"][:24], font=font(15), fill=MUTED)
        d.text((640, y), money(r["tvl_usd"]), font=font(15), fill=INK)
        ch = r["change_7d_pct"]
        d.text((790, y), "n/a" if ch is None else f"{ch:+.1f}%",
               font=font(15), fill=GREEN if (ch or 0) >= 0 else BAD)
        d.text((920, y), money(r["implied_value_usd"]), font=font(16, True), fill=INK)
        w = max(8, math.log10(max(r["implied_value_usd"], 1)) / math.log10(maxv) * 190)
        d.rounded_rectangle([920, y+26, 920+w, y+31], 2, fill=GREEN)
        d.text((1150, y), f"{r['implied_multiple']:.2f}x", font=font(15), fill=MUTED)
        d.text((1260, y), str(r["farm_score"]), font=font(15), fill=MUTED)
        y += 52
        d.line([56, y-8, 1384, y-8], fill=(24, 38, 68), width=1)
    return y

# 1 — board
img, d = canvas()
header(d, "Which tokenless protocols launch biggest?",
       f"{meta['rows']} ranked · {meta['watchlist_rows']} watchlist covered · snapshot {meta['snapshot_as_of']}")
x = 56
for i, r in enumerate(rows[:3]):
    d.rounded_rectangle([x, 186, x+424, 356], 16, fill=PANEL,
                        outline=(138, 100, 32) if i == 0 else LINE, width=2)
    d.text((x+24, 206), ["#1 GOLD", "#2 SILVER", "#3 BRONZE"][i], font=font(13, True), fill=AMBER)
    d.text((x+24, 234), r["name"][:24], font=font(27, True), fill=INK)
    d.text((x+24, 272), f"{r['category']} · {', '.join(r['chains'][:3])}", font=font(14), fill=MUTED)
    d.text((x+24, 300), money(r["implied_value_usd"]), font=font(34, True), fill=GREEN)
    x += 452
table(d, rows, 396, 10)
img.save(f"{OUT}/1-board.png")

# 2 — detail
img, d = canvas()
r = rows[0]
header(d, "Protocol detail", "Value breakdown, farm plan and risks for every ranked protocol")
d.rounded_rectangle([56, 196, 820, 940], 16, fill=PANEL, outline=LINE, width=1)
d.text((92, 228), f"RANK #{r['rank']}" + (" · WATCHLIST" if r["watchlist"] else ""), font=font(14, True), fill=AMBER)
d.text((92, 258), r["name"][:30], font=font(40, True), fill=INK)
d.text((92, 312), f"{r['category']} · {', '.join(r['chains'])}", font=font(16), fill=MUTED)
d.text((92, 348), money(r["implied_value_usd"]), font=font(48, True), fill=GREEN)
d.text((92, 408), f"implied launch value · {r['implied_multiple']:.2f}x its {money(r['tvl_usd'])} TVL",
       font=font(16), fill=MUTED)
f = r["factors"]
items = [("Category multiple", f["category_multiple"]), ("Growth", f["growth"]),
         ("Maturity", f["maturity"]), ("Breadth", f["breadth"]),
         ("Quality", f["quality"]), ("Concentration", f["concentration"])]
y = 462
d.text((92, y), "VALUE BREAKDOWN", font=font(13, True), fill=FAINT); y += 34
for label, v in items:
    d.text((92, y), label, font=font(16), fill=MUTED)
    d.text((640, y), f"{v:.3f}x", font=font(16, True), fill=INK)
    y += 34
d.text((92, y+8), f"Farm score {r['farm_score']}/100 · Confidence {round(r['confidence']*100)}% · {f['live_peers']} live peers",
       font=font(15), fill=SKY)
d.rounded_rectangle([856, 196, 1384, 940], 16, fill=(13, 22, 40), outline=LINE, width=1)
d.text((892, 228), "FARM PLAN", font=font(14, True), fill=AMBER)
y = 266
for i, step in enumerate(r["farm_steps"][:5], 1):
    words, lines, cur = step.split(), [], ""
    for w in words:
        if len(cur) + len(w) > 52:
            lines.append(cur); cur = w
        else:
            cur = (cur + " " + w).strip()
    if cur: lines.append(cur)
    d.text((892, y), f"{i}.", font=font(15, True), fill=AMBER)
    for line in lines[:3]:
        d.text((926, y), line, font=font(14), fill=MUTED); y += 21
    y += 14
img.save(f"{OUT}/2-detail.png")

# 3 — filtered (watchlist by farm score)
img, d = canvas()
header(d, "Filtered view: watchlist by farm score",
       "Search, category, chain, minimum TVL, watchlist-only and six sort orders")
chips = ["Watchlist only", "Sort: farm score", "All categories", "All chains"]
x = 56
for chip in chips:
    w = 30 + len(chip) * 9
    d.rounded_rectangle([x, 182, x+w, 224], 21, fill=PANEL, outline=SKY, width=1)
    d.text((x+16, 193), chip, font=font(15), fill=INK)
    x += w + 16
watch = sorted([r for r in rows if r["watchlist"]], key=lambda r: -r["farm_score"])
table(d, watch, 268, 12)
img.save(f"{OUT}/3-filtered.png")
print("wrote 3 screenshots to", OUT)
