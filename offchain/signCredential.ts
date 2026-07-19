/**
 * Week 1 deliverable: produce an off-chain EIP-712 signature over a
 * Credential struct, using the exact same domain and type definition as
 * EIP712Verifier.sol, so `verifier.verify(cred, sig, expectedSigner)`
 * returns true on-chain.
 *
 * Usage:
 *   ISSUER_PRIVATE_KEY=0x... EIP712_VERIFIER_ADDRESS=0x... tsx offchain/signCredential.ts
 */
import { Wallet, keccak256, toUtf8Bytes } from "ethers";
import { requireEnv, BASE_SEPOLIA_CHAIN_ID, DEPLOYED } from "./config.js";

// Must match EIP712Verifier.sol's EIP712("TrustFrameworkCredential", "1") exactly.
const DOMAIN_NAME = "TrustFrameworkCredential";
const DOMAIN_VERSION = "1";

// Must match the Credential struct field order/types in EIP712Verifier.sol exactly -
// ethers derives the type hash from this definition, so any mismatch here silently
// produces a different digest than the contract expects.
const TYPES = {
  Credential: [
    { name: "subject", type: "address" },
    { name: "credentialHash", type: "bytes32" },
    { name: "issuedAt", type: "uint64" },
    { name: "expiresAt", type: "uint64" },
  ],
};

async function main() {
  const issuerPrivateKey = requireEnv("ISSUER_PRIVATE_KEY");
  const verifierAddress = process.env.EIP712_VERIFIER_ADDRESS ?? DEPLOYED.eip712Verifier;

  const wallet = new Wallet(issuerPrivateKey);

  const domain = {
    name: DOMAIN_NAME,
    version: DOMAIN_VERSION,
    chainId: BASE_SEPOLIA_CHAIN_ID,
    verifyingContract: verifierAddress,
  };

  // In a real flow, credentialHash would be keccak256 of the actual
  // credential payload (a VC JSON document, a claim set, etc). Here we hash
  // a placeholder string so the script is runnable standalone.
  const credentialHash = keccak256(toUtf8Bytes("example credential payload - replace with real VC hash"));

  const issuedAt = Math.floor(Date.now() / 1000);
  const expiresAt = issuedAt + 365 * 24 * 60 * 60; // 1 year

  const credential = {
    subject: "0x000000000000000000000000000000000000bEEF",
    credentialHash,
    issuedAt,
    expiresAt,
  };

  const signature = await wallet.signTypedData(domain, TYPES, credential);

  console.log("Signer (issuer address):", wallet.address);
  console.log("Credential:", credential);
  console.log("Signature:", signature);
  console.log("\nTo verify on-chain, call:");
  console.log(`  verifier.verify(credential, signature, "${wallet.address}")`);
  console.log("\nSelf-test reminder: change any single field above by even one bit and re-sign -");
  console.log("the resulting digest (and therefore signature) will be completely different, because");
  console.log("EIP-712 hashes the full structured data, not just a loosely-related summary of it.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
