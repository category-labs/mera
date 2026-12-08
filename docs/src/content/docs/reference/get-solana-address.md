---
title: getSolanaAddress
description: Derives the base58-encoded Solana address for an Ed25519 public key.
---

Derives the Solana address for an Ed25519 public key: the public key itself, base58-encoded.

## Import

```ts
import { getSolanaAddress } from "@category-labs/mera";
```

## Usage

```ts
import {
  createEd25519SigningSession,
  getSolanaAddress,
} from "@category-labs/mera";

const session = createEd25519SigningSession({
  privateKey: crypto.getRandomValues(new Uint8Array(32)),
});

const address = getSolanaAddress(session.publicKey);
```

## Parameters

### publicKey

- Type: `Uint8Array`
- Required

A 32-byte Ed25519 public key.

## Returns

```ts
type ReturnType = string;
```

A base58-encoded 32-byte address.

## Errors

- [`INPUT_INVALID`](/reference/errors/#input_invalid): `publicKey` is not 32 bytes.

## See also

- [getEvmAddress](/reference/get-evm-address/): the EVM counterpart.
- [createEd25519SigningSession](/reference/create-ed25519-signing-session/): produces `session.publicKey`.
- [Keys and accounts](/concepts/entropy-keys-and-accounts/): how public keys become addresses.
