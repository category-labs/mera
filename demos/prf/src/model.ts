import {
  createEd25519SigningSession,
  createSecp256k1SigningSession,
  deriveEvmPrivateKey,
  deriveSolanaPrivateKey,
  getEvmAddress,
  getSolanaAddress,
} from "@category-labs/mera";
import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { keccak_256 } from "@noble/hashes/sha3.js";
import { bytesToHex, concatBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { entropyToMnemonic } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english.js";

type ModelInputs = {
  rpId: string;
  salt: string;
  passkey: string;
};

type ModelResult = {
  entropyHex: string;
  mnemonic: string;
  fingerprint: Uint8Array;
  fingerprintHex: string;
  evmAddress: string;
  solanaAddress: string;
};

const DEFAULT_INPUTS: ModelInputs = {
  rpId: "mera.category.xyz",
  salt: "mera.prf.salt.v1",
  passkey: "blue-yubikey",
};

function evmAddressFromPrfOutput(prfOutput: Uint8Array): string {
  const privateKey = deriveEvmPrivateKey({ prfOutput, accountIndex: 0 });
  try {
    const session = createSecp256k1SigningSession({ privateKey });
    try {
      return getEvmAddress(session.publicKey);
    } finally {
      session.end();
    }
  } finally {
    privateKey.fill(0);
  }
}

function solanaAddressFromPrfOutput(prfOutput: Uint8Array): string {
  const privateKey = deriveSolanaPrivateKey({ prfOutput, accountIndex: 0 });
  try {
    const session = createEd25519SigningSession({ privateKey });
    try {
      return getSolanaAddress(session.publicKey);
    } finally {
      session.end();
    }
  } finally {
    privateKey.fill(0);
  }
}

function deriveModel(inputs: ModelInputs): ModelResult {
  const credentialMaterial = concatBytes(
    utf8ToBytes(inputs.rpId),
    new Uint8Array([0]),
    utf8ToBytes(inputs.passkey)
  );
  const credentialSecret = sha256(credentialMaterial);
  const entropy = hmac(sha256, credentialSecret, utf8ToBytes(inputs.salt));
  const fingerprint = keccak_256(entropy);

  return {
    entropyHex: bytesToHex(entropy),
    mnemonic: entropyToMnemonic(entropy, wordlist),
    fingerprint,
    fingerprintHex: bytesToHex(fingerprint),
    evmAddress: evmAddressFromPrfOutput(entropy),
    solanaAddress: solanaAddressFromPrfOutput(entropy),
  };
}

export type { ModelInputs, ModelResult };
export { DEFAULT_INPUTS, deriveModel };
