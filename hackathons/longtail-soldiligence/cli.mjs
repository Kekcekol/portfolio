import { mkdir, writeFile } from "node:fs/promises";
import { runAgent } from "./agent/agent.mjs";

const mint = process.argv[2];
if (!mint) {
  console.error("Usage: node cli.mjs <solana-mint-address>");
  process.exit(1);
}

try {
  const report = await runAgent(mint);
  const symbol = (report.token?.symbol || "token").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12) || "TOKEN";
  await mkdir("out", { recursive: true });
  const file = `out/${symbol}-${mint.slice(0, 6)}-memo.md`;
  await writeFile(file, report.memo, "utf8");
  console.log(`Verdict: ${report.risk.grade} · ${report.risk.score}/100 — ${report.risk.verdict}`);
  console.log(`Memo: ${file}`);
  if (report.warnings.length) console.log(`Warnings: ${report.warnings.length} (see memo)`);
} catch (error) {
  console.error("Agent failed:", error.message);
  process.exit(1);
}
