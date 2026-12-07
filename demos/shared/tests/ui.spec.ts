import { expect, test } from "@playwright/test";
import { CENT_WEI, UNIT } from "../src/market";
import { formatPnl, formatSignedCash } from "../src/ui";

test("a loss under one cent keeps its minus sign", () => {
  const tenthOfACent = CENT_WEI / 10n;
  expect(formatSignedCash(-1n)).toBe("-0.00");
  expect(formatPnl(-1n, 100n * UNIT)).toBe("-0.00 · -0.00%");
  expect(formatPnl(-tenthOfACent, UNIT)).toBe("-0.00 · -0.10%");
});
