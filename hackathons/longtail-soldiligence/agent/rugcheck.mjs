const CACHE = new Map();
const TTL_MS = 90_000;

export async function getRugCheckReport(mint) {
  const hit = CACHE.get(mint);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const res = await fetch(`https://api.rugcheck.xyz/v1/tokens/${encodeURIComponent(mint)}/report`, {
    headers: { accept: "application/json", "user-agent": "soldiligence-hackathon/1.0" },
    signal: AbortSignal.timeout(15_000)
  });
  if (!res.ok) throw new Error(`RugCheck HTTP ${res.status}`);
  const body = await res.json();
  CACHE.set(mint, { at: Date.now(), value: body });
  return body;
}

export function summarizeRugCheck(report) {
  if (!report || typeof report !== "object") return null;
  const holders = Array.isArray(report.topHolders) ? report.topHolders : [];
  const top = holders.slice(0, 10);
  const top10Pct = top.length ? top.reduce((acc, row) => acc + (Number(row.pct) || 0), 0) : null;
  return {
    topHolders: top,
    top1Pct: top[0] ? Number(top[0].pct) || null : null,
    top10Pct,
    totalHolders: typeof report.totalHolders === "number" ? report.totalHolders : null,
    liquidity: typeof report.totalMarketLiquidity === "number" ? report.totalMarketLiquidity : null,
    risks: Array.isArray(report.risks) ? report.risks.slice(0, 6) : [],
    score: typeof report.score === "number" ? report.score : null,
    rugged: Boolean(report.rugged)
  };
}
