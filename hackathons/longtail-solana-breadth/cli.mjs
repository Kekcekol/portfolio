import { mkdir, writeFile } from "node:fs/promises";
import { runBreadth } from "./agent/breadth.mjs";

try {
  const report = await runBreadth();
  await mkdir("out", { recursive: true });
  const file = `out/solana-breadth-${report.generatedAt.slice(0, 10)}.md`;
  await writeFile(file, report.memo, "utf8");
  console.log(`Breadth: ${report.summary.breadth === null ? "n/a" : report.summary.breadth.toFixed(1) + "%"} (${report.summary.breadthLabel})`);
  console.log(`Memo: ${file}`);
  if (report.warnings.length) console.log(`Warnings: ${report.warnings.length}`);
} catch (error) {
  console.error("Breadth failed:", error.message);
  process.exit(1);
}
