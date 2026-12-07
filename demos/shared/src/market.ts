import type { EvmAddress, Secp256k1SigningSession } from "@category-labs/mera";
import { toViemAccount } from "@category-labs/mera/viem";
import type { Hash } from "viem";
import {
  createWalletClient,
  encodePacked,
  http,
  isAddressEqual,
  keccak256,
  parseAbi,
  parseEther,
  parseEventLogs,
} from "viem";
import type { EvmContext } from "./network";
import { demoChain, fundAccount } from "./network";

const COMPANY_NAME = "Nad Computer Company";
const TICKER = "NAD";

const MARKET_ABI = parseAbi([
  "function buy() payable",
  "function sell(uint256 shares)",
  "function balanceOf(address) view returns (uint256)",
  "event Transfer(address indexed from, address indexed to, uint256 value)",
]);

// ----- Price mirror ----------------------------------------------------------
// Mirror of DemoStock.priceAt, kept in lockstep with the contract: same
// constants, same integer math, so the quote and the chart match what the
// contract charges without network reads.

const UNIT = 10n ** 18n;
const BASE_PRICE = 40n * UNIT;

/** Signed unit noise in [-1e18, 1e18], deterministic per (layerId, bucket). */
function noise(layerId: bigint, bucket: bigint): bigint {
  const hashed = BigInt(
    keccak256(encodePacked(["uint256", "uint256"], [layerId, bucket]))
  );
  return (hashed % (2n * UNIT + 1n)) - UNIT;
}

/**
 * One layer of piecewise-linear value noise, continuous in `timestamp`: the
 * unit noise at the enclosing bucket's two boundaries, linearly interpolated
 * by how far `timestamp` sits into the bucket, scaled to
 * [-amplitude, amplitude].
 */
function noiseLayerAt(
  timestamp: bigint,
  layerId: bigint,
  period: bigint,
  amplitude: bigint
): bigint {
  const bucket = timestamp / period;
  const startNoise = noise(layerId, bucket);
  const endNoise = noise(layerId, bucket + 1n);
  const interpolated =
    startNoise + ((endNoise - startNoise) * (timestamp % period)) / period;
  return (amplitude * interpolated) / UNIT;
}

/**
 * Share price at Unix `timestamp` (seconds), in native wei per whole share.
 * A slow drift, a medium swing, and a fast wiggle layer on the base price,
 * so the result stays within 40 +/- 9.25 DEMOCASH and is always positive.
 */
function priceAt(timestamp: bigint): bigint {
  const slowDrift = noiseLayerAt(timestamp, 1n, 28800n, 6n * UNIT);
  const mediumSwing = noiseLayerAt(timestamp, 2n, 600n, (5n * UNIT) / 2n);
  const fastWiggle = noiseLayerAt(timestamp, 3n, 45n, (3n * UNIT) / 5n);
  const fastJitter = noiseLayerAt(timestamp, 4n, 5n, (3n * UNIT) / 20n);
  return BASE_PRICE + slowDrift + mediumSwing + fastWiggle + fastJitter;
}

// ----- Portfolio and trades --------------------------------------------------

/** One account's market state, all in wei-scale bigints. */
type Portfolio = {
  /** Native balance, presented as DEMOCASH. */
  cash: bigint;
  /** Share balance (18 decimals). */
  shares: bigint;
};

/**
 * A mined trade: the exact share amount from the contract's Transfer event.
 * A buy also carries the cash it sent, excluding the network fee.
 */
type Fill =
  | { side: "buy"; shares: bigint; spent: bigint }
  | { side: "sell"; shares: bigint };

async function readPortfolio(
  evm: EvmContext,
  address: EvmAddress
): Promise<Portfolio> {
  const [cash, shares] = await Promise.all([
    evm.publicClient.getBalance({ address }),
    evm.publicClient.readContract({
      address: evm.marketAddress,
      abi: MARKET_ABI,
      functionName: "balanceOf",
      args: [address],
    }),
  ]);
  return { cash, shares };
}

/**
 * Funds `address` and reads its resulting portfolio so a connect flow can show
 * settled balances immediately. Returns null when either call fails; the
 * regular balance poll surfaces the error.
 */
async function fundAndReadPortfolio(
  evm: EvmContext,
  address: EvmAddress
): Promise<Portfolio | null> {
  try {
    await fundAccount(evm, address);
    return await readPortfolio(evm, address);
  } catch {
    return null;
  }
}

/**
 * Sends the order and waits for its fill: a buy spends `amountWei` of cash,
 * and a sell sends the shares `orderShares` sizes at `price`. The session
 * signs locally and the network receives raw transactions, the only send
 * path the demo network's guard forwards.
 */
async function placeOrder({
  session,
  evm,
  order,
  price,
  heldShares,
}: {
  session: Secp256k1SigningSession;
  evm: EvmContext;
  order: Order;
  price: bigint;
  heldShares: bigint;
}): Promise<Fill> {
  const wallet = createWalletClient({
    account: toViemAccount(session),
    chain: demoChain,
    transport: http(evm.rpcUrl),
  });
  const market = { address: evm.marketAddress, abi: MARKET_ABI } as const;
  if (order.side === "buy") {
    const hash = await wallet.writeContract({
      ...market,
      functionName: "buy",
      value: order.amountWei,
    });
    return {
      side: "buy",
      shares: await filledShares(evm, hash),
      spent: order.amountWei,
    };
  }
  const hash = await wallet.writeContract({
    ...market,
    functionName: "sell",
    args: [orderShares({ order, price, heldShares })],
  });
  return { side: "sell", shares: await filledShares(evm, hash) };
}

// The Transfer event carries the exact share amount; recomputing it from the
// price would drift a block behind the fill.
async function filledShares(evm: EvmContext, hash: Hash): Promise<bigint> {
  const receipt = await evm.publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") {
    throw new Error("The market rejected the trade. Try a different amount.");
  }
  const [transfer] = parseEventLogs({
    abi: MARKET_ABI,
    eventName: "Transfer",
    logs: receipt.logs.filter((log) =>
      isAddressEqual(log.address, evm.marketAddress)
    ),
  });
  if (transfer === undefined) {
    throw new Error("The market returned no fill.");
  }
  return transfer.args.value;
}

// ----- Trade policy ----------------------------------------------------------
// Client-side trading rules; every demo applies the same ones.

type Side = "buy" | "sell";

/** A trade to place: a cash amount on either side, or every held share. */
type Order =
  | { kind: "amount"; side: Side; amountWei: bigint }
  | { kind: "sellAll"; side: "sell" };

/**
 * The trade form's state. Max on the sell side makes a `sellAll` draft, which
 * sells every held share whatever the quote does after the click; typing makes
 * an `amount` draft again. `text` is what the amount field shows.
 */
type TradeDraft =
  | { kind: "amount"; side: Side; text: string }
  | { kind: "sellAll"; side: "sell"; text: string };

// How often the demos re-read the portfolio.
const REFRESH_MS = 5000;
// Cash kept out of Max buys so the account can always pay a trade's network
// fee; at the demo network's gas prices this covers hundreds of trades.
const FEE_RESERVE_WEI = 10n ** 16n;
// One cent, the display resolution: sells that would leave less than this
// behind sell the whole position instead.
const CENT_WEI = 10n ** 16n;
// Cash below this offers the 10,000 DEMOCASH top-up; the faucet uses the same
// threshold, so the button cannot inflate a healthy account.
const LOW_CASH_WEI = 100n * UNIT;
// A plain positive decimal with at most 18 fraction digits, the cash precision.
const CASH_AMOUNT = /^(?:\d+(?:\.\d{0,18})?|\.\d{1,18})$/u;

const INITIAL_DRAFT: TradeDraft = { kind: "amount", side: "buy", text: "" };

function clearedDraft(draft: TradeDraft): TradeDraft {
  return { kind: "amount", side: draft.side, text: "" };
}

/** The order a draft places; null while its text is not a positive amount. */
function draftOrder(draft: TradeDraft): Order | null {
  if (draft.kind === "sellAll") {
    return { kind: "sellAll", side: "sell" };
  }
  const text = draft.text.trim();
  const amountWei = CASH_AMOUNT.test(text) ? parseEther(text) : 0n;
  return amountWei > 0n
    ? { kind: "amount", side: draft.side, amountWei }
    : null;
}

/** Wei to a plain decimal cash string floored to cents, e.g. "9999.99". */
function cashInput(wei: bigint): string {
  const cents = wei / CENT_WEI;
  return `${cents / 100n}.${(cents % 100n).toString().padStart(2, "0")}`;
}

/**
 * The draft Max fills in. A buy offers the cash minus the fee reserve. A sell
 * offers the whole position as a sell-all, since converting the cash figure
 * back to shares at a moved price can strand dust; a position worth less than
 * a cent offers one cent, because "0.00" would parse to nothing.
 */
function maxDraft({
  side,
  price,
  portfolio,
}: {
  side: Side;
  price: bigint;
  portfolio: Portfolio;
}): TradeDraft {
  if (side === "buy") {
    const spendable =
      portfolio.cash > FEE_RESERVE_WEI ? portfolio.cash - FEE_RESERVE_WEI : 0n;
    return { kind: "amount", side, text: cashInput(spendable) };
  }
  const value = (portfolio.shares * price) / UNIT;
  return {
    kind: "sellAll",
    side,
    text: cashInput(value > 0n && value < CENT_WEI ? CENT_WEI : value),
  };
}

/**
 * Whether the portfolio can pay for the order. Buys must leave the fee
 * reserve behind. Sells cannot exceed the position (with a cent of slack for
 * price movement between render and submit), must round to at least one
 * share-wei at the current price, and still need the reserve for the trade's
 * network fee. A sell-all needs only shares to sell and the reserve.
 */
function coversTrade({
  order,
  price,
  portfolio,
}: {
  order: Order;
  price: bigint;
  portfolio: Portfolio;
}): boolean {
  if (order.kind === "sellAll") {
    return portfolio.shares > 0n && portfolio.cash >= FEE_RESERVE_WEI;
  }
  if (order.side === "buy") {
    return order.amountWei + FEE_RESERVE_WEI <= portfolio.cash;
  }
  const positionValue = (portfolio.shares * price) / UNIT;
  return (
    positionValue > 0n &&
    (order.amountWei * UNIT) / price > 0n &&
    order.amountWei <= positionValue + CENT_WEI &&
    portfolio.cash >= FEE_RESERVE_WEI
  );
}

/**
 * Shares an order moves at `price`: the estimate for a buy, and exactly what
 * a sell sends. A sell-all, or a sell within a cent of the whole position,
 * sends every held share, so no dust the display would round to 0.00 is left
 * behind.
 */
function orderShares({
  order,
  price,
  heldShares,
}: {
  order: Order;
  price: bigint;
  heldShares: bigint;
}): bigint {
  if (order.kind === "sellAll") {
    return heldShares;
  }
  const shares = (order.amountWei * UNIT) / price;
  if (
    order.side === "sell" &&
    ((heldShares - shares) * price) / UNIT < CENT_WEI
  ) {
    return heldShares;
  }
  return shares;
}

export type { Fill, Order, Portfolio, Side, TradeDraft };
export {
  CENT_WEI,
  COMPANY_NAME,
  clearedDraft,
  coversTrade,
  draftOrder,
  fundAndReadPortfolio,
  INITIAL_DRAFT,
  LOW_CASH_WEI,
  maxDraft,
  orderShares,
  placeOrder,
  priceAt,
  REFRESH_MS,
  readPortfolio,
  TICKER,
  UNIT,
};
