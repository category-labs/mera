// JSON-RPC guard in front of the demo network's anvil node.
//
// Anvil exposes cheat methods (anvil_*, evm_*, hardhat_*) and unlocked-account
// signing/sending methods (eth_sendTransaction, eth_sendUnsignedTransaction,
// etc.) that let callers bypass signing or rewrite chain state. This server
// owns the public port instead: anvil binds to localhost inside the container,
// only an explicit allowlist of read-only JSON-RPC methods and
// eth_sendRawTransaction are forwarded, and everything else is refused. Funding
// happens through one guarded method, demo_fundAccount, whose policy lives here
// on the server. The guard also deploys the demo's stock contract at boot and
// reports its address through demo_market.
//
// The file runs directly under Node 26's type stripping, so it must stay
// within erasable TypeScript syntax; tsconfig.json enforces that. The .mts
// extension pins the module format to ESM: a plain .ts file's format depends
// on the nearest package.json, and the container copies this file without
// one.
import { spawn } from "node:child_process";
import http from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { DEMO_STOCK_CREATION_BYTECODE } from "./demoStock.mts";

const PORT = Number(process.env.PORT ?? 8545);
const ANVIL_URL = "http://127.0.0.1:8546";
// Explicit allowlist of read-only JSON-RPC methods plus eth_sendRawTransaction.
// Everything else (including anvil cheat methods and unlocked-account methods
// such as eth_sendTransaction, eth_sendTransactionSync, and
// eth_sendUnsignedTransaction) is refused by default; the demo signs locally
// and broadcasts raw transactions.
const ALLOWED_METHODS = new Set([
  "eth_blobBaseFee",
  "eth_blockNumber",
  "eth_call",
  "eth_chainId",
  "eth_estimateGas",
  "eth_feeHistory",
  "eth_gasPrice",
  "eth_getBalance",
  "eth_getBlockByHash",
  "eth_getBlockByNumber",
  "eth_getBlockReceipts",
  "eth_getBlockTransactionCountByHash",
  "eth_getBlockTransactionCountByNumber",
  "eth_getCode",
  "eth_getLogs",
  "eth_getStorageAt",
  "eth_getTransactionByBlockHashAndIndex",
  "eth_getTransactionByBlockNumberAndIndex",
  "eth_getTransactionByHash",
  "eth_getTransactionCount",
  "eth_getTransactionReceipt",
  "eth_maxPriorityFeePerGas",
  "eth_sendRawTransaction",
  "eth_syncing",
  "net_version",
  "web3_clientVersion",
]);
// Funding policy: balances below the threshold are raised by the top-up,
// which reads as the $10,000 a paper-trading account opens with; the
// threshold keeps a funded account from being credited twice. The app asks
// at connect and through an explicit button, never on balance reads.
const MIN_BALANCE_WEI = 100n * 10n ** 18n;
const TOP_UP_WEI = 10_000n * 10n ** 18n;
// Payout reserve seeded into the stock contract at boot; orders of magnitude
// more than funded accounts can win from it.
const MARKET_LIQUIDITY_WEI = 10n ** 27n;
// Large enough for any raw transaction the demo produces; requests beyond
// this are rejected with 413.
const MAX_BODY_BYTES = 128 * 1024;
const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/u;

// Anvil runs as a child on localhost, so the cheat methods are reachable
// only from this process. The guard exits when anvil dies and the platform
// restarts the container, which is the network's designed recovery path.
// Interval mining mines one block a second holding every transaction sent
// since the last, so a transaction waits up to a second to mine. Block
// timestamps count whole seconds and anvil makes each one later than its
// parent's, so mining a block per transaction (mixed mining) would move the
// head a second ahead of the wall clock on each trade, and the stock
// contract's fills, priced at the head's timestamp, would drift from the
// demo's chart, priced at the wall clock.
// That pace also means anvil, which by default keeps every block and a state
// snapshot per block in memory, grows without bound and gets killed by the
// platform's memory cap within a day. The pruning flags cap it: keep only the
// latest state and the last 256 blocks with transactions. Nothing reads
// further back; the demo's oldest lookup is a receipt polled seconds after
// the send.
const anvil = spawn(
  "anvil",
  [
    "--network",
    "monad",
    "--host",
    "127.0.0.1",
    "--port",
    "8546",
    "--block-time",
    "1",
    "--prune-history",
    "--transaction-block-keeper",
    "256",
  ],
  { stdio: ["ignore", "inherit", "inherit"] }
);
anvil.on("exit", (code) => {
  console.error(`anvil exited with code ${code}`);
  process.exit(1);
});

// Stop anvil and exit on the platform's stop signals. As PID 1 in the
// container the process has no default signal dispositions, so without
// these handlers a stop would hang until the force-kill timeout. Killing
// anvil also covers local runs, where it would otherwise outlive the guard
// and keep its port.
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    anvil.kill(signal);
    process.exit(0);
  });
}

async function anvilRequest(
  method: string,
  params: unknown[]
): Promise<unknown> {
  const response = await fetch(ANVIL_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const body = (await response.json()) as {
    result?: unknown;
    error?: { message?: string };
  };
  if (body.error) {
    throw new Error(body.error.message ?? `anvil refused ${method}`);
  }
  return body.result;
}

async function anvilQuantity(
  method: string,
  params: unknown[]
): Promise<bigint> {
  const result = await anvilRequest(method, params);
  if (typeof result !== "string") {
    throw new Error(`${method} returned a non-string result`);
  }
  return BigInt(result);
}

const toHexQuantity = (value: bigint): string => `0x${value.toString(16)}`;

async function poll<T>(
  attempt: () => Promise<T | undefined>,
  timeoutMessage: string
): Promise<T> {
  for (let count = 0; count < 100; count += 1) {
    // biome-ignore lint/performance/noAwaitInLoops: polling; each probe follows the previous attempt and a 100 ms pause.
    const value = await attempt();
    if (value !== undefined) {
      return value;
    }
    await delay(100);
  }
  throw new Error(timeoutMessage);
}

// Raises `address`'s balance to current + TOP_UP_WEI when it sits below the
// threshold, and is a no-op otherwise, so callers can invoke it
// idempotently. Adding to the current balance (anvil_setBalance is absolute)
// preserves amounts received while the account was below the threshold.
// Returns the resulting balance as a hex quantity.
async function fundAccount(address: string): Promise<string> {
  const balance = await anvilQuantity("eth_getBalance", [address, "latest"]);
  if (balance < MIN_BALANCE_WEI) {
    const funded = toHexQuantity(balance + TOP_UP_WEI);
    await anvilRequest("anvil_setBalance", [address, funded]);
    return funded;
  }
  return toHexQuantity(balance);
}

// The demo's stock market, deployed fresh on every boot because anvil's
// state lives in memory only. Set before the server starts listening.
let marketAddress = "";

/**
 * Deploys the stock contract from anvil's first unlocked dev account and
 * seeds its payout reserve. Using eth_sendTransaction here does not
 * contradict refusing it for external callers: anvil is reachable only from
 * this process.
 */
async function deployMarket(): Promise<string> {
  const accounts = await anvilRequest("eth_accounts", []);
  const deployer = Array.isArray(accounts) ? accounts[0] : undefined;
  if (typeof deployer !== "string") {
    throw new Error("anvil returned no unlocked accounts");
  }
  const hash = await anvilRequest("eth_sendTransaction", [
    { from: deployer, data: DEMO_STOCK_CREATION_BYTECODE },
  ]);
  // The deploy mines in the next interval block, up to a second after the
  // send, so poll for the receipt instead of reading it once.
  const address = await poll(async () => {
    const receipt = (await anvilRequest("eth_getTransactionReceipt", [
      hash,
    ])) as { contractAddress?: unknown } | null;
    return typeof receipt?.contractAddress === "string"
      ? receipt.contractAddress
      : undefined;
  }, "the deploy receipt reports no contract address");
  await anvilRequest("anvil_setBalance", [
    address,
    toHexQuantity(MARKET_LIQUIDITY_WEI),
  ]);
  return address;
}

// Permissive CORS on every response, since the demo calls the network
// directly from the browser.
const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type",
};

// A JSON-RPC id is a string, a number, or null; anything else a caller
// sends is replaced with null rather than echoed back.
function rpcId(id: unknown): string | number | null {
  return typeof id === "string" || typeof id === "number" ? id : null;
}

function rpcError(id: unknown, code: number, message: string): string {
  return JSON.stringify({
    jsonrpc: "2.0",
    id: rpcId(id),
    error: { code, message },
  });
}

function rpcResult(id: unknown, result: unknown): string {
  return JSON.stringify({ jsonrpc: "2.0", id: rpcId(id), result });
}

function respond(
  response: http.ServerResponse,
  status: number,
  body: string | Buffer
): void {
  response.writeHead(status, {
    "content-type": "application/json",
    ...CORS_HEADERS,
  });
  response.end(body);
}

async function respondToFundAccount(
  response: http.ServerResponse,
  id: unknown,
  params: unknown
): Promise<void> {
  const address = Array.isArray(params) ? params[0] : undefined;
  if (typeof address !== "string" || !ADDRESS_PATTERN.test(address)) {
    respond(
      response,
      200,
      rpcError(id, -32_602, "params must be a single 0x-prefixed address.")
    );
    return;
  }
  try {
    respond(response, 200, rpcResult(id, await fundAccount(address)));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    respond(response, 200, rpcError(id, -32_603, `Funding failed: ${message}`));
  }
}

async function handle(
  request: http.IncomingMessage,
  response: http.ServerResponse
): Promise<void> {
  if (request.method === "OPTIONS") {
    // A preflight response carries no body, so 204 with the CORS headers
    // alone.
    response.writeHead(204, CORS_HEADERS);
    response.end();
    return;
  }
  if (request.method !== "POST") {
    respond(response, 405, rpcError(null, -32_600, "Only POST is supported."));
    return;
  }

  const chunks: Buffer[] = [];
  let received = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    received += chunk.length;
    if (received > MAX_BODY_BYTES) {
      respond(
        response,
        413,
        rpcError(null, -32_600, "The request body is too large.")
      );
      // Responding does not stop the caller from streaming the rest of the
      // declared body into the open connection; drop the connection too.
      request.destroy();
      return;
    }
    chunks.push(chunk);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    respond(
      response,
      400,
      rpcError(null, -32_700, "The request body is not valid JSON.")
    );
    return;
  }
  if (Array.isArray(payload)) {
    respond(
      response,
      400,
      rpcError(null, -32_600, "Batch requests are not supported.")
    );
    return;
  }
  const { id, method, params } = (payload ?? {}) as {
    id?: unknown;
    method?: unknown;
    params?: unknown;
  };
  if (typeof method !== "string") {
    respond(response, 400, rpcError(id, -32_600, "The request has no method."));
    return;
  }

  if (method === "demo_market") {
    respond(response, 200, rpcResult(id, { address: marketAddress }));
    return;
  }

  if (method === "demo_fundAccount") {
    await respondToFundAccount(response, id, params);
    return;
  }

  if (!ALLOWED_METHODS.has(method)) {
    respond(
      response,
      200,
      rpcError(id, -32_601, `The demo network does not expose ${method}.`)
    );
    return;
  }

  try {
    const upstream = await fetch(ANVIL_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    respond(
      response,
      upstream.status,
      Buffer.from(await upstream.arrayBuffer())
    );
  } catch {
    respond(
      response,
      502,
      rpcError(id, -32_603, "The network node is not responding.")
    );
  }
}

// Serve only once anvil answers, so the platform's routing never sees a
// listening guard with a dead node behind it during boot.
try {
  await poll(async () => {
    try {
      await anvilRequest("eth_chainId", []);
      return true;
    } catch {}
  }, "anvil did not become ready");
  marketAddress = await deployMarket();
} catch (error) {
  // Exit rather than serve without a market; the platform restarts the
  // container, matching the recovery path for a dead anvil. Killing anvil
  // matters for local runs, where it would otherwise outlive the guard and
  // keep its port.
  console.error(`startup failed: ${String(error)}`);
  anvil.kill("SIGTERM");
  process.exit(1);
}

http
  .createServer((request, response) => {
    handle(request, response).catch(() => {
      if (response.writableEnded) {
        return;
      }
      if (response.headersSent) {
        response.end();
        return;
      }
      respond(response, 500, rpcError(null, -32_603, "Internal error."));
    });
  })
  .listen(PORT, "0.0.0.0", () => {
    console.log(`guard listening on ${PORT}, anvil on ${ANVIL_URL}`);
  });
