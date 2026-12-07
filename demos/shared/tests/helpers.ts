import type { BrowserContext, CDPSession, Page } from "@playwright/test";
import { UNIT } from "../src/market";
import { DEMO_RPC_URL } from "../src/network";

const MOCK_ACCOUNT_ADDRESS = "0x2222222222222222222222222222222222222222";
const MOCK_MARKET_ADDRESS = "0x1111111111111111111111111111111111111111";
const MOCK_FUNDED_CASH = 10_000n * UNIT;
const MOCK_TRANSACTION_HASH = `0x${"12".repeat(32)}`;
const BLOCK_HASH = `0x${"34".repeat(32)}`;
const ZERO_HASH = `0x${"00".repeat(32)}`;
const LOGS_BLOOM = `0x${"00".repeat(256)}`;
const TRANSFER_TOPIC =
  "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

const MOCK_BLOCK = {
  baseFeePerGas: "0x3b9aca00",
  difficulty: "0x0",
  extraData: "0x",
  gasLimit: "0x1c9c380",
  gasUsed: "0x0",
  hash: BLOCK_HASH,
  logsBloom: LOGS_BLOOM,
  miner: "0x0000000000000000000000000000000000000000",
  mixHash: ZERO_HASH,
  nonce: "0x0000000000000000",
  number: "0x1",
  parentHash: ZERO_HASH,
  receiptsRoot: ZERO_HASH,
  sha3Uncles: ZERO_HASH,
  size: "0x0",
  stateRoot: ZERO_HASH,
  timestamp: "0x1",
  totalDifficulty: "0x0",
  transactions: [],
  transactionsRoot: ZERO_HASH,
  uncles: [],
};

const MOCK_TRADE_RECEIPT = {
  blockHash: BLOCK_HASH,
  blockNumber: "0x1",
  contractAddress: null,
  cumulativeGasUsed: "0x186a0",
  effectiveGasPrice: "0x3b9aca00",
  from: MOCK_ACCOUNT_ADDRESS,
  gasUsed: "0x186a0",
  logs: [
    {
      address: MOCK_MARKET_ADDRESS,
      blockHash: BLOCK_HASH,
      blockNumber: "0x1",
      data: `0x${UNIT.toString(16).padStart(64, "0")}`,
      logIndex: "0x0",
      removed: false,
      topics: [TRANSFER_TOPIC, ZERO_HASH, ZERO_HASH],
      transactionHash: MOCK_TRANSACTION_HASH,
      transactionIndex: "0x0",
    },
  ],
  logsBloom: LOGS_BLOOM,
  status: "0x1",
  to: MOCK_MARKET_ADDRESS,
  transactionHash: MOCK_TRANSACTION_HASH,
  transactionIndex: "0x0",
  type: "0x2",
};

type DemoRpcReply = { result: unknown } | { error: string };

type DemoRpcState = {
  cash?: bigint | undefined;
  shares?: bigint | undefined;
};

type VirtualAuthenticatorOptions = {
  protocol: "ctap2";
  transport: "internal";
  hasResidentKey: boolean;
  hasUserVerification: boolean;
  isUserVerified: boolean;
  automaticPresenceSimulation: boolean;
  hasPrf: boolean;
};

/**
 * Default JSON-RPC responses for demo reads and mocked 1-share trades.
 * Callers layer failures or state transitions around this helper.
 */
function demoRpcResult(
  method: string,
  { cash = MOCK_FUNDED_CASH, shares = 0n }: DemoRpcState = {}
): unknown {
  switch (method) {
    case "eth_chainId":
      return "0x7a69";
    case "demo_market":
      return { address: MOCK_MARKET_ADDRESS };
    case "demo_fundAccount":
      return `0x${MOCK_FUNDED_CASH.toString(16)}`;
    case "eth_getBalance":
      return `0x${cash.toString(16)}`;
    case "eth_call":
      return `0x${shares.toString(16).padStart(64, "0")}`;
    case "eth_getTransactionCount":
      return "0x0";
    case "eth_estimateGas":
      return "0x186a0";
    case "eth_maxPriorityFeePerGas":
    case "eth_gasPrice":
      return "0x3b9aca00";
    case "eth_getBlockByNumber":
      return MOCK_BLOCK;
    case "eth_sendRawTransaction":
      return MOCK_TRANSACTION_HASH;
    case "eth_getTransactionReceipt":
      return MOCK_TRADE_RECEIPT;
    default:
      return null;
  }
}

async function routeDemoRpc(
  target: Page | BrowserContext,
  reply: (method: string) => DemoRpcReply
): Promise<void> {
  await target.route(`${DEMO_RPC_URL}/`, async (route) => {
    const { id, method } = route.request().postDataJSON() as {
      id: unknown;
      method: string;
    };
    const answer = reply(method);
    await route.fulfill({
      json:
        "error" in answer
          ? {
              jsonrpc: "2.0",
              id,
              error: { code: -32_000, message: answer.error },
            }
          : { jsonrpc: "2.0", id, result: answer.result },
    });
  });
}

function virtualAuthenticatorOptions(
  hasPrf = true
): VirtualAuthenticatorOptions {
  return {
    protocol: "ctap2",
    transport: "internal",
    hasResidentKey: true,
    hasUserVerification: true,
    isUserVerified: true,
    automaticPresenceSimulation: true,
    hasPrf,
  };
}

/** Adds a platform authenticator that answers ceremonies without a prompt. */
async function addVirtualAuthenticator(
  page: Page,
  hasPrf = true
): Promise<{ client: CDPSession; authenticatorId: string }> {
  const client = await page.context().newCDPSession(page);
  await client.send("WebAuthn.enable");
  const { authenticatorId } = await client.send(
    "WebAuthn.addVirtualAuthenticator",
    { options: virtualAuthenticatorOptions(hasPrf) }
  );
  return { client, authenticatorId };
}

export type { DemoRpcReply, DemoRpcState, VirtualAuthenticatorOptions };
export {
  addVirtualAuthenticator,
  demoRpcResult,
  MOCK_ACCOUNT_ADDRESS,
  MOCK_FUNDED_CASH,
  routeDemoRpc,
  virtualAuthenticatorOptions,
};
