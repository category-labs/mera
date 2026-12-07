---
title: createPasskeyWithPrfOutput
description: Creates a passkey and returns its deterministic PRF output in one call.
---

Creates a [discoverable](/concepts/passkeys-and-prf/), user-verified passkey with the [WebAuthn](https://www.w3.org/TR/webauthn-3/) PRF extension and returns its PRF output. Runs one creation ceremony; if the authenticator does not evaluate PRF during creation, it runs a fallback [getPasskeyPrfOutput](/reference/get-passkey-prf-output/) assertion with the same salt (two prompts total).

## Import

```ts
import { createPasskeyWithPrfOutput } from "@category-labs/mera";
```

## Usage

```ts
import { createPasskeyWithPrfOutput } from "@category-labs/mera";

// ---cut---
const { credentialId, prfSalt, prfOutput } = await createPasskeyWithPrfOutput({
  rp: { id: "account.example.com", name: "Example" },
  user: { name: "account@example.com", displayName: "Example account" },
});
```

## Parameters

### options.rp

- Type: `{ id: string; name: string }`
- Required, including `rp.id`

Relying party identity, passed to WebAuthn. `rp.id` lets the fallback ceremony target the same relying party.

### options.user.name

- Type: `string`
- Required

User name displayed or stored by the authenticator.

### options.user.displayName

- Type: `string`
- Required

Human-readable display name for the authenticator UI.

### options.prfSalt

- Type: `Uint8Array`
- Optional; defaults to mera's fixed salt

32-byte PRF salt evaluated during creation or by the fallback [assertion](/concepts/passkeys-and-prf/#ceremonies-and-prompts). An explicit value supports custom PRF namespaces.

### options.excludeCredentials

- Type: `readonly PasskeyCredentialMetadata[]`
- Optional; an empty list excludes nothing

Credentials to exclude during creation. If the authenticator honors `excludeCredentials` and holds a match, creation rejects with [`PASSKEY_EXISTS`](/reference/errors/#passkey_exists); otherwise it creates a new passkey. Each `credentialId` must be non-empty canonical unpadded base64url.

### options.timeout

- Type: `number`
- Optional; platform defaults apply when omitted

WebAuthn timeout in milliseconds, applied to each ceremony.

### options.webAuthnClient

- Type: `WebAuthnClient`
- Optional; defaults to the built-in browser client

Client that runs the ceremonies. [WebAuthnClient](/reference/web-authn-client/) covers supplying one for a runtime without `navigator.credentials`.

## Returns

```ts
import type { createPasskeyWithPrfOutput } from "@category-labs/mera";

type ReturnType = Promise<createPasskeyWithPrfOutput.Result>;
```

- `credentialId` (`string`): the new credential ID as canonical unpadded base64url.
- `transports` (`readonly PasskeyCredentialTransport[] | undefined`): authenticator transports reported by the platform, when available.
- `prfSalt` (`Uint8Array<ArrayBuffer>`): the 32-byte salt that WebAuthn evaluated.
- `prfOutput` (`Uint8Array<ArrayBuffer>`): the 32-byte PRF output for `prfSalt`.

## Errors

- [`PRF_UNAVAILABLE`](/reference/errors/#prf_unavailable): the authenticator reported no PRF support and returned no create-time output, returned an output that is not 32 bytes, or returned none on the fallback ceremony.
- [`INPUT_INVALID`](/reference/errors/#input_invalid): an explicit `prfSalt` is not 32 bytes, or an `excludeCredentials` entry has an empty or non-canonical `credentialId`.
- [`CRYPTO_UNAVAILABLE`](/reference/errors/#crypto_unavailable): the runtime provides no `crypto.getRandomValues`.
- [`PASSKEY_CANCELLED`](/reference/errors/#passkey_cancelled)
- [`PASSKEY_EXISTS`](/reference/errors/#passkey_exists)
- [`PASSKEY_OPERATION_FAILED`](/reference/errors/#passkey_operation_failed)

## Notes

Creation uses fixed WebAuthn parameters: ES256 or RS256 keys, attestation `"none"`, a required [discoverable](/concepts/passkeys-and-prf/) (resident) key, and required [user verification](/concepts/passkeys-and-prf/#user-verification) (not configurable).

Challenges and the [user handle](/concepts/passkeys-and-prf/#user-handles) (`user.id`) are 32 random bytes generated per call, so each call creates a new passkey without overwriting existing ones.

If a failure occurs after creation completes, the new passkey remains on the authenticator and the thrown error carries its metadata in [`credential`](/reference/errors/#meraerror).

## See also

- [createSecretVaultWithNewPasskey](/reference/create-secret-vault-with-new-passkey/): create a passkey and vault with a fresh random salt.
- [Getting started](/getting-started/): the passkey-account flow built on this call.
