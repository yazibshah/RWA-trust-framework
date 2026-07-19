/**
 * Week 2 deliverable: create an issuer accreditation attestation.
 *
 * Usage:
 *   DEPLOYER_PRIVATE_KEY=0x... \
 *   ISSUER_ADDRESS=0x... \
 *   ISSUER_DID=did:web:example.com \
 *   tsx offchain/attest.ts
 */
import { ethers } from "ethers";
import { EAS, SchemaEncoder } from "@ethereum-attestation-service/eas-sdk";
import { EAS_ADDRESS, BASE_SEPOLIA_RPC_URL, ISSUER_ACCREDITATION_SCHEMA, SCHEMA_UIDS, requireEnv } from "./config.js";

async function main() {
  const privateKey = requireEnv("DEPLOYER_PRIVATE_KEY");
  const issuerAddress = requireEnv("ISSUER_ADDRESS");
  const issuerDID = process.env.ISSUER_DID ?? "did:web:example.com";
  const assuranceLevel = Number(process.env.ASSURANCE_LEVEL ?? "2"); // e.g. 1=basic, 2=substantial, 3=high
  const validDays = Number(process.env.VALID_DAYS ?? "365");

  const provider = new ethers.JsonRpcProvider(BASE_SEPOLIA_RPC_URL);
  const signer = new ethers.Wallet(privateKey, provider);

  const eas = new EAS(EAS_ADDRESS);
  eas.connect(signer);

  const schemaEncoder = new SchemaEncoder(ISSUER_ACCREDITATION_SCHEMA);
  const validUntil = Math.floor(Date.now() / 1000) + validDays * 24 * 60 * 60;

  const encodedData = schemaEncoder.encodeData([
    { name: "issuerKey", value: issuerAddress, type: "address" },
    { name: "issuerDID", value: issuerDID, type: "string" },
    { name: "assuranceLevel", value: assuranceLevel, type: "uint8" },
    { name: "validUntil", value: validUntil, type: "uint64" },
  ]);

  console.log(`Attesting accreditation for issuer ${issuerAddress} (${issuerDID})`);
  console.log(`Assurance level: ${assuranceLevel}, valid until: ${new Date(validUntil * 1000).toISOString()}`);

  const tx = await eas.attest({
    schema: SCHEMA_UIDS.issuerAccreditation,
    data: {
      recipient: issuerAddress,
      expirationTime: 0n, // 0 = no EAS-level expiration; we track validUntil in the payload instead
      revocable: true,
      data: encodedData,
    },
  });

  const uid = await tx.wait();
  console.log(`\nAttestation UID: ${uid}`);
  console.log("Save this UID - you'll need it to revoke this specific attestation later.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
