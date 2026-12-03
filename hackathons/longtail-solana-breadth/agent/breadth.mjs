import { getMarkets } from "./coingecko.mjs";
import { getPulse, explorerUrl } from "./solana.mjs";

export const BASKET = [
  { id: "solana", label: "SOL" },
  { id: "jupiter-exchange-solana", label: "JUP" },
  { id: "bonk", label: "BONK" },
  { id: "dogwifcoin", label: "WIF" },
  { id: "pyth-network", label: "PYTH" },
  { id: "raydium", label: "RAY" },
  { id: "orca", label: "ORCA" },
  { id: "jito-governance-token", label: "JTO" },
  { id: "marinade", label: "MNDE" },
  { id: "drift-protocol", label: "DRIFT" },
  { id: "helium", label: "HNT" },
  { id: "render-token", label: "RENDER" },
  { id: "pump-fun", label: "PUMP" },
  { id: "ai16z", label: "AI16Z" },
  { id: "grass", label: "GRASS" },
  { id: "solayer", label: "LAYER" },
  { id: "io", label: "IO" },
  { id: "nosana", label: "NOS" },
  { id: "hivemapper", label: "HONEY" },
  { id: "access-protocol", label: "ACS" }
];

function num(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function median(values) {
  const sorted = values.filter((value) => typeof value === "number" && Number.isFinite(value)).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function usd(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "n/a";
  if (value >= 1e9) return "$" + (value / 1e9).toFixed(2) + "B";
  if (value >= 1e6) return "$" + (value / 1e6).toFixed(2) + "M";
  if (value >= 1e3) return "$" + (value / 1e3).toFixed(1) + "K";
  if (value >= 1) return "$" + value.toFixed(2);
  return "$" + value.toFixed(6);
}

function pct(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "n/a";
  return (value >= 0 ? "+" : "") + value.toFixed(2) + "%";
}

function compact(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "n/a";
  if (value >= 1e9) return (value / 1e9).toFixed(2) + "B";
  if (value >= 1e6) return (value / 1e6).toFixed(2) + "M";
  if (value >= 1e3) return (value / 1e3).toFixed(1) + "K";
  return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function mapToken(row, label) {
  return {
    id: row.id,
    symbol: (row.symbol || label || "?").toUpperCase(),
    name: row.name || label || "Unknown",
    image: row.image || null,
    price: num(row.current_price),
    marketCap: num(row.market_cap),
    volume24h: num(row.total_volume),
    change24h: num(row.price_change_percentage_24h_in_currency ?? row.price_change_percentage_24h),
    change7d: num(row.price_change_percentage_7d_in_currency),
    change30d: num(row.price_change_percentage_30d_in_currency),
    rank: num(row.market_cap_rank)
  };
}

function bucketOf(marketCap) {
  if (marketCap === null) return "unknown";
  if (marketCap >= 1e9) return "large";
  if (marketCap >= 1e8) return "mid";
  return "small";
}

export async function runBreadth() {
  const generatedAt = new Date().toISOString();
  const ids = BASKET.map((item) => item.id);
  const [marketsRes, pulseRes] = await Promise.allSettled([getMarkets(ids), getPulse()]);

  if (marketsRes.status !== "fulfilled") {
    const error = new Error("CoinGecko markets request failed: " + marketsRes.reason.message);
    error.status = marketsRes.reason?.status === 429 ? 429 : 502;
    throw error;
  }

  const rows = Array.isArray(marketsRes.value) ? marketsRes.value : [];
  const labels = new Map(BASKET.map((item) => [item.id, item.label]));
  const tokens = rows
    .map((row) => mapToken(row, labels.get(row.id)))
    .filter((token) => token.price !== null)
    .sort((a, b) => (b.marketCap || 0) - (a.marketCap || 0));

  if (!tokens.length) {
    const error = new Error("CoinGecko returned no rows for the Solana basket.");
    error.status = 502;
    throw error;
  }

  const pulse = pulseRes.status === "fulfilled" ? pulseRes.value : { warnings: ["Solana pulse failed: " + pulseRes.reason.message] };
  const warnings = [];
  if (pulse.warnings) warnings.push(...pulse.warnings);
  const missing = BASKET.filter((item) => !rows.some((row) => row.id === item.id)).map((item) => item.label);
  if (missing.length) warnings.push("Not returned by CoinGecko: " + missing.join(", "));

  const changes7d = tokens.map((token) => token.change7d).filter((value) => value !== null);
  const positive = changes7d.filter((value) => value > 0).length;
  const breadth = changes7d.length ? (positive / changes7d.length) * 100 : null;
  const median7d = median(changes7d);
  const median24h = median(tokens.map((token) => token.change24h));
  const median30d = median(tokens.map((token) => token.change30d));
  const totalMcap = tokens.reduce((acc, token) => acc + (token.marketCap || 0), 0);
  const totalVolume = tokens.reduce((acc, token) => acc + (token.volume24h || 0), 0);
  const weighted7d = totalMcap
    ? tokens.reduce((acc, token) => acc + (token.change7d || 0) * (token.marketCap || 0), 0) / totalMcap
    : null;
  const sorted = tokens.filter((token) => token.change7d !== null).sort((a, b) => b.change7d - a.change7d);
  const topGainers = sorted.slice(0, 5);
  const laggards = sorted.slice(-5).reverse();
  const sol = tokens.find((token) => token.id === "solana") || null;

  const buckets = ["large", "mid", "small"].map((key) => {
    const rowsInBucket = tokens.filter((token) => bucketOf(token.marketCap) === key);
    return {
      key,
      count: rowsInBucket.length,
      median7d: median(rowsInBucket.map((token) => token.change7d)),
      marketCap: rowsInBucket.reduce((acc, token) => acc + (token.marketCap || 0), 0)
    };
  });

  const dispersion = changes7d.length ? Math.max(...changes7d) - Math.min(...changes7d) : null;
  const breadthLabel = breadth === null ? "No data" : breadth >= 65 ? "Broad" : breadth >= 40 ? "Mixed" : "Narrow";

  const report = {
    generatedAt,
    basket: BASKET,
    tokens,
    summary: {
      count: tokens.length,
      totalMcap,
      totalVolume,
      breadth,
      breadthLabel,
      positive,
      negative: changes7d.length - positive,
      median7d,
      median24h,
      median30d,
      weighted7d,
      dispersion,
      sol
    },
    topGainers,
    laggards,
    buckets,
    pulse,
    warnings
  };
  report.memo = buildMemo(report);
  return report;
}

export function buildMemo(report) {
  const { generatedAt, summary, topGainers, laggards, buckets, pulse, warnings, tokens } = report;
  const s = summary;
  const lines = [];
  lines.push(`# Solana Breadth — ${generatedAt.slice(0, 10)}`);
  lines.push("");
  lines.push("A breadth and rotation snapshot for a fixed basket of Solana ecosystem tokens.");
  lines.push("");
  lines.push("## Snapshot");
  lines.push("");
  lines.push("| Metric | Value | Source |");
  lines.push("|---|---:|---|");
  lines.push(`| SOL price | ${usd(s.sol?.price)} | [CG] |`);
  lines.push(`| Basket market cap | ${usd(s.totalMcap)} | [CG] |`);
  lines.push(`| Basket 24h volume | ${usd(s.totalVolume)} | [CG] |`);
  lines.push(`| Breadth (7d) | ${s.breadth === null ? "n/a" : s.breadth.toFixed(1) + "%"} | [CG] |`);
  lines.push(`| Median 7d return | ${pct(s.median7d)} | [CG] |`);
  lines.push(`| Cap-weighted 7d return | ${pct(s.weighted7d)} | [CG] |`);
  lines.push(`| Dispersion (max-min 7d) | ${s.dispersion === null ? "n/a" : s.dispersion.toFixed(2) + " pp"} | [CG] |`);
  lines.push(`| Solana slot | ${pulse.slot ?? "n/a"} | [SOL] |`);
  lines.push(`| Solana TPS (recent samples) | ${pulse.tps === null ? "n/a" : pulse.tps.toFixed(0)} | [SOL] |`);
  lines.push(`| Circulating SOL | ${compact(pulse.supply?.circulating)} | [SOL] |`);
  lines.push("");
  lines.push(`## Breadth: ${s.breadthLabel}`);
  lines.push("");
  lines.push(`${s.positive} of ${s.count} tracked tokens are positive over 7 days; ${s.negative} are negative. The median 7-day move is ${pct(s.median7d)}. A breadth reading above 65% is broad, 40–65% is mixed, below 40% is narrow.`);
  lines.push("");
  lines.push("### Market-cap buckets");
  lines.push("");
  lines.push("| Bucket | Tokens | Median 7d | Market cap |");
  lines.push("|---|---:|---:|---:|");
  for (const b of buckets) lines.push(`| ${b.key} | ${b.count} | ${pct(b.median7d)} | ${usd(b.marketCap)} |`);
  lines.push("");
  lines.push("### Top 5 gainers (7d)");
  lines.push("");
  for (const t of topGainers) lines.push(`- **${t.symbol}** ${pct(t.change7d)} — ${usd(t.price)} · ${usd(t.marketCap)} mcap`);
  lines.push("");
  lines.push("### Bottom 5 (7d)");
  lines.push("");
  for (const t of laggards) lines.push(`- **${t.symbol}** ${pct(t.change7d)} — ${usd(t.price)} · ${usd(t.marketCap)} mcap`);
  lines.push("");
  lines.push("## Solana pulse");
  lines.push("");
  lines.push(`- Slot: ${pulse.slot ?? "n/a"}`);
  lines.push(`- Epoch: ${pulse.epoch?.epoch ?? "n/a"} (${pulse.epoch ? Math.round((pulse.epoch.slotIndex / pulse.epoch.slotsInEpoch) * 100) : "n/a"}% through)`);
  lines.push(`- TPS: ${pulse.tps === null ? "n/a" : pulse.tps.toFixed(0)} across ${pulse.sampleCount} recent samples`);
  lines.push(`- Circulating SOL: ${compact(pulse.supply?.circulating)}`);
  lines.push("");
  lines.push("## Tracked basket");
  lines.push("");
  lines.push("| Token | Price | 24h | 7d | 30d | Market cap |");
  lines.push("|---|---:|---:|---:|---:|---:|");
  for (const t of tokens) lines.push(`| ${t.symbol} | ${usd(t.price)} | ${pct(t.change24h)} | ${pct(t.change7d)} | ${pct(t.change30d)} | ${usd(t.marketCap)} |`);
  lines.push("");
  lines.push("## Method & sources");
  lines.push("");
  lines.push("- [CG] = CoinGecko API `/coins/markets` for the fixed basket below. Prices and changes are USD.");
  lines.push("- [SOL] = Solana JSON-RPC `getSlot`, `getEpochInfo`, `getSupply` and `getRecentPerformanceSamples`.");
  lines.push("- The basket is a curated list, not the whole Solana ecosystem. It is meant for a repeatable breadth read, not for exhaustive coverage.");
  lines.push("- Breadth is the share of tracked tokens with a positive 7-day change. It is a heuristic, not a trading signal or financial advice.");
  if (warnings.length) {
    lines.push("");
    lines.push("## Data warnings");
    lines.push("");
    for (const w of warnings) lines.push(`- ${w}`);
  }
  lines.push("");
  lines.push("_Data by CoinGecko API. Solana data via public JSON-RPC. Not financial advice._");
  return lines.join("\n");
}
