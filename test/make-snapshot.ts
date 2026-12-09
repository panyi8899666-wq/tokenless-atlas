// Deterministic synthetic snapshot for local testing only.
// Mirrors the sealed snapshot's shape: ~758 protocols, a 40-name watchlist,
// live-token peers with market caps, and tokenless protocols to rank.
import { writeFileSync } from "node:fs";

let seed = 20261209;
function rnd(): number {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
}
const pick = <T,>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)];

const FIRST = ["Aster", "Beacon", "Cinder", "Drift", "Ember", "Fable", "Garnet", "Harbor", "Ion", "Juniper", "Kite", "Lumen", "Meridian", "North", "Onyx", "Pinnacle", "Quartz", "Ridge", "Solace", "Tide", "Umbra", "Vertex", "Willow", "Xenon", "Yield", "Zephyr", "Alto", "Basin", "Cobalt", "Delta"];
const SECOND = ["Swap", "Lend", "Vault", "Bridge", "Perps", "Yield", "Finance", "Protocol", "Markets", "Stake", "Pool", "Index", "Credit", "Options", "Router", "Cover", "Mint", "Earn", "Loop", "Grid"];
const CATEGORIES = ["Dexes", "Lending", "Yield", "Bridge", "Derivatives", "Restaking", "CDP", "Aggregator", "RWA", "Insurance", "Options", "Launchpad", "Liquid Staking", "Yield Aggregator"];
const CHAINS = ["Ethereum", "Arbitrum", "Base", "Solana", "Polygon", "BNB Chain", "Avalanche", "Optimism", "Sui", "Hyperliquid"];
const AS_OF = Math.floor(Date.parse("2026-11-14T00:00:00Z") / 1000);

const protocols: Record<string, unknown>[] = [];
const used = new Set<string>();
for (let i = 0; i < 758; i++) {
  let name = pick(FIRST) + " " + pick(SECOND);
  let slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  let n = 2;
  while (used.has(slug)) {
    name = pick(FIRST) + " " + pick(SECOND) + " " + n;
    slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    n++;
  }
  used.add(slug);
  const category = pick(CATEGORIES);
  const tvl = Math.round(5_000_000 * Math.exp(rnd() * 5.2));
  const live = rnd() < 0.55;
  const chains = [...new Set([pick(CHAINS), pick(CHAINS), pick(CHAINS)])].slice(
    0,
    1 + Math.floor(rnd() * 3),
  );
  protocols.push({
    name,
    slug,
    symbol: live ? name.replace(/[^A-Z]/g, "").slice(0, 4) || "TKN" : "-",
    category,
    chains,
    tvl,
    mcap: live ? Math.round(tvl * (0.03 + rnd() * rnd() * 2.4)) : null,
    change_1d: Number((rnd() * 8 - 4).toFixed(2)),
    change_7d: Number((rnd() * 46 - 20).toFixed(2)),
    change_1m: Number((rnd() * 130 - 45).toFixed(2)),
    listedAt: AS_OF - Math.floor(20 + rnd() * 1700) * 86400,
    audits: Math.floor(rnd() * 4),
    description:
      name + " is a " + category.toLowerCase() + " protocol operating across " +
      chains.join(", ") + " with a points program and no token recorded in the snapshot.",
    parentProtocol: rnd() < 0.06 ? "parent-" + Math.floor(rnd() * 40) : null,
    gecko_id: live ? slug : null,
  });
}
// A few wrapped/staked derivatives that must be excluded.
for (const name of ["Wrapped Ether Vault", "Staked Solana Pool", "Bridged Bitcoin Index"]) {
  protocols.push({
    name,
    slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    symbol: "-",
    category: "Liquid Staking",
    chains: ["Ethereum"],
    tvl: 900_000_000,
    mcap: null,
    change_7d: 1.2,
    change_1m: 3.4,
    listedAt: AS_OF - 900 * 86400,
    audits: 2,
    description: "Derivative product of a token that already trades.",
    parentProtocol: "parent-1",
    gecko_id: null,
  });
}

const tokenless = protocols.filter((p) => p.symbol === "-");
const watchlist = tokenless.slice(0, 40).map((p) => p.slug as string);
const snapshot = { as_of: "2026-11-14", watchlist, protocols };
const out = process.argv[2] ?? "test/snapshot.json";
writeFileSync(out, JSON.stringify(snapshot, null, 2) + "\n");
console.log(
  `wrote ${out}: ${protocols.length} protocols, ${tokenless.length} tokenless, watchlist ${watchlist.length}`,
);
