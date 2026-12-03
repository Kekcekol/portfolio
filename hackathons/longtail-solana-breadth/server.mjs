import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { runBreadth } from "./agent/breadth.mjs";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const PUBLIC = join(ROOT, "public");
const PORT = Number(process.env.PORT || 4175);
const CACHE = new Map();
const TTL_MS = 5 * 60_000;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon"
};

function send(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  res.end(body);
}

async function staticFile(pathname, res) {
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

async function report() {
  const hit = CACHE.get("breadth");
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const value = await runBreadth();
  CACHE.set("breadth", { at: Date.now(), value });
  return value;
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

  if (url.pathname === "/api/breadth") {
    try {
      return send(res, 200, JSON.stringify(await report()), "application/json; charset=utf-8");
    } catch (error) {
      return send(res, error.status || 502, JSON.stringify({ error: error.message }), "application/json; charset=utf-8");
    }
  }

  if (url.pathname === "/api/memo") {
    try {
      const data = await report();
      res.writeHead(200, {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": 'attachment; filename="solana-breadth-memo.md"',
        "cache-control": "no-store"
      });
      return res.end(data.memo);
    } catch (error) {
      return send(res, error.status || 502, error.message);
    }
  }

  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Method not allowed");
  return staticFile(url.pathname, res);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Solana Breadth: http://127.0.0.1:${PORT}`);
  console.log(`CoinGecko: ${process.env.COINGECKO_API_KEY ? "key configured" : "public API (cached)"}`);
});
