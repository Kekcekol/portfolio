import test from "node:test";
import assert from "node:assert/strict";
import { buildMemo, BASKET } from "../agent/breadth.mjs";

const report = {
  generatedAt: "2026-12-03T00:00:00.000Z",
  summary: {
    count: 20,
    totalMcap: 44_000_000_000,
    totalVolume: 3_000_000_000,
    breadth: 25,
    breadthLabel: "Narrow",
    positive: 5,
    negative: 15,
    median7d: -4.39,
    median24h: -2,
    median30d: -20,
    weighted7d: -4.36,
    dispersion: 43.1,
    sol: { symbol: "SOL", price: 68.32, change7d: -4.52 }
  },
  topGainers: [{ symbol: "DRIFT", change7d: 5.93, price: 0.01, marketCap: 7_000_000 }],
  laggards: [{ symbol: "HONEY", change7d: -37.18, price: 0.0001, marketCap: 2_000_000 }],
  buckets: [{ key: "large", count: 1, median7d: -4.52, marketCap: 40_000_000_000 }],
  pulse: { slot: 1, epoch: { epoch: 1, slotIndex: 1, slotsInEpoch: 100 }, tps: 2400, sampleCount: 60, supply: { circulating: 592_000_000 } },
  warnings: [],
  tokens: [{ symbol: "SOL", price: 68.32, change24h: -5, change7d: -4.52, change30d: -26, marketCap: 40_000_000_000 }]
};

test("basket has 20 unique token ids", () => {
  assert.equal(BASKET.length, 20);
  assert.equal(new Set(BASKET.map((item) => item.id)).size, 20);
});

test("memo includes breadth, sources and attribution", () => {
  const memo = buildMemo(report);
  assert.match(memo, /# Solana Breadth/);
  assert.match(memo, /Breadth: Narrow/);
  assert.match(memo, /\[CG\]/);
  assert.match(memo, /\[SOL\]/);
  assert.match(memo, /Data by CoinGecko API/);
});
