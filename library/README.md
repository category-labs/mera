# mera

Accounts on any chain and platform, from a passkey.

mera is a TypeScript library for creating accounts from a passkey. It derives 32 secret bytes from a passkey, turns them into standard account keys, and runs signing sessions. Storage, recovery, and product features such as funding stay under application control.

Developers can use mera to:

- create accounts from a passkey without a smart-account contract or custody service;
- recover an account on any device that has the passkey;
- export an account as a standard recovery phrase that wallet apps can import;
- encrypt an existing recovery phrase, private key, or other secret with a passkey;
- share the same passkey across web, iOS, and Android apps on the same domain.

## Supported platforms

- Web browsers
- Chrome extensions
- React Native on iOS 18 or later and Android 9 or later

Native apps can reuse mera passkeys through the platform's WebAuthn APIs.

See [authenticator support](https://mera.category.xyz/authenticator-support/) for browser and OS support.

## Documentation and demos

See the [mera documentation website](https://mera.category.xyz/) for installation, guides, compatibility, the security model, API reference, and live demos. The [passkey PRF model](https://mera.category.xyz/prf-demo/) shows how a passkey derives account keys.

## Status

mera is in preview; the API may change before version 1.0. Category Labs completed an internal security review. See the [security model](https://mera.category.xyz/concepts/security-model/) for details.

## Contributing

Issues and pull requests are welcome in the [mera repository](https://github.com/category-labs/mera). See the [contribution guide](https://github.com/category-labs/mera/blob/main/CONTRIBUTING.md) and [code of conduct](https://github.com/category-labs/mera/blob/main/CODE_OF_CONDUCT.md).

mera is developed by [Category Labs](https://github.com/category-labs).

## License

Licensed under either the [Apache License 2.0](https://github.com/category-labs/mera/blob/main/LICENSE-APACHE) or the [MIT License](https://github.com/category-labs/mera/blob/main/LICENSE-MIT), at the licensee's option.
