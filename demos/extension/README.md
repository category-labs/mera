# mera Chrome side-panel demo

A Chrome 122+ side-panel paper-trading extension using mera passkey accounts.

## Build and install

Build mera from the repository root, then build the extension:

```sh
npm ci
npm run build
npm run build -w demos/extension
```

Open `chrome://extensions`, enable Developer mode, choose **Load unpacked**,
and select `demos/extension/dist`.

## Relying party setup

Chrome 122 or later lets an extension create and open passkeys for an HTTPS
host when the manifest grants that host:

```json
{
  "minimum_chrome_version": "122",
  "host_permissions": ["https://mera.category.xyz/*"]
}
```

Pass `mera.category.xyz` (without `https://` or a path) as `rp.id` on creation and `rpId` on sign-in. Passkey prompts open on that site so password managers that intercept WebAuthn requests (such as 1Password) can respond.

## Test

Run from the repository root:

```sh
npm test -w demos/extension
```

The suite builds the extension and tests its manifest, trades, passkey flows,
locking, and recovery timeout. Before merging, also test manually with a real
PRF-capable passkey, narrow widths, both panel sides, keyboard navigation, and
screen-reader labels.
