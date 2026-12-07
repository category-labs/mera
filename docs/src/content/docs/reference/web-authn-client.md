---
title: WebAuthnClient
description: Adapter interface between mera's passkey functions and a platform's WebAuthn API.
---

`WebAuthnClient` adapts mera's passkey functions to a platform's [WebAuthn](https://www.w3.org/TR/webauthn-3/) API. For each ceremony, mera passes a typed request that the client translates and forwards to the platform.

The built-in browser client calls `navigator.credentials`. Apps on other platforms can provide a client that implements `createCredential` and `getCredential`.

## Members

```ts
import type { WebAuthnClient as MeraWebAuthnClient } from "@category-labs/mera";

// ---cut---
type WebAuthnClient = {
  readonly createCredential: (
    request: MeraWebAuthnClient.CreateCredentialRequest,
  ) => Promise<MeraWebAuthnClient.CreateCredentialResult>;
  readonly getCredential: (
    request: MeraWebAuthnClient.GetCredentialRequest,
  ) => Promise<MeraWebAuthnClient.GetCredentialResult>;
};
```

Related types: [`WebAuthnClient.CreateCredentialRequest`](#webauthnclientcreatecredentialrequest), [`WebAuthnClient.CreateCredentialResult`](#webauthnclientcreatecredentialresult), [`WebAuthnClient.GetCredentialRequest`](#webauthnclientgetcredentialrequest), and [`WebAuthnClient.GetCredentialResult`](#webauthnclientgetcredentialresult).

### WebAuthnClient.CreateCredentialRequest

The relying party, user, challenge, credential policy, optional excluded credentials, and PRF salt for a creation ceremony.

### WebAuthnClient.CreateCredentialResult

The new credential ID, reported transports, PRF support flag, and optional PRF output.

### WebAuthnClient.GetCredentialRequest

The relying party ID, challenge, optional allowed credential, PRF salt, and optional `immediate` flag for an assertion ceremony. A client without an immediate mode runs a normal assertion when `immediate` is set.

### WebAuthnClient.GetCredentialResult

The credential ID that answered and its optional PRF output.

## Contract

Requests and results use `Uint8Array` for binary values. When creation enables PRF without returning an output, mera calls `getCredential` with the same client and salt.

- A PRF output that is not 32 bytes rejects with [`PRF_UNAVAILABLE`](/reference/errors/#prf_unavailable).
- A [`MeraError`](/reference/errors/#meraerror) thrown by a client passes through unchanged; any other error is wrapped as [`PASSKEY_OPERATION_FAILED`](/reference/errors/#passkey_operation_failed) with the original error as `cause`.
- If `getCredential` fails during a creation fallback assertion, the thrown `MeraError` carries the created passkey in `credential` (preserving `code`, `message`, and `cause` when the client threw a `MeraError`).
- Built-in clients map cancelled ceremonies to [`PASSKEY_CANCELLED`](/reference/errors/#passkey_cancelled), and map matched `excludeCredentials` during creation to [`PASSKEY_EXISTS`](/reference/errors/#passkey_exists).

## Usage

```ts
import { getPasskeyPrfOutput } from "@category-labs/mera";
import { reactNativeWebAuthnClient } from "@category-labs/mera/react-native-webauthn-client";

const { prfOutput } = await getPasskeyPrfOutput({
  rpId: "account.example.com",
  webAuthnClient: reactNativeWebAuthnClient,
});
```

## reactNativeWebAuthnClient

The React Native client requires [react-native-passkey](https://github.com/f-23/react-native-passkey). It lives in a separate entry point, so the root package loads no React Native code.

Error mapping (with `cause` set to react-native-passkey's `PasskeyError`):

- [`PASSKEY_CANCELLED`](/reference/errors/#passkey_cancelled): `UserCancelled`, `TimedOut`, or `NoCredentials`.
- [`PASSKEY_EXISTS`](/reference/errors/#passkey_exists): `CredentialAlreadyExists` during creation when `excludeCredentials` is non-empty. When `excludeCredentials` is omitted or empty, `CredentialAlreadyExists` is left unmapped and surfaces as [`PASSKEY_OPERATION_FAILED`](/reference/errors/#passkey_operation_failed).

## See also

- [getPasskeyPrfOutput](/reference/get-passkey-prf-output/): the assertion that returns PRF output.
- [createPasskeyWithPrfOutput](/reference/create-passkey-with-prf-output/): the creation ceremony and its fallback assertion.
- [Use mera with React Native](/recipes/use-mera-with-react-native/): configure passkeys in a React Native app.
- [Authenticator support](/authenticator-support/): browser and operating system support.
- [Passkeys and the PRF extension](/concepts/passkeys-and-prf/): ceremonies, prompts, and user verification.
