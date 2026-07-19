/**
 * Week 4 deliverable: a minimal Bitstring Status List.
 *
 * A status list is just a bitmap - one bit per credential, indexed by
 * position, where bit=1 means "revoked." This script builds one, hashes
 * it (keccak256, to match what StatusListAnchor.sol expects), writes it
 * to disk, then flips one bit and re-hashes so you can see exactly how a
 * single revocation changes the anchor.
 *
 * Usage:
 *   tsx offchain/generateStatusList.ts
 */
import { keccak256 } from "ethers";
import { writeFileSync } from "node:fs";

const LIST_SIZE_BITS = 1024; // 1024 credential slots in this toy list
const LIST_SIZE_BYTES = LIST_SIZE_BITS / 8;

function newBitmap(): Uint8Array {
  return new Uint8Array(LIST_SIZE_BYTES); // all zero = nothing revoked
}

function setBit(bitmap: Uint8Array, index: number, value: 0 | 1) {
  const byteIndex = Math.floor(index / 8);
  const bitOffset = index % 8;
  if (value === 1) {
    bitmap[byteIndex] |= 1 << bitOffset;
  } else {
    bitmap[byteIndex] &= ~(1 << bitOffset);
  }
}

function getBit(bitmap: Uint8Array, index: number): 0 | 1 {
  const byteIndex = Math.floor(index / 8);
  const bitOffset = index % 8;
  return (bitmap[byteIndex] >> bitOffset) & 1 ? 1 : 0;
}

function hashBitmap(bitmap: Uint8Array): string {
  return keccak256(bitmap);
}

function main() {
  const CREDENTIAL_INDEX_TO_REVOKE = 42;

  // --- version 1: nothing revoked yet ---
  const bitmap = newBitmap();
  const hashV1 = hashBitmap(bitmap);
  writeFileSync("offchain/statusList.v1.bin", bitmap);

  console.log("=== Status List v1 (nothing revoked) ===");
  console.log("File: offchain/statusList.v1.bin");
  console.log("Hash:", hashV1);
  console.log(`Bit ${CREDENTIAL_INDEX_TO_REVOKE}:`, getBit(bitmap, CREDENTIAL_INDEX_TO_REVOKE));
  console.log();

  // --- version 2: flip one bit (revoke credential #42) ---
  setBit(bitmap, CREDENTIAL_INDEX_TO_REVOKE, 1);
  const hashV2 = hashBitmap(bitmap);
  writeFileSync("offchain/statusList.v2.bin", bitmap);

  console.log(`=== Status List v2 (credential #${CREDENTIAL_INDEX_TO_REVOKE} revoked) ===`);
  console.log("File: offchain/statusList.v2.bin");
  console.log("Hash:", hashV2);
  console.log(`Bit ${CREDENTIAL_INDEX_TO_REVOKE}:`, getBit(bitmap, CREDENTIAL_INDEX_TO_REVOKE));
  console.log();

  console.log("Hashes differ:", hashV1 !== hashV2);
  console.log("\nNext step: call statusListAnchor.updateAnchor(url, hashV2, 2) with the v2 hash -");
  console.log("any verifier that re-fetches the file and re-checks the hash will now see credential");
  console.log(`#${CREDENTIAL_INDEX_TO_REVOKE} as revoked, and verification for it will flip from pass to fail.`);
  console.log("\nSee offchain/updateAnchor.ts to push this hash on-chain, and offchain/verify.ts to");
  console.log("see the full three-check read flow that consumes it.");
}

main();
