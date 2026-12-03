import { getTokenByContract, getMarketChart, getSimplePrice, samplePrices, sourceUrl, isValidMint, CoinGeckoError } from "./coingecko.mjs";
import { getMint, getSupply, getLargestAccounts, getSlot, explorerUrl } from "./solana.mjs";
import { getRugCheckReport, summarizeRugCheck } from "./rugcheck.mjs";
import { buildRisk } from "./risk.mjs";
import { buildMemo } from "./memo.mjs";

export { isValidMint };

function iso() {
  return new Date().toISOString();
}

function hostOf(url) {
  try { return new URL(url).host; } catch { return url; }
}

function mapToken(t) {
  const md = t.market_data || {};
  const links = t.links || {};
  return {
    id: t.id,
    symbol: t.symbol,
    name: t.name,
    image: t.image?.large || t.image?.small || null,
    description: (t.description?.en || "").replace(/<[^>]*>/g, "").slice(0, 1200),
    categories: Array.isArray(t.categories) ? t.categories.filter(Boolean).slice(0, 8) : [],
    genesisDate: t.genesis_date || null,
    links: {
      homepage: Array.isArray(links.homepage) ? links.homepage.find(Boolean) || null : links.homepage || null,
      twitter: links.twitter_screen_name ? "https://x.com/" + links.twitter_screen_name : null,
      telegram: links.telegram_channel_identifier ? "https://t.me/" + links.telegram_channel_identifier : null
    },
    market_data: {
      current_price: { usd: md.current_price?.usd ?? null },
      market_cap: { usd: md.market_cap?.usd ?? null },
      fully_diluted_valuation: { usd: md.fully_diluted_valuation?.usd ?? null },
      total_volume: { usd: md.total_volume?.usd ?? null },
      price_change_percentage_24h: md.price_change_percentage_24h ?? null,
      price_change_percentage_7d: md.price_change_percentage_7d ?? null,
      price_change_percentage_30d: md.price_change_percentage_30d ?? null,
      ath: { usd: md.ath?.usd ?? null },
      ath_change_percentage: { usd: md.ath_change_percentage?.usd ?? null },
      market_cap_rank: md.market_cap_rank ?? null
    }
  };
}

function summarizeLargest(rows, supplyUi) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { rows: [], top1Pct: null, top10Pct: null };
  }
  const top10 = rows.slice(0, 10);
  const sum = top10.reduce((acc, row) => acc + (Number(row.uiAmount) || 0), 0);
  const top1 = Number(rows[0]?.uiAmount) || 0;
  return {
    rows: rows.slice(0, 20),
    top1Pct: supplyUi ? (top1 / supplyUi) * 100 : null,
    top10Pct: supplyUi ? (sum / supplyUi) * 100 : null
  };
}

export async function runAgent(mint) {
  if (!isValidMint(mint)) {
    const error = new Error("Invalid Solana mint address. Expected a base58 string of 32–44 characters.");
    error.status = 400;
    throw error;
  }

  const generatedAt = iso();
  const warnings = [];
  const sources = [];
  const [mintRes, supplyRes, largestRes, tokenRes, chartRes, slotRes, rugRes] = await Promise.allSettled([
    getMint(mint),
    getSupply(mint),
    getLargestAccounts(mint),
    getTokenByContract(mint),
    getMarketChart(mint, 7),
    getSlot(),
    getRugCheckReport(mint)
  ]);

  const mintData = mintRes.status === "fulfilled" ? mintRes.value : null;
  if (mintRes.status !== "fulfilled") warnings.push("Solana mint lookup failed: " + mintRes.reason.message);

  const supplyData = supplyRes.status === "fulfilled" ? supplyRes.value : null;
  if (supplyRes.status !== "fulfilled") warnings.push("Solana token supply lookup failed: " + supplyRes.reason.message);

  let largestRaw = null;
  if (largestRes.status === "fulfilled") {
    largestRaw = largestRes.value;
  } else {
    warnings.push("Top-holder query failed (often a public RPC rate limit): " + largestRes.reason.message);
  }
  if (slotRes.status !== "fulfilled") warnings.push("Solana slot lookup failed: " + slotRes.reason.message);

  const rug = rugRes.status === "fulfilled" ? summarizeRugCheck(rugRes.value) : null;
  if (rugRes.status !== "fulfilled") warnings.push("RugCheck fallback unavailable: " + rugRes.reason.message);

  let token = null;
  if (tokenRes.status === "fulfilled") {
    token = mapToken(tokenRes.value);
  } else {
    const reason = tokenRes.reason;
    if (reason instanceof CoinGeckoError && reason.status === 404) {
      warnings.push("CoinGecko has no market record for this mint yet. Onchain checks still ran; price and volume are unavailable.");
    } else {
      warnings.push("CoinGecko token lookup failed: " + reason.message);
    }
  }

  let chart = null;
  if (chartRes.status === "fulfilled") {
    const prices = samplePrices(chartRes.value, 72);
    chart = { prices };
  } else {
    warnings.push("CoinGecko price chart failed: " + chartRes.reason.message);
  }

  if (!token && tokenRes.status !== "fulfilled" && tokenRes.reason?.status === 404) {
    try {
      const simple = await getSimplePrice(mint);
      const row = simple?.[mint];
      if (row) {
        token = {
          id: null,
          symbol: "?",
          name: "Unindexed Solana token",
          image: null,
          description: "",
          categories: [],
          genesisDate: null,
          links: { homepage: null, twitter: null, telegram: null },
          market_data: {
            current_price: { usd: row.usd ?? null },
            market_cap: { usd: row.usd_market_cap ?? null },
            fully_diluted_valuation: { usd: null },
            total_volume: { usd: row.usd_24h_vol ?? null },
            price_change_percentage_24h: row.usd_24h_change ?? null,
            price_change_percentage_7d: null,
            price_change_percentage_30d: null,
            ath: { usd: null },
            ath_change_percentage: { usd: null },
            market_cap_rank: null
          }
        };
        warnings.push("Using CoinGecko simple-price fallback; full metadata is not indexed.");
      }
    } catch (error) {
      warnings.push("CoinGecko simple-price fallback failed: " + error.message);
    }
  }

  if (!mintData && !token) {
    const error = new Error("No usable data: the mint was not found on Solana and CoinGecko has no record.");
    error.status = 502;
    throw error;
  }

  const supplyUi = supplyData?.uiAmount ?? (mintData ? Number(mintData.supplyRaw) / 10 ** mintData.decimals : null);
  const largest = summarizeLargest(largestRaw, supplyUi);
  let holderRows = largest.rows;
  let top1Pct = largest.top1Pct;
  let top10Pct = largest.top10Pct;
  let holderSource = holderRows.length ? "Solana RPC" : "unavailable";

  if (top10Pct === null && rug?.top10Pct !== null && rug?.top10Pct !== undefined) {
    holderRows = rug.topHolders || [];
    top1Pct = rug.top1Pct;
    top10Pct = rug.top10Pct;
    holderSource = "RugCheck";
  }

  const holderSummary = { rows: holderRows, top1Pct, top10Pct, source: holderSource };

  const solana = {
    mint: mintData,
    supply: supplyData,
    slot: slotRes.status === "fulfilled" ? slotRes.value : null,
    largestAccounts: holderRows,
    top1Pct,
    top10Pct,
    holderSource
  };

  const risk = buildRisk({ token, chart, solana, largestAccounts: holderSummary, rug, warnings });

  const trace = [
    { step: "validate", status: "ok", detail: "Mint address passed base58 validation." },
    { step: "solana", status: mintData ? "ok" : "partial", detail: mintData ? "Parsed mint account, supply and slot read." : "Mint lookup failed; report uses partial data." },
    { step: "coingecko", status: token ? "ok" : "partial", detail: token ? "Market record and 7-day chart loaded." : "No CoinGecko market record; onchain-only context." },
    { step: "rugcheck", status: rug ? "ok" : "partial", detail: rug ? "Holder and liquidity fallback loaded." : "Holder fallback unavailable." },
    { step: "score", status: "ok", detail: `${risk.flags.length} risk flags; score ${risk.score}/100.` },
    { step: "memo", status: "ok", detail: "Markdown memo generated with source tags." }
  ];

  sources.push({
    label: "[CG] CoinGecko token record",
    url: token?.id ? `https://www.coingecko.com/en/coins/${token.id}` : sourceUrl(mint),
    fetchedAt: generatedAt
  });
  sources.push({
    label: "[CG] CoinGecko API market chart",
    url: `https://api.coingecko.com/api/v3/coins/solana/contract/${mint}/market_chart?vs_currency=usd&days=7`,
    fetchedAt: generatedAt
  });
  sources.push({
    label: "[SOL] Solscan token account",
    url: explorerUrl(mint),
    fetchedAt: generatedAt
  });
  sources.push({
    label: "[SOL] Solana JSON-RPC",
    url: hostOf(process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com"),
    fetchedAt: generatedAt
  });
  sources.push({
    label: "[RUG] RugCheck holder & liquidity report",
    url: `https://rugcheck.xyz/tokens/${mint}`,
    fetchedAt: generatedAt
  });

  const report = {
    mint,
    generatedAt,
    token,
    chart,
    solana,
    rug,
    risk,
    metrics: risk.metrics,
    trace,
    warnings,
    sources
  };
  report.memo = buildMemo(report);
  return report;
}
