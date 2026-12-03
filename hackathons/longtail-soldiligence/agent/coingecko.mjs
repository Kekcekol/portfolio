const CACHE = new Map();
const TTL_MS = 60_000;

function plan() {
  return (process.env.COINGECKO_API_PLAN || "public").toLowerCase();
}

function baseUrl() {
  const p = plan();
  if (p === "pro") return "https://pro-api.coingecko.com/api/v3";
  return "https://api.coingecko.com/api/v3";
}

function keyHeaders() {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) return {};
  const p = plan();
  if (p === "pro") return { "x-cg-pro-api-key": key };
  return { "x-cg-demo-api-key": key };
}

export class CoinGeckoError extends Error {
  constructor(message, status, body) {
    super(message);
    this.name = "CoinGeckoError";
    this.status = status;
    this.body = body;
  }
}

async function cgGet(pathname, params = {}) {
  const url = new URL(baseUrl() + pathname);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  }
  const cacheKey = url.toString() + "|" + plan() + "|" + Boolean(process.env.COINGECKO_API_KEY);
  const hit = CACHE.get(cacheKey);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;

  const res = await fetch(url, {
    headers: {
      accept: "application/json",
      "user-agent": "soldiligence-hackathon/1.0",
      ...keyHeaders()
    },
    signal: AbortSignal.timeout(18_000)
  }).catch((error) => {
    throw new CoinGeckoError("CoinGecko network error: " + error.message, 0, null);
  });

  const text = await res.text();
  let body;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }

  if (!res.ok) {
    const detail = body && typeof body === "object" ? (body.status?.error_message || body.error || JSON.stringify(body)) : String(body || "").slice(0, 300);
    throw new CoinGeckoError(`CoinGecko ${res.status}: ${detail}`, res.status, body);
  }

  CACHE.set(cacheKey, { at: Date.now(), value: body });
  return body;
}

export function isValidMint(mint) {
  return typeof mint === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint);
}

export async function getPing() {
  return cgGet("/ping");
}

export async function getTokenByContract(mint) {
  return cgGet(`/coins/solana/contract/${encodeURIComponent(mint)}`, {
    localization: "false",
    tickers: "false",
    market_data: "true",
    community_data: "false",
    developer_data: "false",
    sparkline: "false"
  });
}

export async function getSimplePrice(mint) {
  return cgGet("/simple/token_price/solana", {
    contract_addresses: mint,
    vs_currencies: "usd",
    include_market_cap: "true",
    include_24hr_vol: "true",
    include_24hr_change: "true",
    include_last_updated_at: "true"
  });
}

export async function getMarketChart(mint, days = 7) {
  return cgGet(`/coins/solana/contract/${encodeURIComponent(mint)}/market_chart`, {
    vs_currency: "usd",
    days: String(days),
    interval: "hourly"
  });
}

export function samplePrices(chart, maxPoints = 72) {
  const prices = Array.isArray(chart?.prices) ? chart.prices : [];
  if (prices.length <= maxPoints) return prices;
  const step = (prices.length - 1) / (maxPoints - 1);
  const out = [];
  for (let i = 0; i < maxPoints; i++) out.push(prices[Math.round(i * step)]);
  return out;
}

export function sourceUrl(mint) {
  return `https://www.coingecko.com/en/coins/solana/contract/${mint}`;
}
