---
title: Errors
description: Every error the library throws and its stable code.
---

Documented library failures throw `MeraError`, with a stable `code`, a `message`, and an optional `cause`. The `code` values are stable across versions; the `message` text is not.

## MeraError

```ts
import type {
  MeraErrorCode,
  PasskeyCredentialMetadata,
} from "@category-labs/mera";

// ---cut---
declare class MeraError extends Error {
  readonly code: MeraErrorCode;
  readonly credential?: PasskeyCredentialMetadata | undefined;
}
```

`name` is always `"MeraError"`. Underlying rejections (such as [WebAuthn](https://www.w3.org/TR/webauthn-3/) or Web Crypto errors) are attached as `cause`.

`credential` is set only when [createPasskeyWithPrfOutput](/reference/create-passkey-with-prf-output/) or [createSecretVaultWithNewPasskey](/reference/create-secret-vault-with-new-passkey/) fails after creating a passkey; it holds that passkey's metadata.

`instanceof MeraError` narrows a caught error to read `code`:

```ts
import {
  getPasskeyPrfOutput,
  MeraError,
} from "@category-labs/mera";

try {
  await getPasskeyPrfOutput({
    rpId: "account.example.com",
  });
} catch (error) {
  if (error instanceof MeraError && error.code === "PRF_UNAVAILABLE") {
    // Point at a PRF-capable authenticator.
  }
  throw error;
}
```

## Codes

### PASSKEY_OPERATION_FAILED

WebAuthn failed, returned an unexpected credential, or the credential API is unavailable.

### PASSKEY_CANCELLED

The prompt was dismissed, timed out, or matched no passkey. Browsers report all three as `NotAllowedError`, so they cannot be distinguished.

### PASSKEY_EXISTS

The authenticator refused to create a passkey because it already holds one listed in `excludeCredentials`.

### CRYPTO_UNAVAILABLE

A Web Crypto primitive is unavailable. The passkey APIs need `crypto.getRandomValues`; the secret-vault APIs also need `crypto.subtle` with HKDF and AES-GCM support (requires HTTPS or `localhost` during development).

### PRF_UNAVAILABLE

The authenticator did not enable PRF, or did not return a usable 32-byte PRF output. [Authenticator support](/authenticator-support/) lists tested compatible stacks.

### SESSION_ENDED

A signing call was made after the session's `end()`.

### DECRYPT_FAILED

[AES-GCM](/concepts/secret-vaults/#how-a-vault-works) authentication failed while decrypting a vault: wrong key material or a tampered nonce/ciphertext pair.

### INPUT_INVALID

An input failed a length, range, encoding, or curve check (such as an invalid secp256k1 scalar or point). Each function's Errors section lists its rules.

### VAULT_FORMAT_INVALID

Vault data (JSON text or an object) was malformed, missing required fields, used a non-canonical encoding, or had an unsupported version.
