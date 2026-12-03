function num(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function pct(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function firstLink(links, key) {
  const value = links?.[key];
  if (Array.isArray(value)) return value.find(Boolean) || null;
  return value || null;
}

function usdShort(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "n/a";
  if (value >= 1_000_000) return "$" + (value / 1_000_000).toFixed(1) + "M";
  if (value >= 1_000) return "$" + (value / 1_000).toFixed(1) + "K";
  return "$" + value.toFixed(0);
}

export function buildRisk({ token, chart, solana, largestAccounts, rug, warnings }) {
  const md = token?.market_data || {};
  const price = num(md.current_price?.usd);
  const marketCap = num(md.market_cap?.usd);
  const fdv = num(md.fully_diluted_valuation?.usd);
  const volume24h = num(md.total_volume?.usd);
  const change24h = pct(md.price_change_percentage_24h);
  const change7d = pct(md.price_change_percentage_7d);
  const change30d = pct(md.price_change_percentage_30d);
  const athChange = pct(md.ath_change_percentage?.usd);
  const rank = num(md.market_cap_rank);
  const supplyUi = num(solana?.supply?.uiAmount) ?? (solana?.mint?.supplyRaw ? Number(solana.mint.supplyRaw) / 10 ** (solana?.mint?.decimals || 0) : null);
  const top1Pct = largestAccounts?.top1Pct ?? null;
  const top10Pct = largestAccounts?.top10Pct ?? null;
  const holderSource = largestAccounts?.source && largestAccounts.source !== "unavailable" ? largestAccounts.source : "Solana RPC";
  const liquidity = num(rug?.liquidity);
  const totalHolders = num(rug?.totalHolders);
  const volumeToMcap = marketCap && volume24h ? (volume24h / marketCap) * 100 : null;
  const hasWebsite = Boolean(firstLink(token?.links, "homepage"));
  const hasTwitter = Boolean(token?.links?.twitter_screen_name);
  const flags = [];
  const positives = [];

  function flag(severity, title, detail, source) {
    flags.push({ severity, title, detail, source });
  }
  function positive(title, detail, source) {
    positives.push({ title, detail, source });
  }

  if (!token) {
    flag("high", "No CoinGecko market record", "The mint is not indexed on CoinGecko, so price, market cap and liquidity context are unavailable. Treat this as incomplete information, not a clean bill of health.", "CoinGecko");
  }

  if (solana?.mint?.mintAuthority) {
    flag("high", "Mint authority is still active", "The mint authority can create more supply. This is normal for some launch designs, but it is a centralization and dilution risk until revoked.", "Solana RPC");
  } else if (solana?.mint) {
    positive("Mint authority revoked", "No account can mint additional supply.", "Solana RPC");
  }

  if (solana?.mint?.freezeAuthority) {
    flag("medium", "Freeze authority is still active", "The freeze authority can freeze token accounts. Confirm who controls it and whether that matches the project's disclosures.", "Solana RPC");
  } else if (solana?.mint) {
    positive("Freeze authority revoked", "No account can freeze token holders.", "Solana RPC");
  }

  if (top10Pct !== null) {
    if (top10Pct >= 70) {
      flag("high", "Top-10 accounts hold " + top10Pct.toFixed(1) + "% of supply", "High concentration can amplify sell pressure and price impact. Note that exchange and pool accounts may appear in this list; verify the addresses before drawing conclusions.", holderSource);
    } else if (top10Pct >= 50) {
      flag("medium", "Top-10 accounts hold " + top10Pct.toFixed(1) + "% of supply", "Concentration is elevated. Check whether the largest accounts are locked, vested, or controlled by the team.", holderSource);
    } else if (top10Pct < 30) {
      positive("Top-10 concentration is " + top10Pct.toFixed(1) + "%", "The largest token accounts do not dominate supply, based on the available top-holder list.", holderSource);
    }
  } else {
    flag("info", "Holder concentration unavailable", "Neither the Solana RPC nor the RugCheck fallback returned a usable top-holder list. Run the agent with a dedicated SOLANA_RPC_URL for this check.", "data sources");
  }

  if (liquidity !== null) {
    if (liquidity < 50_000) {
      flag("high", "Onchain market liquidity is under $50k", "Thin liquidity makes exits expensive and can amplify price impact. This figure is the protocol-reported market liquidity, not a guarantee of depth at every price.", "RugCheck");
    } else if (liquidity < 250_000) {
      flag("medium", "Onchain market liquidity is under $250k", "Liquidity is still limited. Check pool depth and slippage for your position size.", "RugCheck");
    } else if (liquidity > 1_000_000) {
      positive("Onchain market liquidity is " + usdShort(liquidity), "The reported market liquidity is above $1M across tracked pools.", "RugCheck");
    }
  }

  if (totalHolders !== null && totalHolders < 500) {
    flag("medium", "Only " + totalHolders + " holders on record", "A small holder base can be fragile and easier to concentrate. Verify whether the token is new or simply not widely distributed.", "RugCheck");
  } else if (totalHolders !== null && totalHolders > 5_000) {
    positive("Holder base is " + totalHolders.toLocaleString("en-US"), "The token has a broad holder base according to RugCheck's indexed data.", "RugCheck");
  }

  if (rug?.rugged) {
    flag("high", "RugCheck marks this token as rugged", "RugCheck's indexed report includes a rugged flag. Treat this as a serious warning until you can independently verify the current state.", "RugCheck");
  }

  if (Array.isArray(rug?.risks)) {
    for (const item of rug.risks) {
      if (!item || !item.name) continue;
      const level = String(item.level || "").toLowerCase();
      const severity = level === "danger" ? "high" : level === "warn" ? "medium" : "low";
      flag(severity, item.name, item.description || "RugCheck reported this risk for the token.", "RugCheck");
    }
  }

  if (volume24h !== null && volume24h < 10_000) {
    flag("high", "24h volume is under $10k", "Thin trading makes it hard to exit without moving the price, and can make reported prices unreliable.", "CoinGecko");
  } else if (volume24h !== null && volume24h < 50_000) {
    flag("medium", "24h volume is under $50k", "Liquidity is still thin. Size positions accordingly and check the order book or pool depth.", "CoinGecko");
  } else if (volume24h !== null && volumeToMcap !== null && volumeToMcap > 5) {
    positive("24h volume is " + volumeToMcap.toFixed(1) + "% of market cap", "Trading activity is meaningful relative to the reported market cap.", "CoinGecko");
  }

  if (marketCap !== null && marketCap < 250_000) {
    flag("high", "Market cap is under $250k", "Micro-cap tokens can move violently and are easier to manipulate. Treat price data as fragile.", "CoinGecko");
  } else if (marketCap !== null && marketCap < 1_000_000) {
    flag("medium", "Market cap is under $1M", "The token is still in micro-cap territory. Expect high volatility and limited exit liquidity.", "CoinGecko");
  }

  if (change7d !== null && change7d < -50) {
    flag("high", "Price is down " + Math.abs(change7d).toFixed(1) + "% over 7 days", "A drawdown this large can signal a broken narrative, a liquidity event, or a broader risk-off move. Check the news and pool activity.", "CoinGecko");
  } else if (change7d !== null && change7d < -30) {
    flag("medium", "Price is down " + Math.abs(change7d).toFixed(1) + "% over 7 days", "Momentum is negative. Confirm whether the move is token-specific or market-wide.", "CoinGecko");
  } else if (change7d !== null && change7d > 15) {
    positive("Price is up " + change7d.toFixed(1) + "% over 7 days", "Short-term momentum is positive. It is not a substitute for checking liquidity and unlocks.", "CoinGecko");
  }

  if (!hasWebsite && !hasTwitter) {
    flag("low", "No website or X profile in the CoinGecko record", "The project has little public footprint in the metadata. Verify the official links before interacting.", "CoinGecko");
  }

  if (token && rank !== null && rank <= 500) {
    positive("Market-cap rank #" + rank, "The asset is within CoinGecko's top 500 by market cap.", "CoinGecko");
  }

  let score = 100;
  for (const f of flags) {
    if (f.severity === "high") score -= 20;
    else if (f.severity === "medium") score -= 10;
    else if (f.severity === "low") score -= 4;
  }
  score = Math.max(0, Math.min(100, Math.round(score)));

  let grade;
  let verdict;
  if (score >= 80) {
    grade = "A";
    verdict = "Few red flags in the available data";
  } else if (score >= 65) {
    grade = "B";
    verdict = "Moderate risk — verify the open questions";
  } else if (score >= 45) {
    grade = "C";
    verdict = "High risk — multiple material flags";
  } else {
    grade = "D";
    verdict = "Very high risk or incomplete data";
  }

  const metrics = {
    priceUsd: price,
    marketCap,
    fdv,
    volume24h,
    volumeToMcap,
    change24h,
    change7d,
    change30d,
    athChange,
    rank,
    supplyUi,
    decimals: solana?.mint?.decimals ?? solana?.supply?.decimals ?? null,
    mintAuthority: solana?.mint?.mintAuthority ?? null,
    freezeAuthority: solana?.mint?.freezeAuthority ?? null,
    top1Pct,
    top10Pct,
    holdersAvailable: top10Pct !== null,
    holderSource,
    liquidity,
    totalHolders
  };

  return { score, grade, verdict, flags, positives, metrics };
}
