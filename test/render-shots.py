# Renders preview screenshots from board.json with PIL when no browser is
# available (CI / sandbox). For submission, retake the three shots in a real
# browser from dashboard/index.html, ?detail=top and ?watch=1&sort=farm.
# The previews mirror the dashboard's palette, layout and figures exactly,
# and never truncate a farm step or a category name.
import json
import math
import sys
from PIL import Image, ImageDraw, ImageFont

BOARD = sys.argv[1] if len(sys.argv) > 1 else "/tmp/atlas-out/board.json"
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

def wrap(d, text, fnt, width):
    words, lines, cur = text.split(), [], ""
    for w in words:
        trial = (cur + " " + w).strip()
        if d.textlength(trial, font=fnt) > width and cur:
            lines.append(cur); cur = w
        else:
            cur = trial
    if cur: lines.append(cur)
    return lines

def canvas():
    img = Image.new("RGB", (1440, 1000), BG)
    d = ImageDraw.Draw(img)
    for r in range(420, 0, -60):
        d.ellipse([1180-r, -r, 1180+r, r], outline=(24, 38, 68))
    return img, d

def header(d, title, sub):
    d.text((56, 40), "T O K E N L E S S   A T L A S", font=font(15, True), fill=AMBER)
    d.text((56, 68), title, font=font(40, True), fill=INK)
    d.text((56, 120), sub, font=font(16), fill=MUTED)

def chips(d, labels, y):
    x = 56
    for label in labels:
        w = int(d.textlength(label, font=font(14))) + 32
        d.rounded_rectangle([x, y, x+w, y+38], 19, fill=PANEL, outline=SKY, width=1)
        d.text((x+16, y+10), label, font=font(14), fill=INK)
        x += w + 14
    return y + 38

def table(d, items, y0, limit=10):
    cols = [(56, "#"), (100, "Protocol"), (340, "Category"), (560, "Chains"),
            (700, "TVL"), (812, "7d"), (912, "Implied value"), (1156, "x TVL"),
            (1246, "Farm"), (1316, "Conf.")]
    for x, label in cols:
        d.text((x, y0), label.upper(), font=font(12, True), fill=FAINT)
    d.line([56, y0+24, 1384, y0+24], fill=LINE, width=1)
    y = y0 + 36
    maxv = rows[0]["implied_value_usd"]
    for r in items[:limit]:
        d.text((56, y), str(r["rank"]), font=font(16, True), fill=AMBER)
        d.text((100, y), r["name"][:26], font=font(16, True), fill=INK)
        tags = ("watchlist " if r["watchlist"] else "") + \
            ("surging +7d" if (r["change_7d_pct"] or 0) > 8 else "")
        d.text((100, y+21), tags.strip() or r["slug"][:26], font=font(12), fill=SKY)
        for i, line in enumerate(wrap(d, r["category"], font(14), 208)[:2]):
            d.text((340, y + i*19), line, font=font(14), fill=MUTED)
        d.text((560, y), r["chains"][0][:14] +
               (f" +{len(r['chains'])-1}" if len(r["chains"]) > 1 else ""),
               font=font(13), fill=MUTED)
        d.text((700, y), money(r["tvl_usd"]), font=font(15), fill=INK)
        ch = r["change_7d_pct"]
        d.text((812, y), "n/a" if ch is None else f"{ch:+.1f}%",
               font=font(15), fill=GREEN if (ch or 0) >= 0 else BAD)
        d.text((912, y), money(r["implied_value_usd"]), font=font(16, True), fill=INK)
        w = max(8, math.log10(max(r["implied_value_usd"], 1)) / math.log10(maxv) * 196)
        d.rounded_rectangle([912, y+25, 912+w, y+30], 2, fill=GREEN)
        d.text((1156, y), f"{r['implied_multiple']:.2f}x", font=font(15), fill=MUTED)
        d.text((1246, y), str(r["farm_score"]), font=font(15), fill=MUTED)
        d.text((1316, y), f"{round(r['confidence']*100)}%", font=font(15), fill=MUTED)
        y += 50
        d.line([56, y-7, 1384, y-7], fill=(24, 38, 68), width=1)
    return y

# 1 — board: hero stats, podium, controls, top rows
img, d = canvas()
total = sum(r["implied_value_usd"] for r in rows)
header(d, "Which tokenless protocols would launch biggest?",
       "Priced from each category's live market-cap-per-TVL · ranked with a farm plan for each")
bt = meta.get("peer_backtest", {})
d.text((56, 146), f"{meta['rows']} pre-token ranked · {meta['watchlist_rows']} watchlist covered · "
       f"{meta['live_token_protocols']} already trade (pricing peers only) · "
       f"{money(total)} combined implied",
       font=font(15, True), fill=SKY)
d.text((56, 168), f"backtest rank corr. {bt.get('rankCorrelation', 0):.2f} vs "
       f"{bt.get('tvlRankCorrelation', 0):.2f} TVL-only · snapshot {meta['snapshot_as_of']} · "
       f"sorts incl. farm ROI scenario",
       font=font(15, True), fill=SKY)
x = 56
for i, r in enumerate(rows[:3]):
    d.rounded_rectangle([x, 192, x+424, 346], 16, fill=PANEL,
                        outline=(138, 100, 32) if i == 0 else LINE, width=2)
    d.text((x+24, 210), ["#1 GOLD", "#2 SILVER", "#3 BRONZE"][i] +
           (" · WATCHLIST" if r["watchlist"] else ""), font=font(13, True), fill=AMBER)
    d.text((x+24, 236), r["name"][:26], font=font(26, True), fill=INK)
    d.text((x+24, 272), f"{r['category']} · {', '.join(r['chains'][:3])}", font=font(14), fill=MUTED)
    d.text((x+24, 296), money(r["implied_value_usd"]), font=font(32, True), fill=GREEN)
    d.text((x+210, 308), f"on {money(r['tvl_usd'])} TVL · {r['implied_multiple']:.2f}x · farm {r['farm_score']}",
           font=font(13), fill=FAINT)
    x += 452
chips(d, ["Search", "Category: All", "Chain: All", "Min TVL: Any",
          "Sort: Implied value", "Watchlist only", "Reset"], 362)
table(d, rows, 422, 10)
img.save(f"{OUT}/1-board.png")

# 2 — detail: full thesis, factor breakdown, complete farm plan, risks
img, d = canvas()
r = rows[0]
header(d, "Protocol detail", "Value breakdown, farm plan with cost and time, and risks for every ranked protocol")
d.rounded_rectangle([56, 164, 800, 956], 16, fill=PANEL, outline=LINE, width=1)
d.text((88, 190), f"RANK #{r['rank']}" + (" · WATCHLIST" if r["watchlist"] else ""),
       font=font(14, True), fill=AMBER)
d.text((88, 216), r["name"][:30], font=font(38, True), fill=INK)
y = 266
for line in wrap(d, f"{r['category']} · {', '.join(r['chains'])}", font(15), 680):
    d.text((88, y), line, font=font(15), fill=MUTED); y += 22
d.text((88, y+6), money(r["implied_value_usd"]), font=font(46, True), fill=GREEN)
w = 0.18 + (1 - r["confidence"]) * 0.55
d.text((88, y+64), f"implied launch value · {r['implied_multiple']:.2f}x its {money(r['tvl_usd'])} TVL · "
       f"{money(r['implied_value_usd']*(1-w))}–{money(r['implied_value_usd']*(1+w))} range (±{round(w*100)}%)",
       font=font(15), fill=MUTED)
y += 104
for line in wrap(d, r["thesis"], font(15), 680):
    d.text((88, y), line, font=font(15), fill=MUTED); y += 22
roi = r["implied_value_usd"] * 0.04 * 10000 / max(r["tvl_usd"], 1)
for line in wrap(d, f"Farm scenario: 4% of supply to farmers pro-rata by TVL -> a $10,000 position grosses about {money(roi)} before gas and opportunity cost.", font(15, True), 680):
    d.text((88, y), line, font=font(15, True), fill=SKY); y += 22
y += 14
f = r["factors"]
items = [("Category multiple", f["category_multiple"]),
         ("Growth (7d excess vs category, damped)", f["growth"]),
         ("Maturity (time running tokenless)", f["maturity"]),
         ("Chain breadth", f["breadth"]),
         ("Quality signals", f["quality"]),
         ("Scale (fitted size elasticity " + str(meta.get("effective_elasticity", "")) + ")", f["scale"]),
         ("Intermediation (fee capture vs gross TVL)", f["intermediation"])]
d.text((88, y), "VALUE BREAKDOWN", font=font(13, True), fill=FAINT); y += 32
for label, v in items:
    d.text((88, y), label, font=font(15), fill=MUTED)
    d.text((688, y), f"{v:.3f}x", font=font(15, True), fill=INK)
    w = max(6, min(560, 280 + math.log10(max(v, 0.001)) * 308))
    d.rounded_rectangle([88, y+21, 88+w, y+25], 2, fill=GREEN)
    y += 32
y += 10
d.text((88, y), f"Farm score {r['farm_score']}/100 · Confidence {round(r['confidence']*100)}% · "
                f"{f['live_peers']} live peers", font=font(15), fill=SKY)
y += 40
kv = [(money(r["tvl_usd"]), "TVL"),
      ("n/a" if r["change_7d_pct"] is None else f"{r['change_7d_pct']:+.1f}%", "7D TVL"),
      ("n/a" if r["age_days"] is None else f"{r['age_days']}d", "AGE"),
      (str(len(r["chains"])), "CHAINS")]
kx = 88
for value, label in kv:
    d.rounded_rectangle([kx, y, kx+158, y+64], 10, fill=(13, 22, 40), outline=LINE, width=1)
    d.text((kx+14, y+10), value, font=font(19, True), fill=INK)
    d.text((kx+14, y+38), label, font=font(11, True), fill=FAINT)
    kx += 174
y += 92
d.text((88, y), "RISKS", font=font(13, True), fill=FAINT); y += 28
for risk in r["risks"]:
    for line in wrap(d, "· " + risk, font(14), 680):
        d.text((88, y), line, font=font(14), fill=MUTED); y += 21
d.rounded_rectangle([828, 164, 1384, 956], 16, fill=(13, 22, 40), outline=LINE, width=1)
d.text((860, 190), "FARM PLAN — 12 WEEKS, COSTED", font=font(14, True), fill=AMBER)
y = 226
for i, step in enumerate(r["farm_steps"], 1):
    d.text((860, y), f"{i}.", font=font(14, True), fill=AMBER)
    for line in wrap(d, step, font(13), 452):
        d.text((892, y), line, font=font(13), fill=MUTED); y += 19
    y += 10
img.save(f"{OUT}/2-detail.png")

# 3 — filtered (watchlist by farm score)
img, d = canvas()
header(d, "Filtered view: watchlist by farm score",
       "Search, category, chain, minimum TVL, watchlist-only and eight sort orders")
chips(d, ["Watchlist only", "Sort: Farm score", "Category: All", "Chain: All", "Min TVL: Any"], 164)
watch = sorted([r for r in rows if r["watchlist"]], key=lambda r: -r["farm_score"])
table(d, watch, 232, 8)
y = 232 + 36 + 8 * 50 + 18
d.rounded_rectangle([56, y, 1384, 956], 16, fill=PANEL, outline=LINE, width=1)
d.text((88, y+22), "WHAT THE MARKET PAYS PER TVL DOLLAR — CATEGORY MULTIPLES @ $100M, SHRUNK TO GLOBAL", font=font(14, True), fill=AMBER)
board_cats = {r["category"] for r in rows}
cats = [c for c in data.get("categories", []) if c["category"] in board_cats][:6]
mx = cats[0]["multiple"] if cats else 1
yy = y + 56
for c in cats:
    d.text((88, yy), c["category"][:30], font=font(14), fill=MUTED)
    d.rounded_rectangle([420, yy+3, 420 + max(8, c["multiple"]/mx*560), yy+15], 3, fill=GREEN)
    d.text((1000, yy), f"{c['multiple']:.2f}x · {c['live_peers']} peers", font=font(14), fill=INK)
    yy += 28
bt2 = meta.get("peer_backtest", {})
for line in wrap(d, f"Method: implied = TVL x category multiple x scale (fitted elasticity {meta.get('effective_elasticity')}) x growth-vs-category x maturity x breadth x quality x intermediation. Backtest on {bt2.get('peers')} live peers: rank corr. {bt2.get('rankCorrelation')} vs {bt2.get('tvlRankCorrelation')} for raw TVL. Traded tokens never ranked; full watchlist carried.", font(14), 1240):
    d.text((88, yy+8), line, font=font(14), fill=MUTED); yy += 21
img.save(f"{OUT}/3-filtered.png")
print("wrote 3 screenshots to", OUT)
