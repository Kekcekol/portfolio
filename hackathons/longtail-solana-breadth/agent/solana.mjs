const DEFAULT_RPC = "https://api.mainnet-beta.solana.com";
let requestId = 0;

function endpoint() {
  return process.env.SOLANA_RPC_URL || DEFAULT_RPC;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class SolanaRpcError extends Error {
  constructor(message, code = 0, method = "") {
    super(message);
    this.name = "SolanaRpcError";
    this.code = code;
    this.method = method;
  }
}

async function rpcCall(method, params, attempt = 0) {
  const body = { jsonrpc: "2.0", id: ++requestId, method, params };
  let res;
  try {
    res = await fetch(endpoint(), {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": "solana-breadth-hackathon/1.0" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(18_000)
    });
  } catch (error) {
    if (attempt < 2) {
      await sleep(700 * (attempt + 1));
      return rpcCall(method, params, attempt + 1);
    }
    throw new SolanaRpcError(`Solana RPC network error: ${error.message}`, 0, method);
  }

  const text = await res.text();
  let payload;
  try { payload = text ? JSON.parse(text) : null; } catch { payload = null; }

  if (!res.ok || payload?.error) {
    const code = payload?.error?.code || res.status;
    const message = payload?.error?.message || `HTTP ${res.status}`;
    const retryable = code === 429 || code === -32005 || res.status >= 500;
    if (retryable && attempt < 2) {
      await sleep(900 * (attempt + 1));
      return rpcCall(method, params, attempt + 1);
    }
    throw new SolanaRpcError(`Solana RPC ${code}: ${message}`, code, method);
  }
  return payload.result;
}

export async function getPulse() {
  const warnings = [];
  const [slotRes, epochRes, supplyRes, samplesRes] = await Promise.allSettled([
    rpcCall("getSlot", [{ commitment: "confirmed" }]),
    rpcCall("getEpochInfo", [{ commitment: "confirmed" }]),
    rpcCall("getSupply", [{ commitment: "confirmed" }]),
    rpcCall("getRecentPerformanceSamples", [60])
  ]);

  const slot = slotRes.status === "fulfilled" ? slotRes.value : null;
  if (slotRes.status !== "fulfilled") warnings.push("Slot lookup failed: " + slotRes.reason.message);

  const epoch = epochRes.status === "fulfilled" ? epochRes.value : null;
  if (epochRes.status !== "fulfilled") warnings.push("Epoch lookup failed: " + epochRes.reason.message);

  let supply = null;
  if (supplyRes.status === "fulfilled") {
    const value = supplyRes.value?.value;
    const lamports = 1_000_000_000;
    supply = {
      total: value?.total ? Number(value.total) / lamports : null,
      circulating: value?.circulating ? Number(value.circulating) / lamports : null,
      nonCirculating: value?.nonCirculating ? Number(value.nonCirculating) / lamports : null
    };
  } else {
    warnings.push("Supply lookup failed: " + supplyRes.reason.message);
  }

  let tps = null;
  let avgTxPerSlot = null;
  let sampleCount = 0;
  if (samplesRes.status === "fulfilled" && Array.isArray(samplesRes.value)) {
    const samples = samplesRes.value;
    sampleCount = samples.length;
    const totalTx = samples.reduce((acc, row) => acc + (Number(row.numTransactions) || 0), 0);
    const totalSlots = samples.reduce((acc, row) => acc + (Number(row.numSlots) || 0), 0);
    const totalSecs = samples.reduce((acc, row) => acc + (Number(row.samplePeriodSecs) || 0), 0);
    tps = totalSecs ? totalTx / totalSecs : null;
    avgTxPerSlot = totalSlots ? totalTx / totalSlots : null;
  } else if (samplesRes.status !== "fulfilled") {
    warnings.push("Performance samples failed: " + samplesRes.reason.message);
  }

  return { slot, epoch, supply, tps, avgTxPerSlot, sampleCount, warnings };
}

export function explorerUrl() {
  return "https://solscan.io/";
}
