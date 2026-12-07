---
title: Use mera with Chrome extensions
description: Choose the relying party ID and the page that runs passkey ceremonies in a Chrome extension.
---

Chrome extensions need two decisions when integrating mera: which relying party ID to bind passkeys to, and which page runs the [WebAuthn](https://www.w3.org/TR/webauthn-3/) ceremony.

## Choose the relying party ID

An extension can use its own extension ID or the host of a website, such as `account.example.com`.

With the **extension ID**, the passkeys work only inside the extension; a website or a mobile app cannot use them. The ID must also never change.

With a **host**, the same passkeys work on the website and in the extension. Chrome 122 and later let the extension use them when the manifest lists that exact host:

```json
{
  "minimum_chrome_version": "122",
  "host_permissions": ["https://account.example.com/*"]
}
```

## Choose where the ceremony runs

The ceremony runs on an extension page or on a page of the relying party's website.

On an extension page, Chrome shows its own passkey prompt, which website-intercepting password managers (such as 1Password) never see. As of 2026-08, extension pages offer only Chrome's password manager and Apple Passwords, and side-panel prompts often fail to appear and hang.

On the relying party's website, the extension opens a tab that runs the ceremony and returns the [PRF output](/concepts/passkeys-and-prf/) via `postMessage`, letting password managers respond. Because the PRF output crosses a message channel, both sides must pin the other's origin. The extension accepts messages only from the website origin and the window it opened:

```ts
const passkeyWindow = window.open("https://account.example.com/passkey");

window.addEventListener("message", (event) => {
  if (event.origin !== "https://account.example.com") return;
  if (event.source !== passkeyWindow) return;
});
```

The page posts only to the extension's origin, with the extension ID as a fixed string:

```ts
declare const prfOutput: Uint8Array;
// ---cut---
window.opener.postMessage(prfOutput, "chrome-extension://EXTENSION_ID");
```

## The demo

The [Chrome extension demo](https://github.com/category-labs/mera/tree/main/demos/extension) binds passkeys to `mera.category.xyz`. From the side panel, it opens a page on that host and receives the PRF output with `postMessage`. A `key` in the demo manifest fixes the extension ID, and the page posts only to that ID.

## See also

- [Create passkey accounts](/recipes/create-passkey-accounts/): derive and use accounts from the PRF output.
- [Authenticator support](/authenticator-support/): browser and operating system support.
