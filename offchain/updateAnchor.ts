/**
 * Week 4 script: publish/update the caller's status list anchor on-chain.
 * Must be called by an address the TrustFrameworkRegistry has accredited
 * as an attester, or this will revert with NotAccreditedAttester.
 *
 * Usage:
 *   ATTESTER_PRIVATE_KEY=0x... \
 *   STATUS_LIST_URL=https://your-host.example.com/statusList.v2.bin \
 *   STATUS_LIST_HASH=0x... \
 *   STATUS_LIST_VERSION=2 \
 *   tsx offchain/updateAnchor.ts
 */
import { ethers } from "ethers";
import { BASE_SEPOLIA_RPC_URL, DEPLOYED, requireEnv } from "./config.js";

const STATUS_LIST_ANCHOR_ABI = [
  "function updateAnchor(string calldata url, bytes32 hash, uint64 version) external",
  "function getAnchor(address attester) external view returns (tuple(string url, bytes32 hash, uint64 version, uint64 updatedAt))",
];

async function main() {
  const privateKey = requireEnv("ATTESTER_PRIVATE_KEY");
  const url = requireEnv("STATUS_LIST_URL");
  const hash = requireEnv("STATUS_LIST_HASH");
  const version = BigInt(requireEnv("STATUS_LIST_VERSION"));

  const provider = new ethers.JsonRpcProvider(BASE_SEPOLIA_RPC_URL);
  const signer = new ethers.Wallet(privateKey, provider);

  const statusListAnchor = new ethers.Contract(DEPLOYED.statusListAnchor, STATUS_LIST_ANCHOR_ABI, signer);

  console.log(`Anchoring status list: url=${url} hash=${hash} version=${version}`);
  const tx = await statusListAnchor.updateAnchor(url, hash, version);
  const receipt = await tx.wait();
  console.log(`Anchored in tx ${receipt.hash}`);

  const anchor = await statusListAnchor.getAnchor(signer.address);
  console.log("\nOn-chain anchor now reads:", anchor);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
