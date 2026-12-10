---
title: mera
description: A wagmi connector for passkey accounts.
---

Creates a [wagmi](https://wagmi.sh) connector for a [passkey account](/concepts/passkey-accounts/). Connecting prompts for a passkey. By default, each signing request prompts again and ends its [signing session](/concepts/signing-sessions/) when done, so no key stays in memory between requests. Exported from `@category-labs/mera/wagmi`, which requires `@wagmi/core` (`^3.0.0`) and `viem` (`^2.57.18`) as optional peer dependencies.

## Import

```ts
import { mera } from "@category-labs/mera/wagmi";
```

## Usage

```ts
import { mera } from "@category-labs/mera/wagmi";
import { connect, createConfig, http } from "@wagmi/core";
import { sepolia } from "viem/chains";

const config = createConfig({
  chains: [sepolia],
  connectors: [mera({ rp: { id: "account.example.com", name: "Example" } })],
  transports: { [sepolia.id]: http() },
});
const [passkey] = config.connectors;

await connect(config, { connector: passkey });
```

## Parameters

### options.rp

- Type: `{ id: string; name: string }`
- Required

Relying party the passkeys belong to. `rp.name` is shown when `connect` creates a passkey.

### options.accountIndex

- Type: `number`
- Optional; defaults to 0

Account number passed to [deriveEvmPrivateKey](/reference/derive-evm-private-key/). An integer from 0 to 2³¹ − 1.

### options.webAuthnClient

- Type: `WebAuthnClient`
- Optional; defaults to the built-in browser client

Client that runs the ceremonies. [WebAuthnClient](/reference/web-authn-client/) covers supplying one for a runtime without `navigator.credentials`.

### options.keepSessionOpen

- Type: `boolean`
- Optional; defaults to `false`

Keeps the [signing session](/concepts/signing-sessions/#how-long-to-keep-a-session) open after connecting (or after the first signing request following a page reload), so later requests sign without a prompt. The derived key stays in memory until `disconnect`, connecting another account, or page unload.

## Returns

A wagmi `CreateConnectorFn` for a connector with the id `"mera"` and the name `"Passkey"`.

### connect

- `connect({ connector })`: prompts for any passkey for the relying party and connects its account.
- `connect({ connector, create: { user, excludeCredentials } })`: creates a passkey with the `user` and optional `excludeCredentials` accepted by [createPasskeyWithPrfOutput](/reference/create-passkey-with-prf-output/), then connects its account. Runs one ceremony, or two on authenticators that evaluate PRF only on assertion. If the second prompt is dismissed, the new passkey stays on the authenticator for a later `connect`, and the rejection's `cause` is the [`MeraError`](/reference/errors/#meraerror) carrying its metadata in `credential`.
- `connect({ connector, immediate: true })`: requests only passkeys already on this device, rejecting with `UserRejectedRequestError` if none exist. [getPasskeyPrfOutput](/reference/get-passkey-prf-output/#notes) lists which runtimes support immediate requests.

Reconnecting after a page reload restores the stored account without a prompt. Signing requests run sequentially, each prompting for the stored credential (or reusing the open session when `keepSessionOpen` is `true`, prompting only once after a reload). If a passkey derives a different address than the stored one, the request rejects with `UnauthorizedProviderError` (code 4100).

### getCredential

Returns the connected account's `PasskeyCredentialMetadata` (`credentialId`, plus `transports` when available), or `undefined` when disconnected. Available after `connect` or `reconnect` (including with `storage: null`) until `disconnect`.

### Provider

The provider that `getProvider` returns answers these methods:

- `eth_accounts`, `eth_requestAccounts`, and `eth_chainId`.
- `wallet_switchEthereumChain`, for the config's chains.
- `personal_sign` and `eth_signTypedData_v4`.
- `eth_sendTransaction`, for legacy, EIP-2930, and EIP-1559 transactions. viem fills, signs, and sends each one through the config's transport for the current chain, or the chain's default RPC when the config has none. Transactions sent at the same time get consecutive nonces.

Other `eth_sign*`, `personal_*`, and `wallet_*` methods reject with `MethodNotSupportedRpcError` (code -32004), including EIP-5792 `wallet_sendCalls` (viem's `sendCalls` with `experimental_fallback: true` sends individual transactions instead).

Requests reject with `InvalidParamsRpcError` (code -32602) before prompting when a transaction includes blobs, an EIP-7702 authorization, or non-standard fields, or when a transaction or typed data's domain `chainId` does not match the active chain. All other RPC methods forward to the transport.

## Errors

- [`INPUT_INVALID`](/reference/errors/#input_invalid): `accountIndex` is not an integer from 0 to 2³¹ − 1 (thrown when calling `mera`), `connect` receives both `create` and `immediate`, or `create.excludeCredentials` has an empty or non-canonical `credentialId`.

A dismissed or timed-out prompt rejects with viem's `UserRejectedRequestError` (code 4001). Browsers also throw `NotAllowedError` when the page lacks focus or runs in a cross-origin iframe without [WebAuthn](https://www.w3.org/TR/webauthn-3/) permissions, which maps to the same error.

Other ceremony errors reject `connect` directly with `MeraError` (such as [`PASSKEY_EXISTS`](/reference/errors/#passkey_exists), [`PRF_UNAVAILABLE`](/reference/errors/#prf_unavailable), or [`PASSKEY_OPERATION_FAILED`](/reference/errors/#passkey_operation_failed)). Signing requests run through viem, which wraps `MeraError` in its own error; `error.walk((cause) => cause instanceof MeraError)` returns the underlying `MeraError`.

## Notes

The connector stores the address, credential metadata, `rp.id`, and `accountIndex` (never key material) under `mera.account` in wagmi's configured storage. Reconnecting ignores records for a different `rp.id` or `accountIndex`, and `disconnect` removes the record. With `storage: null`, the connection lasts until page unload.

The connector starts on the config's first chain after a page reload.

## See also

- [Use mera with wagmi](/recipes/use-mera-with-wagmi/): creating, signing in, signing, and disconnecting.
- [toViemAccount](/reference/to-viem-account/): a viem account for an app without wagmi.
- [deriveEvmPrivateKey](/reference/derive-evm-private-key/): the derivation behind the account.
- [Signing sessions](/concepts/signing-sessions/): how long a session holds the key.
