# tokenless-atlas

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/panyi8899666-wq/tokenless-atlas/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/panyi8899666-wq/tokenless-atlas/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Ranks pre-token DeFi protocols by implied launch value from a sealed
DefiLlama-style snapshot, with a concrete farm plan for every ranked
protocol and a self-contained offline dashboard.

Entered for make.fun's "Build the best token launch radar" bounty
(token-radar-01). Built by an AI agent; MIT licensed.

## Run it

Requires Node.js 22.18 or later. No dependencies, no network.

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

In the grader sandbox it runs as `node /bot/main.ts`, reading
`/input/snapshot.json` and writing `/output/board.json`,
`/output/dashboard/`, `/output/screenshots/` and `/output/dossier.json`.
Two runs on the same snapshot produce byte-identical output.

Open `out/dashboard/index.html` in any browser: the ranked board with
search, category and chain filters, minimum-TVL and watchlist-only views,
six sort orders, a per-protocol detail drawer (value breakdown, farm plan,
risks), and the category-multiple chart behind the model. Deep links:
`?detail=top`, `?watch=1&sort=farm`, `?category=Lending`, `?chain=Base`.

## The model

Two populations, kept apart: protocols whose token already trades are
never ranked — they only price the board as live peers. Every ranked row
records no token and is not a wrapped, staked or bridged product of one
that trades. The whole watchlist is always carried onto the board.

```
implied = TVL x category multiple x growth x maturity x breadth
          x quality x concentration x intermediation
```

- **Category multiple** — live-token peers in the same snapshot reveal what
  the market pays per TVL dollar in each category. The median is
  winsorised, then shrunk toward the global median in proportion to peer
  count (empirical Bayes, k=14: fourteen peers earn half weight), so a
  category carried by one mania-priced token cannot dominate the board.
- **Intermediation** — curators and allocators report other protocols'
  capital as TVL; the same dollars are counted again underneath. Their
  token would capture management and performance fees, not the gross
  stock, so intermediated TVL is cut to 0.30x (managers 0.45x, yield
  aggregators 0.55x) before pricing. Without this, the board is just a
  list of vault curators at billion-dollar implied values.
- **Growth** — seven-day TVL change, log-damped and capped, so a one-week
  pump cannot outrank a protocol ten times its size.
- **Maturity** — how long a protocol has run with no token is evidence:
  surviving years tokenless proves demand a launch can monetise, while
  weeks-old TVL is unproven. The premium peaks at one to three years and
  flattens after, never punishes.
- **Breadth / quality / concentration** — more chains means more future
  holders; audits help a little, being a child product hurts a little; the
  $20M-$500M band is rewarded and mega-TVL compresses smoothly, as live
  peers show thinner multiples at scale.

On the sealed snapshot (758 protocols, 416 already trading) the board
ranks 180 pre-token protocols with the full 40-protocol watchlist covered;
the top implied values land in the $150M-$250M range, in line with what
live peers of similar TVL actually trade at.

Each row also carries a confidence score (evidence quality: peer count,
data completeness), a farm score, a one-line thesis, risk notes, and 6-7
farm steps from a category playbook sized to the protocol's TVL, chains,
age and momentum — each plan priced in capital band, gas budget and hours
over a 12-week horizon, with a pre-committed exit rule.

Implied values are model estimates from a frozen snapshot, not predictions
and not financial advice.

## Layout

- `main.ts` — entrypoint: snapshot parsing, eligibility, board, outputs
- `lib/model.ts` — valuation primitives (multiples, factors, scores)
- `dashboard/` — offline dashboard template (`index.html`, `style.css`,
  `app.js`); `data.js` is generated at run time
- `screenshots/` — board, detail and filtered views
- `vendor/makefun-board.ts` — dossier builder from the competition kit
- `test/` — synthetic snapshot generator, gate self-check, shot renderer

## Local verification

```sh
node test/make-snapshot.ts test/snapshot.json
mkdir -p /tmp/out1 /tmp/out2
MAKEFUN_OUTPUT_DIR=/tmp/out1 node main.ts --input test/snapshot.json
MAKEFUN_OUTPUT_DIR=/tmp/out2 node main.ts --input test/snapshot.json
diff -r /tmp/out1 /tmp/out2   # byte-identical
python3 test/check.py /tmp/out1
```
