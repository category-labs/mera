import type { Hash, Hex, LocalAccount, NonceManager, Signature } from "viem";
import {
  hashMessage,
  hashTypedData,
  hexToBytes,
  keccak256,
  serializeSignature,
  serializeTransaction,
  toHex,
} from "viem";
import { toAccount } from "viem/accounts";
import { hashAuthorization } from "viem/utils";
import { getEvmAddress } from "./chains/evm.js";
import type { Secp256k1SigningSession } from "./types.js";

/** Inputs for `toViemAccount`. */
type ToViemAccountOptions = {
  /** viem nonce manager forwarded to the account for automatic nonce handling. */
  nonceManager?: NonceManager | undefined;
};

/**
 * Adapts a secp256k1 signing session into a viem local account.
 *
 * Each signing method hashes its input with viem's own hashers and signs the
 * resulting 32-byte digest with `session.signDigest`, so signing never shows a
 * passkey prompt. The account's `address` is the EIP-55 checksummed address of
 * the session key, and `publicKey` is the 65-byte uncompressed public key as
 * hex.
 *
 * @param session - Live secp256k1 signing session that backs the account.
 * @param options - Adapter inputs.
 * @returns A viem local account with `source: "mera"` implementing
 * `signTransaction` (honoring a custom `serializer`), `signMessage` (EIP-191),
 * `signTypedData` (EIP-712), `signAuthorization` (EIP-7702), and raw-hash
 * `sign`.
 * @throws MeraError with code `SESSION_ENDED`, rejected from every signing
 * method after `session.end()` has been called.
 * @throws MeraError with code `INPUT_INVALID`, rejected from `sign` when
 * `hash` is not exactly 32 bytes.
 */
function toViemAccount(
  session: Secp256k1SigningSession,
  { nonceManager }: ToViemAccountOptions = {}
): LocalAccount<"mera"> {
  const address = getEvmAddress(session.publicKey);

  function signHash(hash: Hash): Signature {
    const { compact, recovery } = session.signDigest(hexToBytes(hash));
    return {
      r: toHex(compact.subarray(0, 32)),
      s: toHex(compact.subarray(32, 64)),
      // Legacy transaction serialization reads `v` (EIP-155); everything else
      // reads `yParity`, so the signature carries both.
      v: BigInt(27 + recovery),
      yParity: recovery,
    };
  }

  // The methods stay async even where they await nothing: viem expects
  // promises, and an async method turns a SESSION_ENDED throw into a rejection.
  const account = toAccount({
    address,
    nonceManager,
    async sign({ hash }) {
      return serializeSignature(signHash(hash));
    },
    async signAuthorization(authorization) {
      // AuthorizationRequest is a one-of union of `address` and its
      // `contractAddress` alias; exactly one is set, which TypeScript cannot
      // express across the union members.
      const contract = (authorization.contractAddress ??
        authorization.address) as Hex;
      const { chainId, nonce } = authorization;
      const signature = signHash(
        hashAuthorization({ address: contract, chainId, nonce })
      );
      return { address: contract, chainId, nonce, ...signature };
    },
    async signMessage({ message }) {
      return serializeSignature(signHash(hashMessage(message)));
    },
    async signTransaction(
      transaction,
      { serializer = serializeTransaction } = {}
    ) {
      // Drop any signature fields already on the transaction (e.g. from
      // parseTransaction) so serializer hashes the unsigned payload. EIP-4844
      // transactions also sign without sidecars; serializing the full
      // transaction below reattaches them.
      const unsignedTransaction = {
        ...transaction,
        r: undefined,
        s: undefined,
        v: undefined,
        yParity: undefined,
      } as typeof transaction;
      const signableTransaction =
        unsignedTransaction.type === "eip4844"
          ? { ...unsignedTransaction, sidecars: false as const }
          : unsignedTransaction;
      const signature = signHash(
        keccak256(await serializer(signableTransaction))
      );
      return serializer(transaction, signature);
    },
    async signTypedData(typedData) {
      return serializeSignature(signHash(hashTypedData(typedData)));
    },
  });

  return { ...account, publicKey: toHex(session.publicKey), source: "mera" };
}

export type { ToViemAccountOptions };
export { toViemAccount };
