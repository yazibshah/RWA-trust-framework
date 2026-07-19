// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {TrustFrameworkRegistry} from "./TrustFrameworkRegistry.sol";

/// @title StatusListAnchor
/// @notice On-chain anchor for a Bitstring Status List: a bitmap file
///         hosted off-chain, where bit `i` represents whether the
///         credential at index `i` has been revoked. The chain doesn't
///         store the bitmap itself (too expensive, and it needs to be
///         fetchable by verifiers anyway) - it stores a commitment: the
///         URL to fetch it from and the keccak256 hash it must match. A
///         verifier fetches the file, checks the hash matches this
///         anchor, and only then trusts the bit it reads out of it.
/// @dev Only accredited attesters (per TrustFrameworkRegistry) may publish
///      an anchor, and only for their own status list - this prevents an
///      unaccredited party from anchoring a fake "everyone is valid"
///      bitmap and pointing verifiers at it.
contract StatusListAnchor {
    TrustFrameworkRegistry public immutable registry;

    struct Anchor {
        string url;
        bytes32 hash;
        uint64 version;
        uint64 updatedAt;
    }

    /// @dev one status list per attester in this minimal version; a
    ///      production system would key by (attester, listId) so a single
    ///      attester could run multiple lists (e.g. one per schema).
    mapping(address => Anchor) public anchors;

    event AnchorUpdated(address indexed attester, string url, bytes32 hash, uint64 version, uint64 updatedAt);

    error NotAccreditedAttester();
    error StaleVersion();

    modifier onlyAccreditedAttester() {
        if (!registry.isAccreditedAttester(msg.sender)) revert NotAccreditedAttester();
        _;
    }

    constructor(TrustFrameworkRegistry _registry) {
        registry = _registry;
    }

    /// @notice Publish or update the caller's status list anchor. Versions
    ///         must strictly increase, so a stale or replayed update can't
    ///         accidentally roll a verifier's view of revocation status
    ///         backwards.
    function updateAnchor(string calldata url, bytes32 hash, uint64 version) external onlyAccreditedAttester {
        Anchor storage existing = anchors[msg.sender];
        if (existing.updatedAt != 0 && version <= existing.version) revert StaleVersion();

        anchors[msg.sender] = Anchor({url: url, hash: hash, version: version, updatedAt: uint64(block.timestamp)});

        emit AnchorUpdated(msg.sender, url, hash, version, uint64(block.timestamp));
    }

    function getAnchor(address attester) external view returns (Anchor memory) {
        return anchors[attester];
    }
}
