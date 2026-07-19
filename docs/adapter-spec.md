# Adapter Spec: Off-Chain Credential → On-Chain Compliant Transfer Claim

## Purpose

This project (EIP-712 signing, EAS attestations, TrustFrameworkRegistry, Bitstring Status
List) verifies **credentials** — "this issuer, who is accredited, says this subject holds
this claim, and hasn't revoked it." Project 1/2's `RWAToken` and `IdentityRegistry` need
**claims** — a boolean, on-chain, gas-cheap "is this address allowed to hold/receive this
token." This spec describes the adapter layer between the two, and why it isn't a trivial
1:1 mapping.

## The gap, concretely

`IdentityRegistry.isVerified(address)` in Project 1 is a flat boolean, set directly by an
agent calling `registerIdentity()`. That's fine for a project scoped to "we run our own KYC
and write the result on-chain ourselves." It doesn't scale to "we want to accept credentials
issued by *other* accredited parties" (a bank's KYC attestation, a government-issued
residency credential, a third-party accreditation service) without trusting a single
centralized registrar to manually re-attest everything.

ERC-3643's answer to this is [ONCHAINID](https://onchainid.com) (ERC-734/735): instead of a
flat boolean, each investor has their own identity contract holding a set of **claims**, each
one signed by a **claim issuer**, each with a **topic** (what kind of claim — KYC, AML,
accreditation, jurisdiction, etc.), and the token's compliance module checks for the
*presence of specific claim topics from trusted issuers*, not a single flag.

## The adapter, in three layers

### Layer 1 — Credential validity (this project)

`offchain/verify.ts`'s three-check flow answers: *is this specific credential currently
trustworthy?* Issuer accredited (via EAS attestation, gated by `TrustFrameworkRegistry`) →
status list hash matches → bit not revoked. This produces a boolean **off-chain**, cheaply
and without needing every check to happen on-chain per transfer.

### Layer 2 — Claim materialization (the adapter itself)

A relayer/agent role — call it the **claim materializer** — runs `verify.ts`'s logic
periodically (or on-demand, triggered by a transfer attempt) and, if the credential passes
all three checks, calls an ONCHAINID-style claim-issuance function:

```
identity.addClaim(
    topic: KYC_TOPIC,
    scheme: ECDSA,
    issuer: address(claimMaterializer),
    signature: <materializer's own signature over (identity, topic, data)>,
    data: abi.encode(credentialHash, validUntil),
    uri: statusListURL  // so a future verifier can re-check provenance
)
```

This is the crucial translation step: the **materializer's own key** signs the on-chain
claim, but only because it has already verified the underlying off-chain credential's EAS
attestation chain. The on-chain claim's trust ultimately traces back through the
materializer to the original accredited issuer — the materializer is a bridge, not an
independent source of trust. This mirrors exactly what a KYC provider's on-chain adapter
does in a live ERC-3643 deployment (e.g. how Tokeny's or Fractal's claim issuers work).

### Layer 3 — Transfer-time enforcement (Project 1/2's territory)

The token's compliance check (`Compliance.canTransfer()` in Project 1, or ERC-3643's
`ModularCompliance`) doesn't call out to EAS or fetch a status list file at transfer time —
that would be far too gas-expensive and slow. It only checks:
`identity.hasClaim(subject, KYC_TOPIC) && claimIssuerIsTrusted(claim.issuer)`, both cheap
storage reads. All the expensive off-chain verification work happened once, ahead of time,
in Layer 2 — transfer-time enforcement just consumes the result.

## Revocation propagation

This is where the status list actually earns its keep. If an issuer revokes a credential
(flips a bit, re-anchors), Layer 1's `verify.ts` starts returning `credential_revoked` on the
next check — but any claim already materialized on-chain in Layer 2 doesn't automatically
disappear. The materializer needs a periodic **claim revocation sweep**: re-run `verify.ts`
against every materialized claim's underlying credential, and call
`identity.removeClaim(...)` for anything that now fails. This introduces a **propagation
delay** between off-chain revocation and on-chain enforcement — bounded by how often the
sweep runs — which is a real operational tradeoff to size deliberately (e.g. hourly sweep vs.
real-time webhook-triggered sweep) rather than an oversight.

## Concretely wiring this into Project 1/2

To connect this project to the existing `RWAToken`/`IdentityRegistry`:

1. Replace `IdentityRegistry.registerIdentity()`'s direct agent call with a call made *by
   the claim materializer service*, only after it's run `verifyCredential()` from this
   project's `offchain/verify.ts` and gotten `passed: true`.
2. `IdentityRegistry.revokeIdentity()` becomes the sweep's tool — called automatically when
   a periodic re-check of a previously-verified credential comes back `passed: false`.
3. Project 1's flat boolean stays as the interface `Compliance.sol` reads from — no changes
   needed downstream of `IdentityRegistry`. The adapter only changes *what writes to it and
   why*, not the token or compliance contract's shape. This is intentional: it means Project
   1/2 can be built and tested (as they already have been) entirely independently of this
   credential-verification layer, and the two integrate through one narrow interface
   (`registerIdentity` / `revokeIdentity`) rather than a deep rewrite.

## What this spec deliberately does not cover

- Multi-topic claims (KYC + AML + accreditation as separate, independently-revocable claims)
  — v1 collapses everything the materializer checks into a single "verified" boolean, matching
  Project 1's existing `IdentityRegistry` shape. A real ONCHAINID integration would issue
  separate claims per topic.
- Claim issuer key rotation and multi-issuer trust (right now, "trusted issuer" == "the
  materializer's own key," which is itself a centralization point worth revisiting once this
  moves past a portfolio project).
