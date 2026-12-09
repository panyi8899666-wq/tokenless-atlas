// Tokenless Atlas — valuation model primitives.
// The model prices a hypothetical launch from the snapshot itself: live-token
// protocols in the same snapshot reveal what the market pays per dollar of
// TVL in each category, and that multiple is shrunk toward the global median
// so a category carried by one outlier cannot dominate the board.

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
// how many live-token peers support it. k=6 means six peers earn half weight.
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
    const weight = ratios.length / (ratios.length + 6);
    const shrunk = Math.exp(
      weight * Math.log(Math.max(raw, 1e-6)) +
        (1 - weight) * Math.log(global),
    );
    byCategory.set(category, {
      multiple: clamp(shrunk, 0.03, 3),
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

// Growth is rewarded, but only sustained growth: the 30d move carries more
// weight than the 7d spike, and both are log-damped and hard-capped so a
// one-week pump cannot outrank a protocol ten times its size.
export function growthFactor(p: Protocol): number {
  const g7 = p.change7d === null ? 0 : clamp(p.change7d, -60, 120) / 100;
  const g30 = p.change30d === null ? g7 : clamp(p.change30d, -70, 200) / 100;
  const signal = 0.35 * Math.sign(g7) * Math.log1p(Math.abs(g7) * 2) +
    0.65 * Math.sign(g30) * Math.log1p(Math.abs(g30) * 2);
  return clamp(Math.exp(signal * 0.55), 0.55, 1.9);
}

// Very young protocols are unproven; very old tokenless ones have had years
// to launch and chose not to. The sweet spot is roughly 6 months to 3 years.
export function maturityFactor(age: number | null): number {
  if (age === null) return 0.92;
  if (age < 30) return 0.62;
  if (age < 90) return 0.8;
  if (age < 180) return 0.95;
  if (age < 1095) return 1.08;
  if (age < 1825) return 0.98;
  return 0.82;
}

// Multi-chain presence is distribution: more chains, more future holders.
// Log-scaled so chain 12 matters far less than chain 2.
export function breadthFactor(chains: string[]): number {
  const n = Math.max(1, new Set(chains).size);
  return clamp(0.9 + 0.11 * Math.log2(n), 0.9, 1.3);
}

export function qualityFactor(p: Protocol): number {
  let f = 1;
  if (p.audits !== null) f += clamp(p.audits, 0, 4) * 0.015;
  if (p.description.trim().length >= 80) f += 0.02;
  if (p.parent) f -= 0.04; // a child product shares its parent's spotlight
  return clamp(f, 0.9, 1.1);
}

// A giant TVL in a sleepy category is often parked, mercenary capital.
// Discount extreme size slightly; reward the $20M-$500M band where launches
// historically clear at richer multiples.
export function concentrationFactor(tvl: number): number {
  if (tvl < 10_000_000) return 0.88;
  if (tvl < 20_000_000) return 0.96;
  if (tvl <= 500_000_000) return 1.05;
  if (tvl <= 2_000_000_000) return 1;
  return 0.9;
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
  };
  const implied =
    p.tvl *
    factors.categoryMultiple *
    factors.growth *
    factors.maturity *
    factors.breadth *
    factors.quality *
    factors.concentration;
  return { implied, factors, age, peers: entry ? entry.live : 0 };
}

// Confidence is about evidence, not size: peer count, data completeness,
// and whether the growth signal agrees across horizons.
export function confidence(p: Protocol, peers: number, age: number | null): number {
  let c = 0.35;
  c += clamp(peers / 40, 0, 0.25);
  if (p.change7d !== null && p.change30d !== null) c += 0.12;
  else if (p.change7d !== null) c += 0.06;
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
  if (p.change30d !== null && p.change30d > 15) s += 8;
  if (p.change30d !== null && p.change30d < -20) s -= 8;
  s += clamp((Math.log10(Math.max(p.tvl, 1)) - 7) * 6, -12, 14);
  s += clamp((new Set(p.chains).size - 1) * 2, 0, 10);
  return Math.round(clamp(s, 1, 99));
}
