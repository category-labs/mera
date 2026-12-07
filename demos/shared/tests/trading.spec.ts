import { expect, test } from "@playwright/test";
import { maxDraft, priceAt, UNIT } from "../src/market";
import {
  addVirtualAuthenticator,
  demoRpcResult,
  MOCK_ACCOUNT_ADDRESS,
  MOCK_FUNDED_CASH,
  routeDemoRpc,
} from "./helpers";

const basisKey = "mera.demo.costBasis.";

test("Sell Max remains enabled after the quote falls; typing restores amount validation", async ({
  page,
}) => {
  const timestamp = 1_800_000_000;
  const shares = 100n * UNIT;
  const price = priceAt(BigInt(timestamp));
  let nextTimestamp = timestamp + 1;
  while (priceAt(BigInt(nextTimestamp)) >= price - UNIT / 1_000n) {
    nextTimestamp += 1;
  }
  await page.clock.install({ time: new Date((timestamp - 1) * 1000) });
  await page.clock.pauseAt(new Date(timestamp * 1000));
  await page.addInitScript((cachedAddress) => {
    localStorage.setItem(
      "mera.demo.account",
      JSON.stringify({
        mode: "passkey",
        address: cachedAddress,
        credential: { credentialId: "AQID" },
      })
    );
  }, MOCK_ACCOUNT_ADDRESS);
  await routeDemoRpc(page, (method) => ({
    result: demoRpcResult(method, { shares }),
  }));
  await page.goto("/");
  await page.getByRole("tab", { name: "Sell" }).click();
  const max = page.getByRole("button", { name: "Max", exact: true });
  await expect(max).toBeEnabled();
  await max.click();
  const amount = page.getByLabel("Amount (DEMOCASH)");
  const originalAmount = maxDraft({
    side: "sell",
    price,
    portfolio: { cash: MOCK_FUNDED_CASH, shares },
  }).text;
  await expect(amount).toHaveValue(originalAmount);
  const sell = page.getByRole("button", { name: "Sell", exact: true });
  await expect(sell).toBeEnabled();
  await page.clock.runFor((nextTimestamp - timestamp) * 1000);
  await expect(amount).toHaveValue(originalAmount);
  await expect(sell).toBeEnabled();
  await amount.fill(`${originalAmount}0`);
  await expect(sell).toBeDisabled();
});

test("a failed clipboard write shows on the copy button", async ({ page }) => {
  await page.addInitScript((cachedAddress) => {
    localStorage.setItem(
      "mera.demo.account",
      JSON.stringify({
        mode: "passkey",
        address: cachedAddress,
        credential: { credentialId: "AQID" },
      })
    );
    navigator.clipboard.writeText = () =>
      Promise.reject(new DOMException("Denied", "NotAllowedError"));
  }, MOCK_ACCOUNT_ADDRESS);
  await routeDemoRpc(page, (method) => ({ result: demoRpcResult(method) }));
  await page.goto("/");
  await page.getByRole("button", { name: /^0x/u }).click();
  await expect(page.getByRole("button", { name: "Copy failed" })).toBeVisible();
});

test("a failed refresh after buying preserves the saved basis until balances recover", async ({
  page,
}) => {
  let traded = false;
  let failReads = false;
  await page.clock.install();
  await routeDemoRpc(page, (method) => {
    if (failReads && (method === "eth_getBalance" || method === "eth_call")) {
      return { error: "Balance read failed" };
    }
    if (method === "eth_getTransactionReceipt") {
      traded = true;
      failReads = true;
    }
    return {
      result: demoRpcResult(method, { shares: traded ? UNIT : 0n }),
    };
  });
  await page.goto("/");
  await addVirtualAuthenticator(page);
  await page
    .getByRole("button", { name: "Create a new wallet", exact: true })
    .click();
  await expect(page.locator(".holding-value").first()).toHaveText("10,000.00");
  await page.getByLabel("Amount (DEMOCASH)").fill("100");
  await page.getByRole("button", { name: "Buy", exact: true }).click();
  await expect(
    page.getByText("Bought 1 NAD for 100.00 DEMOCASH")
  ).toBeVisible();
  await expect(page.locator(".card > .status.error")).toBeVisible();
  const storedBasis = () =>
    page.evaluate((prefix) => {
      const key = Object.keys(localStorage).find((entry) =>
        entry.startsWith(prefix)
      );
      return key === undefined ? null : localStorage.getItem(key);
    }, basisKey);
  await expect.poll(storedBasis).toBe((100n * UNIT).toString());
  await expect(page.locator(".holding-value").first()).toHaveText("…");
  await expect(page.locator(".holding-value").nth(1)).toHaveText(/^1 · /u);
  await expect(
    page.locator(".holding-row").filter({ hasText: "P&L" })
  ).toContainText("-");
  await page.getByLabel("Amount (DEMOCASH)").fill("1");
  await expect(
    page.getByRole("button", { name: "Buy", exact: true })
  ).toBeDisabled();
  failReads = false;
  await page.clock.runFor(5000);
  await expect(
    page.locator(".holding-row").filter({ hasText: "P&L" })
  ).toContainText("-");
  expect(await storedBasis()).toBe((100n * UNIT).toString());
  traded = false;
  await page.clock.runFor(5000);
  await expect.poll(storedBasis).toBe("0");
  await expect(page.locator(".holding-value").nth(1)).toHaveText("0 · 0.00");
  await page.reload();
  await expect(page.locator(".holding-value").nth(1)).toHaveText("0 · 0.00");
  await page.getByLabel("Amount (DEMOCASH)").fill("25");
  await page.getByRole("button", { name: "Buy", exact: true }).click();
  await expect(page.getByText("Bought 1 NAD for 25.00 DEMOCASH")).toBeVisible();
  await expect.poll(storedBasis).toBe((25n * UNIT).toString());
  failReads = false;
  await page.clock.runFor(5000);
  await expect(page.locator(".holding-value").first()).toHaveText("10,000.00");
  await page.getByRole("tab", { name: "Sell" }).click();
  await page.getByRole("button", { name: "Max", exact: true }).click();
  await page.getByRole("button", { name: "Sell", exact: true }).click();
  await expect(page.getByText("Sold 1 NAD", { exact: true })).toBeVisible();
  await expect(page.locator(".card > .status.error")).toBeVisible();
  await expect(page.locator(".holding-value").nth(1)).toHaveText("0 · 0.00");
  await expect.poll(storedBasis).toBe("0");
});

test("creating an account excludes the remembered passkey until it is removed", async ({
  page,
}) => {
  await routeDemoRpc(page, (method) => ({ result: demoRpcResult(method) }));
  await page.goto("/");
  const { client, authenticatorId } = await addVirtualAuthenticator(page);

  await page
    .getByRole("button", { name: "Create a new wallet", exact: true })
    .click();
  await expect(page.locator(".holding-value").first()).toHaveText("10,000.00");
  const firstCredential = await page.evaluate(() =>
    localStorage.getItem("mera.demo.credential")
  );
  expect(firstCredential).not.toBeNull();

  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Create a new wallet", exact: true })
  ).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("mera.demo.account"))
  ).toBeNull();
  expect(
    await page.evaluate(() => localStorage.getItem("mera.demo.credential"))
  ).toBe(firstCredential);

  await page
    .getByRole("button", { name: "Create a new wallet", exact: true })
    .click();
  await expect(
    page.getByText("A passkey already exists for this demo. Sign in instead.")
  ).toBeVisible();

  const { credentials } = await client.send("WebAuthn.getCredentials", {
    authenticatorId,
  });
  for (const credential of credentials) {
    await client.send("WebAuthn.removeCredential", {
      authenticatorId,
      credentialId: credential.credentialId,
    });
  }

  await page
    .getByRole("button", { name: "Create a new wallet", exact: true })
    .click();
  await expect(page.locator(".holding-value").first()).toHaveText("10,000.00");
  const secondCredential = await page.evaluate(() =>
    localStorage.getItem("mera.demo.credential")
  );
  expect(secondCredential).not.toBeNull();
  expect(secondCredential).not.toBe(firstCredential);

  // Signing out from an existing cached account (before mera.demo.credential
  // existed) backfills the remembered credential before clearing the cache.
  await page.evaluate(() => localStorage.removeItem("mera.demo.credential"));
  await page.reload();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  expect(
    await page.evaluate(() => localStorage.getItem("mera.demo.credential"))
  ).toBe(secondCredential);
  await page
    .getByRole("button", { name: "Create a new wallet", exact: true })
    .click();
  await expect(
    page.getByText("A passkey already exists for this demo. Sign in instead.")
  ).toBeVisible();

  await page.getByRole("button", { name: /Import existing secret/u }).click();
  await page.getByRole("button", { name: "Generate", exact: true }).click();
  await page
    .getByRole("button", { name: "Create a vault", exact: true })
    .click();
  await expect(page.locator(".holding-value").first()).toHaveText("10,000.00");

  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByRole("button", { name: "Generate", exact: true }).click();
  await page
    .getByRole("button", { name: "Create a vault", exact: true })
    .click();
  await expect(
    page.getByText(
      "The saved vault's passkey already exists. Sign in to open the saved vault's account."
    )
  ).toBeVisible();
});

test("sign-in is primary in passkey mode and vault creation is primary in vault mode", async ({
  page,
}) => {
  await routeDemoRpc(page, (method) => ({ result: demoRpcResult(method) }));
  await page.goto("/");
  const primary = page.locator(".connect-cta .btn.primary");
  await expect(primary).toHaveText("Sign in with a passkey");
  await page.getByRole("button", { name: /Import existing secret/u }).click();
  await expect(primary).toHaveText("Create a vault");
});

test("an incomplete sign-in can be retried without creating a passkey", async ({
  page,
}) => {
  await page.addInitScript(() => {
    navigator.credentials.get = async () => {
      throw new DOMException("No matching credential", "NotAllowedError");
    };
    navigator.credentials.create = async () => {
      throw new Error("Sign-in must not create a passkey");
    };
  });
  await routeDemoRpc(page, (method) => ({ result: demoRpcResult(method) }));
  await page.goto("/");
  const signin = page.getByRole("button", { name: /^Sign in/u });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await signin.click();
    await expect(
      page.getByText(
        "Passkey sign-in didn't complete. Try again, or use a passkey from another device."
      )
    ).toBeVisible();
    await expect(signin).toBeEnabled();
    expect(
      await page.evaluate(() => localStorage.getItem("mera.demo.account"))
    ).toBeNull();
  }
});

test("sign-in discovers an existing passkey without a saved credential ID", async ({
  page,
}) => {
  await routeDemoRpc(page, (method) => ({ result: demoRpcResult(method) }));
  await page.goto("/");
  const { client, authenticatorId } = await addVirtualAuthenticator(page);
  await page
    .getByRole("button", { name: "Create a new wallet", exact: true })
    .click();
  await expect(page.locator(".holding-value").first()).toHaveText("10,000.00");
  const original = await page.evaluate(() =>
    localStorage.getItem("mera.demo.account")
  );
  expect(original).not.toBeNull();
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole("button", { name: /^Sign in/u }).click();
  await expect(page.locator(".holding-value").first()).toHaveText("10,000.00");
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("mera.demo.account") ?? "null").address
    )
  ).toBe(JSON.parse(original ?? "null").address);
  const { credentials } = await client.send("WebAuthn.getCredentials", {
    authenticatorId,
  });
  expect(credentials).toHaveLength(1);
});
