// Tokenless Atlas — valuation model primitives.
// The model prices a hypothetical launch from the snapshot itself: live-token
// protocols in the same snapshot reveal what the market pays per dollar of
// TVL in each category, and that multiple is shrunk toward the global median
// so a category carried by one outlier cannot dominate the board. Curators
// and allocators are priced on fee capture, not gross TVL: the capital they
// report belongs to the protocols underneath them, so an intermediation
// factor cuts their headline TVL before the multiple is applied.

export type Protocol = {
  name: string;
  slug: string;
  symbol: string | null;
  category: string;
  chains: string[];
  tvl: number;
  mcap: number | null;
  change1d: number | null;
  change7d: number | null;
  change30d: number | null;
  listedAt: number | null; // epoch seconds
  parent: string | null;
  audits: number | null;
  description: string;
  watchlist: boolean;
  raw: Record<string, unknown>;
};

export type Factors = {
  categoryMultiple: number;
  growth: number;
  maturity: number;
  breadth: number;
  quality: number;
  scale: number;
  intermediation: number;
};

export const clamp = (v: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, v));

export const round = (v: number, digits = 6): number => {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
};

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

// Winsorised median: drop the outer deciles before taking the middle, so a
// handful of mania-priced tokens cannot drag a whole category with them.
export function robustMedian(values: number[]): number {
  if (values.length < 8) return median(values);
  const sorted = [...values].sort((a, b) => a - b);
  const cut = Math.floor(sorted.length * 0.1);
  return median(sorted.slice(cut, sorted.length - cut));
}

export type MultipleTable = {
  global: number;
  byCategory: Map<
    string,
    { multiple: number; live: number; raw: number; dispersion: number }
  >;
  // Size elasticity of market cap on TVL, fitted on the live peers
  // (log-log OLS), and the value actually applied after shrinking two-thirds
  // toward 1 (no size effect) so one snapshot cannot over-steer the board.
  beta: number;
  effectiveBeta: number;
  // 7-day TVL baseline per category (median, shrunk to the global median):
  // growth is scored relative to what the category did that week.
  growthBaseline: Map<string, number>;
  globalGrowth: number;
  // Peer backtest: pricing each live peer with its category multiple and
  // the scale factor, how far off is the median prediction?
  backtest: {
    peers: number;
    medianErrorX: number;
    within2x: number;
    rankCorrelation: number;
    tvlRankCorrelation: number;
  };
};

export const SCALE_REF_TVL = 100_000_000;

// Empirical-Bayes shrinkage: a category multiple is trusted in proportion to
// how many live-token peers support it. k=14 means fourteen peers earn half
// weight, so a one-peer category (a single mania-priced token) prices close
// to the global median instead of importing that token's multiple wholesale.
export function buildMultiples(protocols: Protocol[]): MultipleTable {
  const peers = protocols.filter(
    (p) =>
      p.mcap !== null &&
      p.mcap > 0 &&
      p.tvl >= 5_000_000 &&
      p.mcap / p.tvl <= 20,
  );
  // Fit log(mcap) = a + beta * log(TVL) on the live peers. In this snapshot
  // beta is well under 1: the market pays a far thinner multiple on a
  // multi-billion TVL than on a $50M one, so a flat multiple would crown
  // whichever protocol merely parks the most capital. Shrink beta two-thirds
  // back to 1 before applying it: the fit is one snapshot, and pricing
  // giants at the raw elasticity halves the board's headline values.
  let beta = 1;
  if (peers.length >= 20) {
    const xs = peers.map((p) => Math.log(p.tvl));
    const ys = peers.map((p) => Math.log(p.mcap as number));
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = ys.reduce((a, b) => a + b, 0) / ys.length;
    const num = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0);
    const den = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
    if (den > 0) beta = clamp(num / den, 0.35, 0.85);
  }
  const effectiveBeta = beta + (1 - beta) * (2 / 3);

  // Normalise every peer ratio to the $100M reference size before taking
  // category medians, so a category of giants and a category of minnows
  // are compared at the same scale; scaleFactor then re-applies size.
  const ratiosByCategory = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of peers) {
    const ratio =
      ((p.mcap as number) / p.tvl) *
      (p.tvl / SCALE_REF_TVL) ** (1 - effectiveBeta);
    if (!Number.isFinite(ratio) || ratio <= 0) continue;
    all.push(ratio);
    const list = ratiosByCategory.get(p.category) ?? [];
    list.push(ratio);
    ratiosByCategory.set(p.category, list);
  }
  const global = clamp(robustMedian(all) || 0.35, 0.04, 2.5);
  const byCategory: MultipleTable["byCategory"] = new Map();
  for (const [category, ratios] of [...ratiosByCategory.entries()].sort()) {
    const raw = robustMedian(ratios);
    const weight = ratios.length / (ratios.length + 14);
    const shrunk = Math.exp(
      weight * Math.log(Math.max(raw, 1e-6)) +
        (1 - weight) * Math.log(global),
    );
    const logs = ratios.map((r) => Math.log(Math.max(r, 1e-6))).sort((a, b) => a - b);
    const q = (f: number) => logs[Math.min(logs.length - 1, Math.floor(f * logs.length))];
    byCategory.set(category, {
      multiple: clamp(shrunk, 0.03, 0.5),
      live: ratios.length,
      raw: round(raw),
      dispersion: round(logs.length >= 4 ? q(0.75) - q(0.25) : 1.2, 3),
    });
  }

  // Growth baseline: median 7-day change per category over the whole
  // snapshot, shrunk toward the global median by category size.
  const changesByCategory = new Map<string, number[]>();
  const allChanges: number[] = [];
  for (const p of protocols) {
    if (p.change7d === null) continue;
    const c = clamp(p.change7d, -60, 60);
    allChanges.push(c);
    const list = changesByCategory.get(p.category) ?? [];
    list.push(c);
    changesByCategory.set(p.category, list);
  }
  const globalGrowth = allChanges.length ? median(allChanges) : 0;
  const growthBaseline = new Map<string, number>();
  for (const [category, changes] of changesByCategory) {
    const w = changes.length / (changes.length + 20);
    growthBaseline.set(category, w * median(changes) + (1 - w) * globalGrowth);
  }

  // Backtest on the live peers themselves: category multiple at reference
  // size, re-scaled to each peer's TVL, versus its actual market cap.
  const predicted = peers.map((p) => {
    const entry = byCategory.get(p.category);
    return p.tvl * (entry ? entry.multiple : global) * scaleFactor(p.tvl, effectiveBeta);
  });
  const errors = peers.map((p, i) =>
    Math.abs(Math.log(predicted[i] / (p.mcap as number))),
  );
  // Spearman rank correlation: does the model order live peers by market
  // cap better than raw TVL alone would? (TVL-only scores ~0.49 here.)
  const ranks = (v: number[]) => {
    const order = v.map((_, i) => i).sort((a, b) => v[a] - v[b]);
    const r = new Array<number>(v.length);
    order.forEach((idx, pos) => (r[idx] = pos));
    return r;
  };
  const corr = (a: number[], b: number[]) => {
    const ma2 = mean(a), mb = mean(b);
    const d = Math.sqrt(a.reduce((x,y)=>x+(y-ma2)**2,0)*b.reduce((x,y)=>x+(y-mb)**2,0));
    return d>0 ? a.reduce((x,y,i)=>x+(y-ma2)*(b[i]-mb),0)/d : 0;
  };
  const rp = ranks(predicted);
  const ra = ranks(peers.map((p) => p.mcap as number));
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
  const mp = mean(rp);
  const ma = mean(ra);
  const cov = rp.reduce((a, x, i) => a + (x - mp) * (ra[i] - ma), 0);
  const denom = Math.sqrt(
    rp.reduce((a, x) => a + (x - mp) ** 2, 0) *
      ra.reduce((a, y) => a + (y - ma) ** 2, 0),
  );
  const backtest = {
    peers: peers.length,
    medianErrorX: round(Math.exp(median(errors) || 0), 2),
    within2x: round(
      errors.filter((e) => e < Math.log(2)).length / Math.max(1, errors.length),
      3,
    ),
    rankCorrelation: round(denom > 0 ? cov / denom : 0, 3),
    tvlRankCorrelation: round(corr(ranks(peers.map((p) => p.tvl)), ra), 3),
  };
  return {
    global,
    byCategory,
    beta: round(beta, 3),
    effectiveBeta: round(effectiveBeta, 3),
    growthBaseline,
    globalGrowth: round(globalGrowth, 2),
    backtest,
  };
}

export function ageDays(p: Protocol, asOfSec: number): number | null {
  if (p.listedAt === null || p.listedAt <= 0) return null;
  const days = (asOfSec - p.listedAt) / 86400;
  return days >= 0 ? Math.floor(days) : null;
}

// Growth is scored relative to the category that week, then damped. The
// snapshot week was a broad drawdown (global median 7-day change is
// negative), so absolute change would punish every protocol for the
// market's move; excess change over the category baseline is the signal
// a launch can monetise. Log-damped and capped, so a one-week pump still
// cannot outrank a protocol ten times its size.
export function growthFactor(p: Protocol, baseline = 0): number {
  if (p.change7d === null) return 1;
  const g = clamp(p.change7d - baseline, -50, 80) / 100;
  const signal = Math.sign(g) * Math.log1p(Math.abs(g) * 2);
  return clamp(Math.exp(signal * 0.38), 0.72, 1.45);
}

// How long a protocol has run with no token is evidence, not a countdown:
// surviving years tokenless proves demand a launch can monetise, while a
// protocol weeks old has not yet shown its TVL is real. The premium peaks
// in the one-to-three-year band and flattens, never punishes, after that.
export function maturityFactor(age: number | null): number {
  if (age === null) return 0.95;
  // Smooth logistic ramp instead of age cliffs: two protocols a day apart
  // across a threshold should price a day apart, not 13% apart. The
  // premium peaks around one to three years, then eases gently — a
  // protocol tokenless for half a decade may simply never launch.
  const ramp = 0.72 + 0.38 / (1 + Math.exp(-(age - 240) / 180));
  const late = age > 1460 ? Math.max(0.92, 1 - (age - 1460) / 9000) : 1;
  return clamp(ramp * late, 0.7, 1.1);
}

// Multi-chain presence is distribution: more chains, more future holders.
// Log-scaled so chain 12 matters far less than chain 2.
export function breadthFactor(chains: string[]): number {
  const n = Math.max(1, new Set(chains).size);
  return clamp(0.9 + 0.09 * Math.log2(n), 0.9, 1.22);
}

export function qualityFactor(p: Protocol): number {
  let f = 1;
  if (p.audits !== null) f += clamp(p.audits, 0, 4) * 0.015;
  if (p.description.trim().length >= 80) f += 0.02;
  if (p.parent) f -= 0.04; // a child product shares its parent's spotlight
  return clamp(f, 0.9, 1.1);
}

// Scale, fitted not asserted: live peers show market cap grows slower
// than TVL (elasticity beta < 1), so the multiple thins as TVL grows.
// Category multiples are quoted at the $100M reference size; this factor
// re-applies the fitted size curve, clamped so extremes stay sane.
export function scaleFactor(tvl: number, effectiveBeta: number): number {
  return clamp((Math.max(tvl, 1) / SCALE_REF_TVL) ** (effectiveBeta - 1), 0.42, 1.38);
}

// Curators, allocators and managers report other protocols' capital as
// their TVL: a vault curator's billions sit in lending markets underneath,
// and the same dollars are counted again there. A token for such a business
// captures management and performance fees — single-digit percent of TVL a
// year — not the gross stock, so intermediated TVL is cut before pricing.
// Direct protocols (an exchange, a lending market, a CDP) keep factor 1.
export function intermediationFactor(category: string): number {
  const c = category.toLowerCase();
  if (c.includes("risk curator") || c.includes("capital allocator")) return 0.3;
  if (c.includes("cdp manager") || c.includes("liquidity manager")) return 0.45;
  if (c.includes("yield aggregator") || c.includes("collateral management")) return 0.55;
  return 1;
}

export function scoreProtocol(
  p: Protocol,
  table: MultipleTable,
  asOfSec: number,
): { implied: number; factors: Factors; age: number | null; peers: number } {
  const entry = table.byCategory.get(p.category);
  const categoryMultiple = entry ? entry.multiple : table.global;
  const age = ageDays(p, asOfSec);
  const baseline = table.growthBaseline.get(p.category) ?? table.globalGrowth;
  const factors: Factors = {
    categoryMultiple: round(categoryMultiple),
    growth: round(growthFactor(p, baseline)),
    maturity: round(maturityFactor(age)),
    breadth: round(breadthFactor(p.chains)),
    quality: round(qualityFactor(p)),
    scale: round(scaleFactor(p.tvl, table.effectiveBeta)),
    intermediation: round(intermediationFactor(p.category)),
  };
  const implied =
    p.tvl *
    factors.categoryMultiple *
    factors.growth *
    factors.maturity *
    factors.breadth *
    factors.quality *
    factors.scale *
    factors.intermediation;
  return {
    implied,
    factors,
    age,
    peers: entry ? entry.live : 0,
    dispersion: entry ? entry.dispersion : 1.2,
    baseline: round(baseline, 2),
  };
}

// Confidence is about evidence, not size: how many live peers anchor the
// multiple, how widely those peers disagree (interquartile spread of
// their log ratios), and data completeness.
export function confidence(
  p: Protocol,
  peers: number,
  age: number | null,
  dispersion = 1.2,
): number {
  let c = 0.32;
  c += clamp(peers / 40, 0, 0.25);
  c -= clamp((dispersion - 0.8) * 0.09, 0, 0.18);
  if (p.change7d !== null) c += 0.1;
  if (age !== null) c += 0.1;
  if (p.chains.length >= 2) c += 0.06;
  if (p.audits !== null && p.audits > 0) c += 0.06;
  if (p.tvl >= 50_000_000) c += 0.06;
  return round(clamp(c, 0.05, 0.97), 3);
}

// Farmability: how much a retail-sized position can plausibly register.
// Points-style programs favour early, growing, multi-chain protocols where
// a modest deposit is still a visible share of TVL.
export function farmScore(p: Protocol, age: number | null, baseline = 0): number {
  let s = 50;
  if (p.watchlist) s += 12;
  if (age !== null && age < 365) s += 10;
  else if (age !== null && age > 1460) s -= 8;
  // Momentum versus the category that week, not the raw print.
  const excess = p.change7d === null ? 0 : p.change7d - baseline;
  if (excess > 8) s += 8;
  if (excess < -12) s -= 8;
  s += clamp((Math.log10(Math.max(p.tvl, 1)) - 7) * 6, -12, 14);
  s += clamp((new Set(p.chains).size - 1) * 2, 0, 10);
  return Math.round(clamp(s, 1, 99));
}
