import type {
  EvmAddress,
  PasskeyCredentialMetadata,
} from "@category-labs/mera";
import { isAddress } from "viem";
import type { AccountMode, ConnectedWallet } from "./connect";

/**
 * The account behind the trading surface. "locked" is a reloaded page: the
 * cached public identity shows the portfolio, and the first trade runs a
 * passkey ceremony to restore the signing session.
 */
type AccountState =
  | { status: "none" }
  | ({ status: "locked" } & CachedAccount)
  | { status: "unlocked"; wallet: ConnectedWallet };

/**
 * The signed-in account's public identity, cached so a reload can show its
 * portfolio without a passkey ceremony. Holds no key material.
 */
type CachedAccount = {
  mode: AccountMode;
  address: EvmAddress;
  /** Credential the recovery-phrase reveal pins; passkey mode only. */
  credential?: PasskeyCredentialMetadata;
};

const STORAGE_KEY = "mera.demo.account";
const CREDENTIAL_KEY = "mera.demo.credential";

type AccountWithAddress =
  | { status: "none" }
  | { status: "locked"; address: EvmAddress }
  | { status: "unlocked"; wallet: { address: EvmAddress } };

function accountAddress(account: AccountWithAddress): EvmAddress | null {
  switch (account.status) {
    case "none":
      return null;
    case "locked":
      return account.address;
    case "unlocked":
      return account.wallet.address;
    default:
      throw new Error(
        `Unhandled account status: ${String(account satisfies never)}`
      );
  }
}

function loadCachedAccount(): CachedAccount | undefined {
  try {
    const value: unknown = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? "null"
    );
    return isCachedAccount(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

function saveCachedAccount(account: CachedAccount): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(account));
}

function clearCachedAccount(): void {
  if (loadKnownCredential() === undefined) {
    const cached = loadCachedAccount();
    if (cached?.credential !== undefined) {
      saveKnownCredential(cached.credential);
    }
  }
  localStorage.removeItem(STORAGE_KEY);
}

/**
 * The remembered passkey credential, kept across sign-outs so creating a new
 * passkey can exclude it while it still exists on the authenticator. Holds no
 * key material.
 */
function loadKnownCredential(): PasskeyCredentialMetadata | undefined {
  try {
    const value: unknown = JSON.parse(
      localStorage.getItem(CREDENTIAL_KEY) ?? "null"
    );
    return isCredentialMetadata(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Preserves stored transports when a sign-in returns the same credential ID
 * without them.
 */
function mergeKnownCredential(
  existing: PasskeyCredentialMetadata | undefined,
  next: PasskeyCredentialMetadata
): PasskeyCredentialMetadata {
  return existing !== undefined &&
    existing.credentialId === next.credentialId &&
    next.transports === undefined
    ? existing
    : next;
}

/**
 * Remembers `credential` for future passkey creation. Preserves stored
 * transports when a sign-in returns the same credential ID without them.
 */
function saveKnownCredential(credential: PasskeyCredentialMetadata): void {
  try {
    const merged = mergeKnownCredential(loadKnownCredential(), credential);
    localStorage.setItem(CREDENTIAL_KEY, JSON.stringify(merged));
  } catch {
    // Unavailable storage leaves the credential unremembered.
  }
}

function isCachedAccount(value: unknown): value is CachedAccount {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const { mode, address, credential } = value as Record<string, unknown>;
  return (
    typeof address === "string" &&
    isAddress(address, { strict: false }) &&
    // Passkey mode needs the credential: an unpinned reveal offers every
    // passkey and can show another account's phrase.
    (mode === "vault" ||
      (mode === "passkey" && isCredentialMetadata(credential)))
  );
}

function isCredentialMetadata(
  value: unknown
): value is PasskeyCredentialMetadata {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const { credentialId, transports } = value as Record<string, unknown>;
  return (
    typeof credentialId === "string" &&
    credentialId.length > 0 &&
    (transports === undefined ||
      (Array.isArray(transports) &&
        transports.every((transport) => typeof transport === "string")))
  );
}

export type { AccountState, CachedAccount };
export {
  accountAddress,
  clearCachedAccount,
  isCredentialMetadata,
  loadCachedAccount,
  loadKnownCredential,
  mergeKnownCredential,
  saveCachedAccount,
  saveKnownCredential,
};
