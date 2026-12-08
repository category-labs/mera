---
title: Passkey accounts
description: Accounts derived from a passkey with no stored secret.
---

A passkey account derives its keys from a passkey's 32-byte [PRF output](/concepts/passkeys-and-prf/). Because mera uses a fixed salt, each [ceremony](/concepts/passkeys-and-prf/#ceremonies-and-prompts) reproduces the same keys on every synced device without storing a secret. mera derives keys using standard HD [derivation](/concepts/entropy-keys-and-accounts/), or an app can apply its own scheme to the 32 bytes.

## Losing the passkey

The accounts may be unrecoverable if the passkey is deleted, not synced, tied to a lost provider account, unavailable under the app's `rpId` after a domain migration, or [overwritten](/concepts/passkeys-and-prf/#user-handles) by a second passkey with the same user handle. Recovery then depends on an app-provided export, import, or backup path, taken while the passkey still works.

## When the secret already exists

An existing recovery phrase or private key cannot become a passkey account because passkey accounts derive from the passkey itself. To protect an existing secret with a passkey, encrypt it in a [secret vault](/concepts/secret-vaults/).

## See also

- [Keys and accounts](/concepts/entropy-keys-and-accounts/): the derivation pipeline behind passkey accounts.
- [Create passkey accounts](/recipes/create-passkey-accounts/): the pattern in code, with numbered accounts and credential pinning.
- [Secret vaults](/concepts/secret-vaults/): the advanced pattern for secrets that exist on their own.
- [getPasskeyPrfOutput](/reference/get-passkey-prf-output/): the ceremony and the fixed salt behind the stability.
- [deriveEvmPrivateKey](/reference/derive-evm-private-key/) and [deriveSolanaPrivateKey](/reference/derive-solana-private-key/): the derivation paths for EVM and Solana accounts.
- [Security model](/concepts/security-model/): what a domain migration breaks.
