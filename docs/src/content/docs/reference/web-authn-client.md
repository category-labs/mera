---
title: WebAuthnClient
description: An abstraction layer between mera's passkey functions and a platform's WebAuthn API.
---

`WebAuthnClient` is the abstraction layer between mera's passkey functions and a platform's [WebAuthn](https://www.w3.org/TR/webauthn-3/) API. For each call, mera builds a request that the client converts to the platform's format and sends to the API.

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

Requests and results use `Uint8Array` for binary values. When creation enables PRF but returns no output, mera calls `getCredential` with the same client and salt.

A PRF output that is not 32 bytes fails with [`PRF_UNAVAILABLE`](/reference/errors/#prf_unavailable). A [`MeraError`](/reference/errors/#meraerror) that a client throws reaches the caller unchanged, and anything else surfaces as [`PASSKEY_OPERATION_FAILED`](/reference/errors/#passkey_operation_failed) with the original error as its `cause`. When `getCredential` rejects during a creation's fallback assertion, the thrown `MeraError` also carries the created passkey as `credential`, copying a client-thrown `MeraError` with the same `code`, `message`, and `cause`. The built-in clients reject a cancelled ceremony with [`PASSKEY_CANCELLED`](/reference/errors/#passkey_cancelled) and reject creation with [`PASSKEY_EXISTS`](/reference/errors/#passkey_exists) when `excludeCredentials` is non-empty and the authenticator reports a matched excluded credential.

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

The client rejects with [`PASSKEY_CANCELLED`](/reference/errors/#passkey_cancelled) when react-native-passkey reports `UserCancelled`, `TimedOut`, or `NoCredentials`, and rejects creation with [`PASSKEY_EXISTS`](/reference/errors/#passkey_exists) when `excludeCredentials` is non-empty and react-native-passkey reports `CredentialAlreadyExists`. With an omitted or empty `excludeCredentials`, `CredentialAlreadyExists` is left unmapped and surfaces through the passkey API as [`PASSKEY_OPERATION_FAILED`](/reference/errors/#passkey_operation_failed). In all of these `MeraError` rejections, the `cause` is react-native-passkey's `PasskeyError`.

## See also

- [getPasskeyPrfOutput](/reference/get-passkey-prf-output/): the assertion that returns PRF output.
- [createPasskeyWithPrfOutput](/reference/create-passkey-with-prf-output/): the creation ceremony and its fallback assertion.
- [Use mera with React Native](/recipes/use-mera-with-react-native/): configure passkeys in a React Native app.
- [Authenticator support](/authenticator-support/): browser and operating system support.
- [Passkeys and the PRF extension](/concepts/passkeys-and-prf/): ceremonies, prompts, and user verification.
