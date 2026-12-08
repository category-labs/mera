---
title: Use mera with React Native
description: Configure mera passkeys in a React Native app.
---

Use `reactNativeWebAuthnClient` from `@category-labs/mera/react-native-webauthn-client` to run [WebAuthn](https://www.w3.org/TR/webauthn-3/) passkey ceremonies in a React Native app.

Prerequisites:

- iOS 18 or later, or Android 9 or later, with a PRF-capable passkey provider ([authenticator support](/authenticator-support/)).
- An HTTPS host for the relying party ID (`rpId`).
- A `crypto.getRandomValues` polyfill on Hermes (Hermes does not provide it).

## Install the packages

```sh
npm install @category-labs/mera react-native-passkey
```

## Polyfill crypto.getRandomValues

This Expo example uses `expo-crypto`:

```sh
npx expo install expo-crypto
```

```ts
import { getRandomValues } from "expo-crypto";

if (typeof globalThis.crypto?.getRandomValues !== "function") {
  Object.defineProperty(globalThis, "crypto", {
    configurable: true,
    value: { ...globalThis.crypto, getRandomValues },
  });
}
```

Save the polyfill (for example as `src/polyfills.ts`) and import it before any code that imports mera:

```ts
// @filename: src/polyfills.ts
import { getRandomValues } from "expo-crypto";

if (typeof globalThis.crypto?.getRandomValues !== "function") {
  Object.defineProperty(globalThis, "crypto", {
    configurable: true,
    value: { ...globalThis.crypto, getRandomValues },
  });
}

// @filename: index.ts
// ---cut---
import "./src/polyfills";
```

## Link the app to the relying party domain

The relying party ID is the host the passkeys belong to. Use a host name without `https://` or a path. The host must list the app in the platform file below.

### iOS

Serve this JSON from `https://account.example.com/.well-known/apple-app-site-association`:

```json
{
  "webcredentials": {
    "apps": ["TEAM_ID.com.example.app"]
  }
}
```

Replace `TEAM_ID` with the Apple team ID and `com.example.app` with the bundle ID. Add this value under Associated Domains in Xcode:

```text
webcredentials:account.example.com
```

### Android

Serve this JSON from `https://account.example.com/.well-known/assetlinks.json`:

```json
[
  {
    "relation": [
      "delegate_permission/common.get_login_creds",
      "delegate_permission/common.handle_all_urls"
    ],
    "target": {
      "namespace": "android_app",
      "package_name": "com.example.app",
      "sha256_cert_fingerprints": ["SHA256_FINGERPRINT"]
    }
  }
]
```

Google Play services does not yet accept `get_login_creds` alone when it checks the relying party ID, so passkey creation fails with "RP ID cannot be validated" unless the file also lists `handle_all_urls`. Google's Digital Asset Links API caches its answer for an hour, so a change to the file can take that long to apply.

Replace the package name and fingerprint with those of the Android app. Include every certificate used to sign the app. For a local build, print the debug certificate with:

```sh
keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android
```

Both files must be public over HTTPS and return JSON without a redirect.

## Use the React Native WebAuthn client

`reactNativeWebAuthnClient` uses the iOS and Android API bindings from `react-native-passkey`. Pass it to each mera function that uses a passkey:

```ts
import {
  createPasskeyWithPrfOutput,
  getPasskeyPrfOutput,
} from "@category-labs/mera";
import { reactNativeWebAuthnClient } from "@category-labs/mera/react-native-webauthn-client";

const rpId = "account.example.com";

const created = await createPasskeyWithPrfOutput({
  rp: { id: rpId, name: "Example" },
  user: { name: "account@example.com", displayName: "Example account" },
  webAuthnClient: reactNativeWebAuthnClient,
});

const signedIn = await getPasskeyPrfOutput({
  rpId,
  webAuthnClient: reactNativeWebAuthnClient,
});
```

Both results contain a credential ID and PRF output. [Create passkey accounts](/recipes/create-passkey-accounts/) shows how to derive and use accounts from the PRF output.

An app can use this client or provide its own `WebAuthnClient`.

## Store the account locally (optional)

A mobile app can store the credential ID and PRF output in secure device storage gated by a biometric or device credential, restoring the account without another passkey prompt.

## See also

- [React Native mobile demo](https://github.com/category-labs/mera/tree/main/demos/mobile): a full app that stores the credential ID and PRF output in secure device storage.
- [WebAuthnClient](/reference/web-authn-client/): the client contract and React Native client errors.
- [Authenticator support](/authenticator-support/): browser and operating system support.
