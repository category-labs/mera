---
title: parseSecretVault
description: Parses and validates untrusted secret-vault JSON or objects.
---

Parses and validates untrusted vault data into the typed `PasskeySecretVault` the other vault functions accept.

## Import

```ts
import { parseSecretVault } from "@category-labs/mera";
```

## Usage

```ts
import { parseSecretVault } from "@category-labs/mera";

// ---cut---
const vault = parseSecretVault(localStorage.getItem("vault"));
```

## Parameters

### value

- Type: `unknown`
- Required

JSON text or an untrusted object. Strings are parsed as JSON first; objects are validated directly. Any other value (including `null`) throws.

## Returns

```ts
import type { PasskeySecretVault } from "@category-labs/mera";

type ReturnType = PasskeySecretVault;
```

A validated vault with `version`, `credential`, `prfSalt`, `nonce`, and `ciphertext`. Binary fields are checked for canonical unpadded base64url and required lengths (32-byte salt, 12-byte nonce, ciphertext at least 16 bytes for the GCM tag). Unknown fields are stripped. The [secret vault format](/reference/secret-vault-format/) page documents every field.

## Errors

- [`VAULT_FORMAT_INVALID`](/reference/errors/#vault_format_invalid)

## See also

- [Secret vault format](/reference/secret-vault-format/): the v1 schema this function enforces.
- [Encrypt an existing secret with a passkey](/recipes/use-an-existing-secret/): parse-then-unlock in context.
