// Shared configuration for all offchain scripts.
// Fill in the DEPLOYED_* addresses after running `forge script script/Deploy.s.sol`.

export const BASE_SEPOLIA_CHAIN_ID = 84532;
export const BASE_SEPOLIA_RPC_URL = process.env.BASE_SEPOLIA_RPC_URL ?? "https://sepolia.base.org";

// Base Sepolia predeploy addresses (same across all OP Stack chains that enable EAS,
// verified against docs.base.org/base-chain/network-information/base-contracts).
export const EAS_ADDRESS = "0x4200000000000000000000000000000000000021";
export const SCHEMA_REGISTRY_ADDRESS = "0x4200000000000000000000000000000000000020";

// Fill these in after deploying with script/Deploy.s.sol
export const DEPLOYED = {
  eip712Verifier: "0x0000000000000000000000000000000000dEaD",
  trustFrameworkRegistry: "0x0000000000000000000000000000000000dEaD",
  statusListAnchor: "0x0000000000000000000000000000000000dEaD",
};

// ---------------------------------------------------------------
// Schema definitions (Week 2)
// ---------------------------------------------------------------

/**
 * Issuer accreditation schema: attests that a given issuer key is
 * accredited to issue credentials, at what assurance level, and until when.
 */
export const ISSUER_ACCREDITATION_SCHEMA =
  "address issuerKey, string issuerDID, uint8 assuranceLevel, uint64 validUntil";

/**
 * Status list anchor schema: an on-chain-attested pointer to an off-chain
 * bitmap, mirroring what StatusListAnchor.sol stores directly in contract
 * storage. Registering this as an EAS schema (in addition to the direct
 * contract storage) demonstrates the same data modeled both ways - useful
 * if you want status list anchors to show up in EAS-native tooling
 * (EASScan, EAS GraphQL indexer) rather than requiring a bespoke read of
 * StatusListAnchor.sol's storage.
 */
export const STATUS_LIST_ANCHOR_SCHEMA = "string statusListURL, bytes32 statusListHash, uint64 version";

// Filled in by registerSchemas.ts after running it once
export const SCHEMA_UIDS = {
  issuerAccreditation: "0x0000000000000000000000000000000000000000000000000000000000000",
  statusListAnchor: "0x0000000000000000000000000000000000000000000000000000000000000",
};

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}
