/**
 * Week 4 deliverable: the verifier reader. This is the module a relying
 * party would actually run to answer "should I trust this credential?"
 * It performs exactly three checks, in order, short-circuiting on the
 * first failure:
 *
 *   1. Is the credential's issuer accredited, and is that accreditation
 *      still valid (not expired, not revoked)?
 *   2. Does the on-chain status-list anchor's hash match the file we
 *      actually fetched? (i.e. are we looking at the real, un-tampered
 *      status list, not a stale or forged copy?)
 *   3. Is the credential's specific bit in that bitmap clear (not revoked)?
 *
 * Usage:
 *   tsx offchain/verify.ts \
 *     --issuer 0xIssuerAddress \
 *     --attestationUID 0x... \
 *     --credentialIndex 42
 */
import { ethers, keccak256 } from "ethers";
import { EAS, SchemaEncoder } from "@ethereum-attestation-service/eas-sdk";
import { EAS_ADDRESS, BASE_SEPOLIA_RPC_URL, DEPLOYED, ISSUER_ACCREDITATION_SCHEMA } from "./config.js";

const STATUS_LIST_ANCHOR_ABI = [
  "function getAnchor(address attester) external view returns (tuple(string url, bytes32 hash, uint64 version, uint64 updatedAt))",
];

const TRUST_REGISTRY_ABI = ["function isAccreditedAttester(address) external view returns (bool)"];

export interface VerificationResult {
  passed: boolean;
  failedAt?: "issuer_accreditation" | "status_list_hash_mismatch" | "credential_revoked";
  reason?: string;
}

interface VerifyArgs {
  issuerAddress: string; // the address that signed the credential
  accreditationAttestationUID: string; // EAS attestation UID for the issuer's accreditation
  statusListAttesterAddress: string; // whose anchor to check (often == issuerAddress)
  credentialIndex: number; // this credential's bit position in the status list
}

async function verifyCredential(args: VerifyArgs): Promise<VerificationResult> {
  const provider = new ethers.JsonRpcProvider(BASE_SEPOLIA_RPC_URL);

  // ---------------------------------------------------------------
  // Check 1: issuer accreditation valid and unexpired
  // ---------------------------------------------------------------
  const eas = new EAS(EAS_ADDRESS);
  eas.connect(provider);

  const attestation = await eas.getAttestation(args.accreditationAttestationUID);

  if (attestation.revocationTime !== 0n) {
    return { passed: false, failedAt: "issuer_accreditation", reason: "Accreditation attestation was revoked." };
  }

  const schemaEncoder = new SchemaEncoder(ISSUER_ACCREDITATION_SCHEMA);
  const decoded = schemaEncoder.decodeData(attestation.data);
  const decodedMap = Object.fromEntries(decoded.map((d) => [d.name, d.value.value]));

  const issuerKey = String(decodedMap.issuerKey).toLowerCase();
  const validUntil = BigInt(decodedMap.validUntil as string | number | bigint);
  const nowSeconds = BigInt(Math.floor(Date.now() / 1000));

  if (issuerKey !== args.issuerAddress.toLowerCase()) {
    return {
      passed: false,
      failedAt: "issuer_accreditation",
      reason: "Attestation's issuerKey does not match the credential's actual signer.",
    };
  }

  if (nowSeconds > validUntil) {
    return { passed: false, failedAt: "issuer_accreditation", reason: "Accreditation has expired (validUntil passed)." };
  }

  // Also confirm the attester who *made* this accreditation attestation is
  // itself in the TrustFrameworkRegistry allowlist - otherwise anyone could
  // attest a fake accreditation using the right schema.
  const registry = new ethers.Contract(DEPLOYED.trustFrameworkRegistry, TRUST_REGISTRY_ABI, provider);
  const attesterIsAccredited: boolean = await registry.isAccreditedAttester(attestation.attester);
  if (!attesterIsAccredited) {
    return {
      passed: false,
      failedAt: "issuer_accreditation",
      reason: "The accreditation attestation itself was made by a non-accredited attester.",
    };
  }

  // ---------------------------------------------------------------
  // Check 2: status list hash on-chain matches the fetched file
  // ---------------------------------------------------------------
  const statusListAnchor = new ethers.Contract(DEPLOYED.statusListAnchor, STATUS_LIST_ANCHOR_ABI, provider);
  const anchor = await statusListAnchor.getAnchor(args.statusListAttesterAddress);

  const response = await fetch(anchor.url);
  const fileBytes = new Uint8Array(await response.arrayBuffer());
  const fetchedHash = keccak256(fileBytes);

  if (fetchedHash.toLowerCase() !== anchor.hash.toLowerCase()) {
    return {
      passed: false,
      failedAt: "status_list_hash_mismatch",
      reason: `Fetched file hash (${fetchedHash}) does not match on-chain anchor (${anchor.hash}). File may be stale, corrupted, or tampered with.`,
    };
  }

  // ---------------------------------------------------------------
  // Check 3: credential's bit in the bitmap = not revoked
  // ---------------------------------------------------------------
  const byteIndex = Math.floor(args.credentialIndex / 8);
  const bitOffset = args.credentialIndex % 8;
  const isRevoked = ((fileBytes[byteIndex] >> bitOffset) & 1) === 1;

  if (isRevoked) {
    return {
      passed: false,
      failedAt: "credential_revoked",
      reason: `Bit ${args.credentialIndex} is set - this credential has been revoked.`,
    };
  }

  return { passed: true };
}

async function main() {
  // Example invocation - replace with real values from your deployment.
  const result = await verifyCredential({
    issuerAddress: process.env.VERIFY_ISSUER_ADDRESS ?? "0x0000000000000000000000000000000000dEaD",
    accreditationAttestationUID: process.env.VERIFY_ATTESTATION_UID ?? "0x00",
    statusListAttesterAddress: process.env.VERIFY_ATTESTER_ADDRESS ?? "0x0000000000000000000000000000000000dEaD",
    credentialIndex: Number(process.env.VERIFY_CREDENTIAL_INDEX ?? "42"),
  });

  if (result.passed) {
    console.log("✅ Credential verified: issuer accredited, status list authentic, not revoked.");
  } else {
    console.log(`❌ Verification failed at step "${result.failedAt}": ${result.reason}`);
  }
}

// Run directly, or import { verifyCredential } elsewhere (e.g. wired into RWAToken's
// compliance layer per docs/adapter-spec.md).
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

export { verifyCredential };
