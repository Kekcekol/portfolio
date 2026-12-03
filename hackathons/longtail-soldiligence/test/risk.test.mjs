import test from "node:test";
import assert from "node:assert/strict";
import { buildRisk } from "../agent/risk.mjs";
import { isValidMint } from "../agent/coingecko.mjs";

const cleanToken = {
  links: { homepage: ["https://example.com"], twitter_screen_name: "example" },
  market_data: {
    current_price: { usd: 1.25 },
    market_cap: { usd: 25_000_000 },
    fully_diluted_valuation: { usd: 25_000_000 },
    total_volume: { usd: 2_000_000 },
    price_change_percentage_24h: 2,
    price_change_percentage_7d: 5,
    price_change_percentage_30d: 10,
    ath: { usd: 2 },
    ath_change_percentage: { usd: -37.5 },
    market_cap_rank: 420
  }
};

const cleanSolana = {
  mint: { mintAuthority: null, freezeAuthority: null, decimals: 6 },
  supply: { uiAmount: 20_000_000 }
};

const cleanHolders = { top1Pct: 8, top10Pct: 22, source: "Solana RPC" };
const cleanRug = { liquidity: 2_000_000, totalHolders: 12_000, risks: [], rugged: false };

test("validates Solana mint addresses", () => {
  assert.equal(isValidMint("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"), true);
  assert.equal(isValidMint("not-a-mint"), false);
  assert.equal(isValidMint(""), false);
});

test("clean inputs produce a high score and no high flags", () => {
  const risk = buildRisk({
    token: cleanToken,
    chart: null,
    solana: cleanSolana,
    largestAccounts: cleanHolders,
    rug: cleanRug,
    warnings: []
  });
  assert.equal(risk.flags.some((flag) => flag.severity === "high"), false);
  assert.ok(risk.score >= 80);
  assert.equal(risk.grade, "A");
});

test("active mint authority is a high-severity flag", () => {
  const risk = buildRisk({
    token: cleanToken,
    chart: null,
    solana: { ...cleanSolana, mint: { ...cleanSolana.mint, mintAuthority: "Authority111" } },
    largestAccounts: cleanHolders,
    rug: cleanRug,
    warnings: []
  });
  const flag = risk.flags.find((item) => item.title.includes("Mint authority"));
  assert.ok(flag);
  assert.equal(flag.severity, "high");
  assert.ok(risk.score < 100);
});

test("thin liquidity and concentration lower the score", () => {
  const risk = buildRisk({
    token: { ...cleanToken, market_data: { ...cleanToken.market_data, total_volume: { usd: 5_000 } } },
    chart: null,
    solana: cleanSolana,
    largestAccounts: { top1Pct: 40, top10Pct: 78, source: "RugCheck" },
    rug: { liquidity: 20_000, totalHolders: 120, risks: [], rugged: false },
    warnings: []
  });
  assert.ok(risk.flags.some((flag) => flag.title.includes("Top-10")));
  assert.ok(risk.flags.some((flag) => flag.title.includes("liquidity")));
  assert.ok(risk.score < 50);
});

test("missing market record is flagged but does not crash", () => {
  const risk = buildRisk({
    token: null,
    chart: null,
    solana: cleanSolana,
    largestAccounts: cleanHolders,
    rug: cleanRug,
    warnings: ["CoinGecko 404"]
  });
  assert.ok(risk.flags.some((flag) => flag.title.includes("No CoinGecko")));
  assert.ok(risk.score < 100);
});
