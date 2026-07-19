# TrustFrameworkRegistry — Governance Note

## Who controls the owner key(s)

`TrustFrameworkRegistry` is controlled by a 2-of-3 multisig baked directly into the contract
(not a Gnosis Safe — see "Why not just use Safe" below). For this testnet deployment, the
three owner addresses should be:

1. **Deployer / project lead** — the address that runs `script/Deploy.s.sol`.
2. **A second team member or a separate hardware-backed key** — genuinely independent of (1),
   not just a second hot wallet controlled by the same person from the same laptop.
3. **A held-in-reserve recovery key** — kept offline, used only if one of the first two is
   lost or compromised.

For a real production deployment, all three should be independently-controlled keys, ideally
with at least the recovery key on a hardware wallet. The whole point of 2-of-3 is that no
single compromised device or person can unilaterally add or remove an attester — compromise
of *one* key does nothing on its own.

## What the owner key controls

Owners can only do two things: propose adding an accredited attester, and propose removing
one. There is no arbitrary-call / upgrade capability — this is deliberate. If an owner key
set were compromised, the blast radius is "attacker can accredit or deaccredit attesters,"
not "attacker can execute arbitrary code as this contract." Compare this to a general-purpose
multisig (e.g. a Safe used as the owner of an upgradeable proxy), where a compromised
multisig can be far more damaging.

## How rotation works

There is currently **no built-in owner-rotation function** in v1 — `owners` and `required`
are set once, at construction, and are immutable afterward. This is a known limitation,
listed intentionally rather than as an oversight:

- **Pro**: it removes an entire class of governance-takeover attack (no "rotate owners" call
  for an attacker to social-engineer their way into).
- **Con**: if a key is lost or compromised, the only recourse is to deploy a *new*
  `TrustFrameworkRegistry`, re-accredit the same attesters on it, and have `StatusListAnchor`
  (and any other consumer) point at the new registry address instead.

**For this testnet project, that's an acceptable tradeoff** — the whole system is cheap to
redeploy and re-point. For a production deployment, the natural next step (see Project 3
scope) is adding a rotation function that itself requires `required`-of-`owners`
confirmation to change the owner set, mirroring the attester-management pattern already in
the contract.

## Confirmation flow, in practice

1. An owner calls `proposeAddAttester(address)` or `proposeRemoveAttester(address)`. This
   auto-confirms as that owner's vote and returns a `proposalId`.
2. A second owner calls `confirm(proposalId)`. Once confirmations reach `required` (2, in
   this deployment), the action executes automatically in the same transaction — there's no
   separate "execute" step to remember to call.
3. Every proposal, confirmation, and execution emits an event
   (`ProposalCreated`, `ProposalConfirmed`, `AttesterAdded`/`AttesterRemoved`), so the full
   history is reconstructable from logs without needing to trust any off-chain record-keeping.

## What downstream contracts trust

`StatusListAnchor` (and the off-chain verifier reader) treat
`registry.isAccreditedAttester(address)` as the sole source of truth for "is this address
allowed to publish status list anchors / is this address's accreditation attestation
trustworthy." Nothing downstream caches this — every check reads it live, so a
freshly-executed removal takes effect for the very next verification, with no propagation
delay to worry about.
