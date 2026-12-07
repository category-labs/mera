import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  addVirtualAuthenticator,
  demoRpcResult,
  MOCK_FUNDED_CASH,
  routeDemoRpc,
  virtualAuthenticatorOptions,
} from "@category-labs/mera-demo-shared/test-helpers";
import type { BrowserContext, Page } from "@playwright/test";
import { test as base, expect } from "@playwright/test";
import { extensionIdFromKey } from "./extension-id";

const extensionDir = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../dist"
);
const accountKey = "mera.demo.account";
const credentialKey = "mera.demo.credential";

// The unpacked extension in a fresh profile, against a mocked demo network.
const test = base.extend<{ context: BrowserContext; extensionId: string }>({
  context: async ({ playwright }, use) => {
    const context = await playwright.chromium.launchPersistentContext("", {
      channel: "chromium",
      headless: true,
      args: [
        `--disable-extensions-except=${extensionDir}`,
        `--load-extension=${extensionDir}`,
      ],
    });
    let funded = false;
    await routeDemoRpc(context, (method) => {
      if (method === "demo_fundAccount") {
        funded = true;
      }
      return {
        result: demoRpcResult(method, {
          cash: funded ? MOCK_FUNDED_CASH : 0n,
        }),
      };
    });
    await use(context);
    await context.close();
  },
  extensionId: async ({ context }, use) => {
    let [worker] = context.serviceWorkers();
    worker ??= await context.waitForEvent("serviceworker");
    await use(new URL(worker.url()).host);
  },
});

async function setVisibility(
  page: Page,
  state: "hidden" | "visible"
): Promise<void> {
  await page.evaluate((visibilityState) => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: visibilityState,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

type Held = typeof globalThis & { releaseCredentialResult?: () => void };

// Holds the next credential result until `releaseCredentialResult`, so a test
// can hide the panel while a ceremony is still running.
async function holdNextCredentialResult(
  page: Page,
  method: "create" | "get"
): Promise<void> {
  await page.evaluate((name) => {
    const original = navigator.credentials[name].bind(navigator.credentials);
    Object.defineProperty(navigator.credentials, name, {
      configurable: true,
      value: async (options: never) => {
        Object.defineProperty(navigator.credentials, name, {
          configurable: true,
          value: original,
        });
        const result = await original(options);
        await new Promise<void>((release) => {
          (globalThis as Held).releaseCredentialResult = release;
        });
        return result;
      },
    });
  }, method);
}

async function waitForHeldCredentialResult(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(() => typeof (globalThis as Held).releaseCredentialResult)
    )
    .toBe("function");
}

async function releaseCredentialResult(page: Page): Promise<void> {
  await page.evaluate(() => {
    (globalThis as Held).releaseCredentialResult?.();
    (globalThis as Held).releaseCredentialResult = undefined;
  });
}

test("runs the side-panel account lifecycle", async ({
  context,
  extensionId,
}) => {
  const manifest = JSON.parse(
    await readFile(resolve(extensionDir, "manifest.json"), "utf8")
  ) as { key: string };
  expect(extensionId).toBe(extensionIdFromKey(manifest.key));
  const page = await context.newPage();
  await page.clock.install();
  await page.goto(`chrome-extension://${extensionId}/sidepanel.html`);
  await expect(page.getByRole("heading", { name: "mera demo" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Create a new wallet" })
  ).toBeEnabled();
  await expect(
    page.getByText("Runs on a demo network. Everything traded is fictional.")
  ).toBeVisible();

  const { client, authenticatorId } = await addVirtualAuthenticator(page);
  await page.getByRole("button", { name: "Create a new wallet" }).click();
  await expect(page.getByRole("button", { name: /^0x/u })).toBeVisible();
  // The panel adopts the account only after funding it and reading the
  // portfolio, so the account view appears with the balance already set.
  expect(await page.locator(".holding-value").first().textContent()).toBe(
    "10,000.00"
  );
  await expect(page.getByRole("button", { name: "Lock" })).toBeEnabled();
  const storedAccount = await page.evaluate(
    (key) => localStorage.getItem(key),
    accountKey
  );
  expect(storedAccount).not.toBeNull();

  await page.reload();
  await expect(page.getByRole("button", { name: "Lock" })).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Export account" })
  ).toBeVisible();

  const credentialSignCount = async (): Promise<number> => {
    const result = await client.send("WebAuthn.getCredentials", {
      authenticatorId,
    });
    return result.credentials.reduce(
      (total, credential) => total + credential.signCount,
      0
    );
  };
  const signCount = await credentialSignCount();
  await page.getByPlaceholder("100.00").fill("1.00");
  await expect(page.getByRole("button", { name: "Buy" })).toBeEnabled();
  await page.getByRole("button", { name: "Buy" }).click();
  await expect(page.getByText("Bought 1 NAD for 1.00 DEMOCASH")).toBeVisible();
  await expect(page.getByRole("button", { name: "Lock" })).toBeEnabled();
  await expect.poll(credentialSignCount).toBeGreaterThan(signCount);

  const unlockedSignCount = await credentialSignCount();
  await page.getByPlaceholder("100.00").fill("2.00");
  await page.getByRole("button", { name: "Buy" }).click();
  await expect(page.getByText("Bought 1 NAD for 2.00 DEMOCASH")).toBeVisible();
  expect(await credentialSignCount()).toBe(unlockedSignCount);

  await setVisibility(page, "hidden");
  await expect(page.getByRole("button", { name: "Lock" })).toBeDisabled();
  await setVisibility(page, "visible");

  await page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    if (raw === null) {
      throw new Error("Missing stored account.");
    }
    const value = JSON.parse(raw) as Record<string, unknown>;
    value.address = "0x2222222222222222222222222222222222222222";
    localStorage.setItem(key, JSON.stringify(value));
  }, accountKey);
  await page.reload();
  await page.getByPlaceholder("100.00").fill("1.00");
  await page.getByRole("button", { name: "Buy" }).click();
  await expect(
    page.getByText("does not match the cached account")
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Lock" })).toBeDisabled();
  await page.evaluate(
    ([key, raw]) => {
      if (raw !== null) {
        localStorage.setItem(key, raw);
      }
    },
    [accountKey, storedAccount] as const
  );
  await page.reload();

  await page.getByRole("button", { name: "Export account" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "reveals the recovery phrase"
  );
  await page.getByRole("button", { name: "Reveal phrase" }).click();
  await expect(page.getByText("Recovery phrase")).toBeVisible();
  await page.clock.runFor(1);
  await page.clock.runFor(60_001);
  await expect(page.getByText("Recovery phrase")).not.toBeVisible();

  await page.getByRole("button", { name: "Export account" }).click();
  await holdNextCredentialResult(page, "get");
  await page.getByRole("button", { name: "Reveal phrase" }).click();
  await expect(
    page.getByRole("button", { name: "Waiting for passkey…" })
  ).toBeVisible();
  await waitForHeldCredentialResult(page);
  await setVisibility(page, "hidden");
  await releaseCredentialResult(page);
  await expect(page.getByText("Recovery phrase")).not.toBeVisible();
  await expect(
    page.getByRole("button", { name: "Export account" })
  ).toBeEnabled();
  await page.reload();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(
    page.getByRole("button", { name: "Create a new wallet" })
  ).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Lock" })).toHaveCount(0);
  const initialRemembered = await page.evaluate(
    (key) => localStorage.getItem(key),
    credentialKey
  );
  expect(initialRemembered).not.toBeNull();

  await page.getByRole("button", { name: "Create a new wallet" }).click();
  await expect(
    page.getByText("A passkey already exists for this demo. Sign in instead.")
  ).toBeVisible();

  const { credentials: existingCredentials } = await client.send(
    "WebAuthn.getCredentials",
    { authenticatorId }
  );
  for (const credential of existingCredentials) {
    await client.send("WebAuthn.removeCredential", {
      authenticatorId,
      credentialId: credential.credentialId,
    });
  }

  await holdNextCredentialResult(page, "create");
  await page.getByRole("button", { name: "Create a new wallet" }).click();
  await expect(
    page.getByRole("button", { name: "Waiting for passkey…" })
  ).toBeVisible();
  await waitForHeldCredentialResult(page);
  await setVisibility(page, "hidden");
  await releaseCredentialResult(page);
  await expect(
    page.getByRole("button", { name: "Create a new wallet" })
  ).toBeEnabled();
  await expect(page.getByRole("button", { name: /^0x/u })).toHaveCount(0);
  expect(
    await page.evaluate((key) => localStorage.getItem(key), accountKey)
  ).toBeNull();
  const createdWhileHidden = await page.evaluate(
    (key) => localStorage.getItem(key),
    credentialKey
  );
  expect(createdWhileHidden).not.toBeNull();
  expect(createdWhileHidden).not.toBe(initialRemembered);
  await setVisibility(page, "visible");

  const priorCredential = JSON.stringify({ credentialId: "AQID" });
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [
    credentialKey,
    priorCredential,
  ] as const);
  await holdNextCredentialResult(page, "get");
  await page.getByRole("button", { name: "Sign in with a passkey" }).click();
  await expect(
    page.getByRole("button", { name: "Waiting for passkey…" })
  ).toBeVisible();
  await waitForHeldCredentialResult(page);
  await setVisibility(page, "hidden");
  await releaseCredentialResult(page);
  await expect(
    page.getByRole("button", { name: "Sign in with a passkey" })
  ).toBeEnabled();
  await expect(page.getByRole("button", { name: /^0x/u })).toHaveCount(0);
  expect(
    await page.evaluate((key) => localStorage.getItem(key), accountKey)
  ).toBeNull();
  expect(
    await page.evaluate((key) => localStorage.getItem(key), credentialKey)
  ).toBe(priorCredential);
  await setVisibility(page, "visible");

  await client.send("WebAuthn.removeVirtualAuthenticator", {
    authenticatorId,
  });
  await client.send("WebAuthn.addVirtualAuthenticator", {
    options: virtualAuthenticatorOptions(false),
  });
  await page.getByRole("button", { name: "Create a new wallet" }).click();
  await expect(
    page.getByText("doesn't support the WebAuthn PRF extension")
  ).toBeVisible();
});

test("opens a passkey tab from the side panel", async ({
  context,
  extensionId,
}) => {
  await context.route(
    (url) =>
      url.origin === "https://mera.category.xyz" &&
      url.pathname === "/demo/passkey.html",
    async (route) => {
      await route.fulfill({
        contentType: "text/html",
        body: `<!doctype html>
<html>
  <body>
    <button>Create account</button>
    <script>
      document.querySelector("button").addEventListener("click", async () => {
        const cred = await navigator.credentials.create({
          publicKey: {
            rp: { id: "mera.category.xyz", name: "mera demo" },
            user: {
              id: crypto.getRandomValues(new Uint8Array(32)),
              name: "nad",
              displayName: "Account",
            },
            challenge: crypto.getRandomValues(new Uint8Array(32)),
            pubKeyCredParams: [{ type: "public-key", alg: -7 }],
            authenticatorSelection: {
              residentKey: "required",
              requireResidentKey: true,
              userVerification: "required",
            },
            extensions: {
              prf: { eval: { first: crypto.getRandomValues(new Uint8Array(32)) } },
            },
          },
        });
        const first = cred.getClientExtensionResults().prf.results.first;
        const prfOutput = new Uint8Array(first);
        const raw = new Uint8Array(cred.rawId);
        let binary = "";
        for (const byte of raw) binary += String.fromCharCode(byte);
        const credentialId = btoa(binary)
          .replaceAll("+", "-")
          .replaceAll("/", "_")
          .replace(/=+$/u, "");
        window.opener.postMessage(
          {
            channel: "mera-passkey",
            kind: "prf",
            material: { prfOutput, credential: { credentialId } },
          },
          "chrome-extension://${extensionId}",
        );
      });
    </script>
  </body>
</html>`,
      });
    }
  );
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/sidepanel.html?panel=1`);
  await expect(
    page.getByRole("button", { name: "Create a new wallet" })
  ).toBeEnabled();

  const popupPromise = context.waitForEvent("page");
  await page.getByRole("button", { name: "Create a new wallet" }).click();
  const popup = await popupPromise;
  await addVirtualAuthenticator(popup);
  await popup.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("button", { name: /^0x/u })).toBeVisible();

  const readRememberedId = () =>
    page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      return raw
        ? (JSON.parse(raw) as { credentialId: string }).credentialId
        : null;
    }, credentialKey);
  const remembered = await readRememberedId();
  if (remembered === null) {
    throw new Error("Missing remembered credential.");
  }

  // Signing out keeps the remembered credential and forwards it in the next
  // creation tab URL so the page passes it in excludeCredentials; completing
  // creation updates the remembered credential ID.
  await page.getByRole("button", { name: "Sign out" }).click();
  const secondPopupPromise = context.waitForEvent("page");
  await page.getByRole("button", { name: "Create a new wallet" }).click();
  const secondPopup = await secondPopupPromise;
  const secondUrl = new URL(secondPopup.url());
  expect(secondUrl.searchParams.get("action")).toBe("create");
  expect(secondUrl.searchParams.get("credentialId")).toBe(remembered);

  await addVirtualAuthenticator(secondPopup);
  await secondPopup.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("button", { name: /^0x/u })).toBeVisible();
  const replacement = await readRememberedId();
  expect(replacement).not.toBeNull();
  expect(replacement).not.toBe(remembered);
});
