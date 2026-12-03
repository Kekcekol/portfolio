function usd(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "n/a";
  if (value >= 1_000_000_000) return "$" + (value / 1_000_000_000).toFixed(2) + "B";
  if (value >= 1_000_000) return "$" + (value / 1_000_000).toFixed(2) + "M";
  if (value >= 1_000) return "$" + (value / 1_000).toFixed(1) + "K";
  if (value >= 1) return "$" + value.toFixed(2);
  return "$" + value.toFixed(6);
}

function pct(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "n/a";
  return (value >= 0 ? "+" : "") + value.toFixed(2) + "%";
}

function compact(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "n/a";
  if (value >= 1_000_000_000) return (value / 1_000_000_000).toFixed(2) + "B";
  if (value >= 1_000_000) return (value / 1_000_000).toFixed(2) + "M";
  if (value >= 1_000) return (value / 1_000).toFixed(1) + "K";
  return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function short(address) {
  if (!address) return "none";
  return address.slice(0, 6) + "..." + address.slice(-4);
}

export function buildMemo(report) {
  const { token, risk, metrics, solana, sources, warnings, generatedAt, mint } = report;
  const symbol = token?.symbol?.toUpperCase() || "UNKNOWN";
  const name = token?.name || "Unindexed Solana token";
  const lines = [];

  lines.push(`# ${symbol} — token due-diligence memo`);
  lines.push("");
  lines.push(`Generated ${generatedAt} by SolDiligence. Mint: \`${mint}\``);
  lines.push("");
  lines.push(`## Verdict: ${risk.grade} · ${risk.score}/100`);
  lines.push("");
  lines.push(`**${risk.verdict}.** This score is a heuristic summary of the data below, not investment advice. It does not predict price and it cannot verify team intent, vesting, or off-chain promises.`);
  lines.push("");
  lines.push("## Snapshot");
  lines.push("");
  lines.push("| Metric | Value | Source |");
  lines.push("|---|---:|---|");
  lines.push(`| Price | ${usd(metrics.priceUsd)} | [CG] |`);
  lines.push(`| Market cap | ${usd(metrics.marketCap)} | [CG] |`);
  lines.push(`| FDV | ${usd(metrics.fdv)} | [CG] |`);
  lines.push(`| 24h volume | ${usd(metrics.volume24h)} | [CG] |`);
  lines.push(`| 24h / 7d / 30d change | ${pct(metrics.change24h)} / ${pct(metrics.change7d)} / ${pct(metrics.change30d)} | [CG] |`);
  lines.push(`| Market-cap rank | ${metrics.rank ? "#" + metrics.rank : "n/a"} | [CG] |`);
  lines.push(`| Supply | ${compact(metrics.supplyUi)} ${symbol} | [SOL] |`);
  lines.push(`| Decimals | ${metrics.decimals ?? "n/a"} | [SOL] |`);
  lines.push(`| Mint authority | ${metrics.mintAuthority ? short(metrics.mintAuthority) : "revoked"} | [SOL] |`);
  lines.push(`| Freeze authority | ${metrics.freezeAuthority ? short(metrics.freezeAuthority) : "revoked"} | [SOL] |`);
  lines.push(`| Top-10 account share | ${metrics.top10Pct === null ? "unavailable" : metrics.top10Pct.toFixed(1) + "%"} | [${metrics.holderSource === "RugCheck" ? "RUG" : "SOL"}] |`);
  lines.push(`| Onchain liquidity | ${usd(metrics.liquidity)} | [RUG] |`);
  lines.push(`| Holders on record | ${metrics.totalHolders === null ? "n/a" : metrics.totalHolders.toLocaleString("en-US")} | [RUG] |`);
  lines.push("");
  lines.push("## Risk flags");
  lines.push("");
  if (risk.flags.length === 0) {
    lines.push("- No material flags were triggered by the current rule set. This is not proof of safety.");
  } else {
    for (const f of risk.flags) {
      lines.push(`- **${f.severity.toUpperCase()} — ${f.title}.** ${f.detail} _(${f.source})_`);
    }
  }
  lines.push("");
  lines.push("## What looks healthy");
  lines.push("");
  if (risk.positives.length === 0) {
    lines.push("- No positive checks passed with the available data.");
  } else {
    for (const p of risk.positives) {
      lines.push(`- **${p.title}.** ${p.detail} _(${p.source})_`);
    }
  }
  lines.push("");
  lines.push("## What to check next");
  lines.push("");
  const next = [];
  if (metrics.mintAuthority) next.push("Find out who controls the mint authority and whether there is a credible revocation plan.");
  if (metrics.freezeAuthority) next.push("Confirm who controls the freeze authority and under what policy it can be used.");
  if (metrics.top10Pct === null) next.push("Re-run with a dedicated Solana RPC to get the top-10 concentration check.");
  if (metrics.top10Pct !== null && metrics.top10Pct >= 50) next.push("Label the largest accounts: are they pools, exchanges, lockers, or team wallets?");
  if (metrics.volume24h !== null && metrics.volume24h < 50_000) next.push("Check pool depth and slippage for the position size you are considering.");
  if (metrics.change7d !== null && metrics.change7d < -30) next.push("Read the project's recent announcements and onchain pool activity before averaging down.");
  if (!token) next.push("Verify the mint against the project's official channels; CoinGecko has no market record for it yet.");
  if (next.length === 0) next.push("Verify the contract address, official links, and token unlock schedule before acting.");
  for (const item of next) lines.push(`- ${item}`);
  lines.push("");
  lines.push("## Sources");
  lines.push("");
  for (const s of sources) lines.push(`- [${s.label}](${s.url}) — fetched ${s.fetchedAt}`);
  lines.push("");
  lines.push("## Method & limits");
  lines.push("");
  lines.push("- [CG] = CoinGecko API: contract lookup, market data and 7-day hourly chart.");
  lines.push("- [SOL] = Solana JSON-RPC: parsed mint account and token supply.");
  lines.push("- [RUG] = RugCheck fallback: top-holder list, total holders and reported market liquidity when the RPC holder query is rate-limited. RugCheck is an independent indexer, not a CoinGecko product.");
  lines.push("- The top-10 share is a raw account concentration metric. It can include pools, exchanges and locked addresses; it is not a unique-holder count.");
  lines.push("- The score is a deterministic rule set. It is intentionally conservative and does not replace contract review, team diligence or legal advice.");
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
