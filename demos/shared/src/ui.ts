import type { Fill } from "./market";
import { CENT_WEI, TICKER } from "./market";

/** The demo's currency name; every balance is play money. */
const CASH_SYMBOL = "DEMOCASH";

/**
 * Formats a wei-scale cash amount as a bare number, e.g. "10,000.00".
 * Fractions of a cent are truncated toward zero.
 */
function formatCash(wei: bigint): string {
  const cents = Number(wei / CENT_WEI);
  return (cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Formats cash with an explicit sign, e.g. "+12.34" or "-0.50". The sign
 * follows the exact amount, so a loss under one cent shows "-0.00".
 */
function formatSignedCash(wei: bigint): string {
  return wei < 0n ? `-${formatCash(-wei)}` : `+${formatCash(wei)}`;
}

/**
 * Formats a gain or loss with its share of the cost basis, e.g.
 * "+12.34 · +5.00%". Both parts take the sign of `pnl`, even when their
 * digits truncate to zero. A zero basis has no share, so only the cash shows.
 */
function formatPnl(pnl: bigint, basis: bigint): string {
  if (basis === 0n) {
    return formatSignedCash(pnl);
  }
  const size = pnl < 0n ? -pnl : pnl;
  const percent = (Number((size * 10_000n) / basis) / 100).toFixed(2);
  return `${formatSignedCash(pnl)} · ${pnl < 0n ? "-" : "+"}${percent}%`;
}

/** Formats an 18-decimal share amount with at most four fraction digits. */
function formatShares(shares: bigint): string {
  const scaled = Number(shares / 10n ** 14n) / 10_000;
  return scaled.toLocaleString("en-US", { maximumFractionDigits: 4 });
}

/** The status line for a mined trade, e.g. "Bought 2.5 NAD for 100.00 DEMOCASH". */
function fillText(fill: Fill): string {
  return fill.side === "buy"
    ? `Bought ${formatShares(fill.shares)} ${TICKER} for ${formatCash(fill.spent)} ${CASH_SYMBOL}`
    : `Sold ${formatShares(fill.shares)} ${TICKER}`;
}

/** Shortens a 0x address for display, e.g. "0x1234…cdef". */
function truncateAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export {
  CASH_SYMBOL,
  fillText,
  formatCash,
  formatPnl,
  formatShares,
  formatSignedCash,
  truncateAddress,
};
