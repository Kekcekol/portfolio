import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { runAgent } from "./agent/agent.mjs";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const PUBLIC = join(ROOT, "public");
const PORT = Number(process.env.PORT || 4174);
const REPORT_CACHE = new Map();
const REPORT_TTL_MS = 60_000;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".md": "text/markdown; charset=utf-8"
};

function send(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  res.end(body);
}

async function serveStatic(pathname, res) {
  const clean = normalize(decodeURIComponent(pathname)).replace(/^([.][.][/\\])+/, "");
  let file = join(PUBLIC, clean === "/" ? "index.html" : clean);
  try {
    const info = await stat(file);
    if (info.isDirectory()) file = join(file, "index.html");
    const body = await readFile(file);
    send(res, 200, body, TYPES[extname(file)] || "application/octet-stream");
  } catch {
    send(res, 404, "Not found");
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
  if (url.pathname === "/api/health") {
    return send(res, 200, JSON.stringify({
      ok: true,
      coingecko: process.env.COINGECKO_API_KEY ? (process.env.COINGECKO_API_PLAN || "demo") : "public",
      solana: process.env.SOLANA_RPC_URL ? "custom" : "public",
      now: new Date().toISOString()
    }), "application/json; charset=utf-8");
  }

  if (url.pathname === "/api/analyze") {
    const mint = url.searchParams.get("mint") || "";
    const cached = REPORT_CACHE.get(mint);
    if (cached && Date.now() - cached.at < REPORT_TTL_MS) {
      return send(res, 200, JSON.stringify(cached.value), "application/json; charset=utf-8");
    }
    try {
      const report = await runAgent(mint);
      REPORT_CACHE.set(mint, { at: Date.now(), value: report });
      return send(res, 200, JSON.stringify(report), "application/json; charset=utf-8");
    } catch (error) {
      const status = error.status || 502;
      return send(res, status, JSON.stringify({ error: error.message }), "application/json; charset=utf-8");
    }
  }

  if (url.pathname === "/api/memo") {
    const mint = url.searchParams.get("mint") || "";
    try {
      const report = await runAgent(mint);
      res.writeHead(200, {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": `attachment; filename="${mint.slice(0, 8)}-memo.md"`,
        "cache-control": "no-store"
      });
      return res.end(report.memo);
    } catch (error) {
      return send(res, error.status || 502, error.message);
    }
  }

  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Method not allowed");
  return serveStatic(url.pathname, res);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`SolDiligence: http://127.0.0.1:${PORT}`);
  console.log(`CoinGecko: ${process.env.COINGECKO_API_KEY ? "key configured" : "public API (cached)"}`);
  console.log(`Solana RPC: ${process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com"}`);
});
