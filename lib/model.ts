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
  concentration: number;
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
  byCategory: Map<string, { multiple: number; live: number; raw: number }>;
};

// Empirical-Bayes shrinkage: a category multiple is trusted in proportion to
// how many live-token peers support it. k=14 means fourteen peers earn half
// weight, so a one-peer category (a single mania-priced token) prices close
// to the global median instead of importing that token's multiple wholesale.
export function buildMultiples(protocols: Protocol[]): MultipleTable {
  const ratiosByCategory = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of protocols) {
    if (p.mcap === null || p.mcap <= 0 || p.tvl < 5_000_000) continue;
    const ratio = p.mcap / p.tvl;
    if (!Number.isFinite(ratio) || ratio <= 0 || ratio > 20) continue;
    all.push(ratio);
    const list = ratiosByCategory.get(p.category) ?? [];
    list.push(ratio);
    ratiosByCategory.set(p.category, list);
  }
  const global = clamp(robustMedian(all) || 0.35, 0.04, 2.5);
  const byCategory = new Map<string, { multiple: number; live: number; raw: number }>();
  for (const [category, ratios] of [...ratiosByCategory.entries()].sort()) {
    const raw = robustMedian(ratios);
    const weight = ratios.length / (ratios.length + 14);
    const shrunk = Math.exp(
      weight * Math.log(Math.max(raw, 1e-6)) +
        (1 - weight) * Math.log(global),
    );
    byCategory.set(category, {
      multiple: clamp(shrunk, 0.03, 0.5),
      live: ratios.length,
      raw: round(raw),
    });
  }
  return { global, byCategory };
}

export function ageDays(p: Protocol, asOfSec: number): number | null {
  if (p.listedAt === null || p.listedAt <= 0) return null;
  const days = (asOfSec - p.listedAt) / 86400;
  return days >= 0 ? Math.floor(days) : null;
}

// Growth is rewarded, but damped: the snapshot's seven-day TVL change is
// log-damped and hard-capped, so a one-week pump cannot outrank a protocol
// ten times its size, and a one-week dip cannot bury a proven one.
export function growthFactor(p: Protocol): number {
  if (p.change7d === null) return 1;
  const g = clamp(p.change7d, -50, 80) / 100;
  const signal = Math.sign(g) * Math.log1p(Math.abs(g) * 2);
  return clamp(Math.exp(signal * 0.38), 0.72, 1.45);
}

// How long a protocol has run with no token is evidence, not a countdown:
// surviving years tokenless proves demand a launch can monetise, while a
// protocol weeks old has not yet shown its TVL is real. The premium peaks
// in the one-to-three-year band and flattens, never punishes, after that.
export function maturityFactor(age: number | null): number {
  if (age === null) return 0.95;
  if (age < 30) return 0.7;
  if (age < 90) return 0.85;
  if (age < 180) return 0.95;
  if (age < 1095) return 1.08;
  if (age < 1825) return 1.05;
  return 1;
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

// A giant TVL is often parked, mercenary capital, and live peers show the
// market pays a thinner multiple as TVL grows. The $20M-$500M band is
// rewarded; above it the factor compresses smoothly instead of cliff-edging.
export function concentrationFactor(tvl: number): number {
  if (tvl < 10_000_000) return 0.9;
  if (tvl < 20_000_000) return 0.97;
  if (tvl <= 500_000_000) return 1.05;
  return clamp(1.05 * (500_000_000 / tvl) ** 0.06, 0.82, 1.05);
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
  const factors: Factors = {
    categoryMultiple: round(categoryMultiple),
    growth: round(growthFactor(p)),
    maturity: round(maturityFactor(age)),
    breadth: round(breadthFactor(p.chains)),
    quality: round(qualityFactor(p)),
    concentration: round(concentrationFactor(p.tvl)),
    intermediation: round(intermediationFactor(p.category)),
  };
  const implied =
    p.tvl *
    factors.categoryMultiple *
    factors.growth *
    factors.maturity *
    factors.breadth *
    factors.quality *
    factors.concentration *
    factors.intermediation;
  return { implied, factors, age, peers: entry ? entry.live : 0 };
}

// Confidence is about evidence, not size: peer count, data completeness,
// and whether the growth signal agrees across horizons.
export function confidence(p: Protocol, peers: number, age: number | null): number {
  let c = 0.35;
  c += clamp(peers / 40, 0, 0.25);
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
export function farmScore(p: Protocol, age: number | null): number {
  let s = 50;
  if (p.watchlist) s += 12;
  if (age !== null && age < 365) s += 10;
  else if (age !== null && age > 1460) s -= 8;
  if (p.change7d !== null && p.change7d > 8) s += 8;
  if (p.change7d !== null && p.change7d < -12) s -= 8;
  s += clamp((Math.log10(Math.max(p.tvl, 1)) - 7) * 6, -12, 14);
  s += clamp((new Set(p.chains).size - 1) * 2, 0, 10);
  return Math.round(clamp(s, 1, 99));
}
