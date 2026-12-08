---
title: Secret vault format
description: The v1 PasskeySecretVault JSON contract, field by field.
---

A secret vault is a versioned JSON object containing one passkey-encrypted secret. Apps can store or transfer it unchanged. Only version 1 exists.

```json
{
  "version": 1,
  "credential": {
    "credentialId": "pQEuLYuJ9BF-Kd8ijY5oQw",
    "transports": ["internal", "hybrid"]
  },
  "prfSalt": "5iBEbmCBIF1MDVIGmirBg-XA0dcvNsSVUqiSCTuS_UM",
  "nonce": "9k8bYQxlIm-A9nQi",
  "ciphertext": "Zm9vYmFyYmF6cXV4…"
}
```

## Fields

### version

Always `1`. [parseSecretVault](/reference/parse-secret-vault/) rejects anything else.

### credential.credentialId

Credential ID of the passkey that unlocks the vault, as canonical unpadded [base64url](https://datatracker.ietf.org/doc/html/rfc4648#section-5). Used to restrict the unlock [assertion](/concepts/passkeys-and-prf/#ceremonies-and-prompts) to that passkey.

### credential.transports

Optional authenticator transports reported at passkey creation. When present, they hint to the browser how to reach the authenticator (such as a security key or phone).

### prfSalt

Random 32-byte PRF salt generated for this vault, as canonical unpadded base64url. Storing it lets a later assertion reproduce the same PRF output. The salt is not secret; reproducing the output still requires the passkey.

### nonce

The 12-byte [AES-GCM](/concepts/secret-vaults/#how-a-vault-works) nonce, as canonical unpadded base64url. Generated internally for each encryption.

### ciphertext

The AES-GCM ciphertext with its 16-byte authentication tag appended, as canonical unpadded base64url. Decryption checks the tag to detect tampering. The plaintext is the raw secret bytes.

## Fields not stored

The encryption key and the PRF output are never stored. The `rpId` is also absent; the unlock assertion supplies it.

The credential ID and salt are not passed as AES-GCM additional authenticated data, so decryption binds the vault only to its PRF output. Vaults that share a PRF output share an encryption key, which is why each vault gets a fresh random salt.

## See also

- [parseSecretVault](/reference/parse-secret-vault/): the validation boundary for stored JSON.
- [Secret vaults](/concepts/secret-vaults/): where the vault fits.
