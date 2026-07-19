/**
 * Week 2 deliverable: revoke a previously created attestation.
 *
 * Usage:
 *   DEPLOYER_PRIVATE_KEY=0x... ATTESTATION_UID=0x... tsx offchain/revoke.ts
 *
 * Self-test (per the roadmap): after running this, query the attestation
 * (e.g. via eas.getAttestation(uid)) and confirm `.revocationTime !== 0n` -
 * that's your "correctly reports it as untrusted" check.
 */
import { ethers } from "ethers";
import { EAS } from "@ethereum-attestation-service/eas-sdk";
import { EAS_ADDRESS, BASE_SEPOLIA_RPC_URL, SCHEMA_UIDS, requireEnv } from "./config.js";

async function main() {
  const privateKey = requireEnv("DEPLOYER_PRIVATE_KEY");
  const attestationUID = requireEnv("ATTESTATION_UID");

  const provider = new ethers.JsonRpcProvider(BASE_SEPOLIA_RPC_URL);
  const signer = new ethers.Wallet(privateKey, provider);

  const eas = new EAS(EAS_ADDRESS);
  eas.connect(signer);

  console.log(`Revoking attestation ${attestationUID}...`);

  const tx = await eas.revoke({
    schema: SCHEMA_UIDS.issuerAccreditation,
    data: { uid: attestationUID },
  });
  await tx.wait();

  console.log("Revoked.");

  // self-test: fetch it back and confirm revocationTime is now set
  const attestation = await eas.getAttestation(attestationUID);
  const isRevoked = attestation.revocationTime !== 0n;
  console.log(`\nSelf-test - revocationTime: ${attestation.revocationTime}`);
  console.log(isRevoked ? "✅ Correctly reports as revoked/untrusted." : "❌ Still shows as active - something's wrong.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
