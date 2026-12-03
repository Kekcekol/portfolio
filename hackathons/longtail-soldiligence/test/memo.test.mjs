import test from "node:test";
import assert from "node:assert/strict";
import { buildMemo } from "../agent/memo.mjs";

const report = {
  mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  generatedAt: "2026-12-03T00:00:00.000Z",
  token: { symbol: "usdc", name: "USD Coin" },
  risk: {
    grade: "B",
    score: 70,
    verdict: "Moderate risk",
    flags: [{ severity: "medium", title: "Freeze authority is still active", detail: "Test detail.", source: "Solana RPC" }],
    positives: [{ title: "Mint authority revoked", detail: "Test positive.", source: "Solana RPC" }]
  },
  metrics: {
    priceUsd: 1,
    marketCap: 1000000,
    fdv: 1000000,
    volume24h: 50000,
    change24h: 1,
    change7d: -2,
    change30d: 3,
    rank: 100,
    supplyUi: 1000000,
    decimals: 6,
    mintAuthority: null,
    freezeAuthority: "Freeze111",
    top10Pct: 42,
    top1Pct: 12,
    holderSource: "RugCheck",
    liquidity: 250000,
    totalHolders: 5000
  },
  solana: { slot: 123 },
  sources: [
    { label: "[CG] CoinGecko token record", url: "https://www.coingecko.com/", fetchedAt: "2026-12-03T00:00:00.000Z" },
    { label: "[SOL] Solscan token account", url: "https://solscan.io/", fetchedAt: "2026-12-03T00:00:00.000Z" },
    { label: "[RUG] RugCheck holder & liquidity report", url: "https://rugcheck.xyz/", fetchedAt: "2026-12-03T00:00:00.000Z" }
  ],
  warnings: ["Top-holder query failed"]
};

test("memo contains source tags and the verdict", () => {
  const memo = buildMemo(report);
  assert.match(memo, /# USDC — token due-diligence memo/);
  assert.match(memo, /\[CG\]/);
  assert.match(memo, /\[SOL\]/);
  assert.match(memo, /\[RUG\]/);
  assert.match(memo, /Moderate risk/);
  assert.match(memo, /Data by CoinGecko API/);
});

test("memo includes the risk flag and the data warning", () => {
  const memo = buildMemo(report);
  assert.match(memo, /Freeze authority is still active/);
  assert.match(memo, /Data warnings/);
  assert.match(memo, /Top-holder query failed/);
});
