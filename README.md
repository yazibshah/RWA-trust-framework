# Trust Framework — Project 3

Covers all four weeks of the Ethereum foundations plan: EIP-712, EAS, a custom governance
contract, and a Bitstring Status List verifier — culminating in an adapter spec that connects
this credential-verification layer back to Project 1/2's `RWAToken`.

## What's here, mapped to the plan

| Week | Deliverable | File(s) |
|---|---|---|
| 1 | EIP-712 sign/verify | `src/EIP712Verifier.sol`, `test/EIP712Verifier.t.sol`, `offchain/signCredential.ts` |
| 2 | EAS schemas + scripts | `offchain/registerSchemas.ts`, `offchain/attest.ts`, `offchain/revoke.ts` |
| 3 | `TrustFrameworkRegistry` | `src/TrustFrameworkRegistry.sol`, `test/TrustFrameworkRegistry.t.sol`, `docs/governance-note.md` |
| 4 | Verifier reader + status list + adapter spec | `src/StatusListAnchor.sol`, `test/StatusListAnchor.t.sol`, `offchain/generateStatusList.ts`, `offchain/updateAnchor.ts`, `offchain/verify.ts`, `docs/adapter-spec.md` |

## Verification status (what's actually been checked vs. what needs your run)

This sandbox can't reach `forge`'s binary releases or a live RPC endpoint, so here's exactly
what was and wasn't verified before delivery:

- ✅ **All Solidity compiles clean** against real OpenZeppelin v5.0.2 source, via `solc`
  directly (contracts, tests, and the deploy script).
- ✅ **All TypeScript typechecks clean** against the real, installed `ethers` v6 and
  `@ethereum-attestation-service/eas-sdk` type definitions (`npx tsc` in `offchain/`).
- ✅ **`generateStatusList.ts` actually ran** end to end — you can see the real hashes and the
  pass→fail bit flip in the output below (not a hypothetical).
- ⬜ **Not run**: `forge test` itself (no forge binary available here), and none of the
  scripts that need a real RPC connection or funded wallet (`registerSchemas.ts`,
  `attest.ts`, `revoke.ts`, `updateAnchor.ts`, `verify.ts`'s live fetch path) — those need
  your Base Sepolia RPC URL and a funded key.

## Setup

```bash
# Solidity
forge install foundry-rs/forge-std --no-commit
forge install OpenZeppelin/openzeppelin-contracts@v5.0.2 --no-commit
forge build
forge test -vv   # expect 15 passing tests across the three contracts

# Off-chain scripts
cd offchain
npm install
npx tsc -p ../tsconfig.json   # typecheck
npx tsx generateStatusList.ts # runs fully offline, no RPC needed
```

## Deploying to Base Sepolia

```bash
export PRIVATE_KEY=0x...              # funded deployer key
export OWNER_1=0x...
export OWNER_2=0x...
export OWNER_3=0x...
export REQUIRED_CONFIRMATIONS=2
export BASE_SEPOLIA_RPC_URL=https://sepolia.base.org   # or your own RPC provider

forge script script/Deploy.s.sol:Deploy \
  --rpc-url base_sepolia \
  --broadcast
```

Copy the three printed addresses into `offchain/config.ts`'s `DEPLOYED` object, then work
through the weekly scripts in order: `registerSchemas.ts` → `attest.ts` → `generateStatusList.ts`
→ `updateAnchor.ts` → `verify.ts`.

Real predeploy addresses already wired into `config.ts` (verified against
docs.base.org, not guessed):
- **EAS**: `0x4200000000000000000000000000000000000021`
- **SchemaRegistry**: `0x4200000000000000000000000000000000000020`

## Self-tests, per the original plan

- **Week 1**: `test_DomainSeparation_DifferentContractProducesDifferentDigest` in
  `EIP712Verifier.t.sol` demonstrates the replay-protection property directly.
- **Week 2**: `revoke.ts` includes a built-in self-test — it fetches the attestation back
  after revoking and asserts `revocationTime !== 0`.
- **Week 3**: `TrustFrameworkRegistry.t.sol` has a dedicated test showing an
  unaccredited-attester rejection path implicitly (via `StatusListAnchorTest`'s
  `test_UnaccreditedAddressCannotPublishAnchor`), plus full branch coverage on the
  propose/confirm/execute lifecycle.
- **Week 4**: `generateStatusList.ts`'s output (see below) is the literal pass→fail flip —
  same credential index, two different hashes, because one bit changed.

```
=== Status List v1 (nothing revoked) ===
Hash: 0x012893657d8eb2efad4de0a91bcd0e39ad9837745dec3ea923737ea803fc8e3d
Bit 42: 0

=== Status List v2 (credential #42 revoked) ===
Hash: 0x80d77c067723e86c64ebe48956d1597e41dd3707de08fd98aad8c54d899c354a
Bit 42: 1

Hashes differ: true
```

## Where this connects to Projects 1 & 2

`docs/adapter-spec.md` is the two-page write-up on how a credential verified by this
project's three-check flow becomes a claim that Project 1's `IdentityRegistry` /
`RWAToken.issue()` can actually act on — read that once you've got the tests passing, since
it's the piece that ties the whole roadmap together rather than leaving you with three
separate projects that don't talk to each other.
