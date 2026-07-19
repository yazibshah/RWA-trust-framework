/**
 * Week 2 deliverable: register the two schemas this project needs on Base
 * Sepolia's EAS SchemaRegistry.
 *
 * Usage:
 *   DEPLOYER_PRIVATE_KEY=0x... tsx offchain/registerSchemas.ts
 *
 * After running, copy the two printed schema UIDs into config.ts's
 * SCHEMA_UIDS so attest.ts / revoke.ts can reference them.
 */
import { ethers } from "ethers";
import { SchemaRegistry } from "@ethereum-attestation-service/eas-sdk";
import {
  SCHEMA_REGISTRY_ADDRESS,
  BASE_SEPOLIA_RPC_URL,
  ISSUER_ACCREDITATION_SCHEMA,
  STATUS_LIST_ANCHOR_SCHEMA,
  requireEnv,
} from "./config.js";

async function registerSchema(
  schemaRegistry: SchemaRegistry,
  schema: string,
  label: string,
  resolverAddress: string,
  revocable: boolean
) {
  console.log(`Registering "${label}" schema: ${schema}`);
  const tx = await schemaRegistry.register({ schema, resolverAddress, revocable });
  const uid = await tx.wait();
  console.log(`  -> UID: ${uid}\n`);
  return uid;
}

async function main() {
  const privateKey = requireEnv("DEPLOYER_PRIVATE_KEY");
  const provider = new ethers.JsonRpcProvider(BASE_SEPOLIA_RPC_URL);
  const signer = new ethers.Wallet(privateKey, provider);

  const schemaRegistry = new SchemaRegistry(SCHEMA_REGISTRY_ADDRESS);
  schemaRegistry.connect(signer);

  const NO_RESOLVER = ethers.ZeroAddress;

  const issuerAccreditationUID = await registerSchema(
    schemaRegistry,
    ISSUER_ACCREDITATION_SCHEMA,
    "Issuer Accreditation",
    NO_RESOLVER,
    true // revocable - accreditation can be pulled
  );

  const statusListAnchorUID = await registerSchema(
    schemaRegistry,
    STATUS_LIST_ANCHOR_SCHEMA,
    "Status List Anchor",
    NO_RESOLVER,
    true // revocable - superseded by re-anchoring, but keep revocable for completeness
  );

  console.log("Copy these into config.ts SCHEMA_UIDS:");
  console.log(`  issuerAccreditation: "${issuerAccreditationUID}",`);
  console.log(`  statusListAnchor: "${statusListAnchorUID}",`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
