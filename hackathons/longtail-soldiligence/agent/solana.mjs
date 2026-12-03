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
      headers: { "content-type": "application/json", "user-agent": "soldiligence-hackathon/1.0" },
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
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }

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

export async function getSlot() {
  return rpcCall("getSlot", [{ commitment: "confirmed" }]);
}

export async function getMint(mint) {
  const result = await rpcCall("getAccountInfo", [mint, { encoding: "jsonParsed", commitment: "confirmed" }]);
  const value = result?.value;
  if (!value) throw new SolanaRpcError("Mint account not found", 0, "getAccountInfo");
  const info = value.data?.parsed?.info;
  if (!info) throw new SolanaRpcError("Account is not a parsed SPL mint", 0, "getAccountInfo");
  return {
    owner: value.owner,
    executable: value.executable,
    lamports: value.lamports,
    space: value.space,
    decimals: info.decimals,
    supplyRaw: info.supply,
    mintAuthority: info.mintAuthority || null,
    freezeAuthority: info.freezeAuthority || null,
    isInitialized: info.isInitialized
  };
}

export async function getSupply(mint) {
  const result = await rpcCall("getTokenSupply", [mint, { commitment: "confirmed" }]);
  const value = result?.value;
  if (!value) throw new SolanaRpcError("Token supply unavailable", 0, "getTokenSupply");
  return {
    amount: value.amount,
    decimals: value.decimals,
    uiAmount: value.uiAmount,
    uiAmountString: value.uiAmountString
  };
}

export async function getLargestAccounts(mint) {
  const result = await rpcCall("getTokenLargestAccounts", [mint, { commitment: "confirmed" }]);
  return (result?.value || []).map((row) => ({
    address: row.address,
    amount: row.amount,
    decimals: row.decimals,
    uiAmount: row.uiAmount,
    uiAmountString: row.uiAmountString
  }));
}

export function explorerUrl(mint) {
  return `https://solscan.io/token/${mint}`;
}
