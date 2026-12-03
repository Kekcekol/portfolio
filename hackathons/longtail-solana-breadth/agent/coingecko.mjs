const CACHE = new Map();
const TTL_MS = 5 * 60_000;

function plan() {
  return (process.env.COINGECKO_API_PLAN || "public").toLowerCase();
}

function baseUrl() {
  return plan() === "pro" ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";
}

function keyHeaders() {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) return {};
  return plan() === "pro" ? { "x-cg-pro-api-key": key } : { "x-cg-demo-api-key": key };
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
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
  }
  const cacheKey = url.toString();
  const hit = CACHE.get(cacheKey);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;

  const res = await fetch(url, {
    headers: { accept: "application/json", "user-agent": "solana-breadth-hackathon/1.0", ...keyHeaders() },
    signal: AbortSignal.timeout(18_000)
  }).catch((error) => {
    throw new CoinGeckoError("CoinGecko network error: " + error.message, 0, null);
  });

  const text = await res.text();
  let body;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }

  if (!res.ok) {
    const detail = body && typeof body === "object" ? (body.status?.error_message || body.error || JSON.stringify(body)) : String(body || "").slice(0, 300);
    throw new CoinGeckoError(`CoinGecko ${res.status}: ${detail}`, res.status, body);
  }

  CACHE.set(cacheKey, { at: Date.now(), value: body });
  return body;
}

export async function getMarkets(ids) {
  return cgGet("/coins/markets", {
    vs_currency: "usd",
    ids: ids.join(","),
    order: "market_cap_desc",
    per_page: "250",
    page: "1",
    sparkline: "false",
    price_change_percentage: "24h,7d,30d"
  });
}

export async function getGlobal() {
  return cgGet("/global");
}
