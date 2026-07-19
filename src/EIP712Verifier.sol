// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";

/// @title EIP712Verifier
/// @notice Verifies EIP-712 typed structured data signatures over a
///         `Credential` struct. This is the foundation piece: everything
///         else in this project (attestations, status lists) ultimately
///         rests on "can we prove a specific key signed a specific
///         structured claim, in a way that can't be replayed against a
///         different contract or chain."
/// @dev Why EIP-712 instead of just signing a raw hash:
///      1. Human-readable signing - wallets can display the actual field
///         names and values being signed, not just an opaque 32-byte blob,
///         which is what lets a user meaningfully consent to what they're
///         signing.
///      2. Domain separation - the signature is bound to this specific
///         contract address and chain ID (via the domain separator), so a
///         signature valid here cannot be replayed against a different
///         deployment of this same contract on another chain, or against
///         an unrelated contract that happens to hash data the same way.
contract EIP712Verifier is EIP712 {
    struct Credential {
        address subject; // who the credential is about
        bytes32 credentialHash; // hash of the off-chain credential payload
        uint64 issuedAt;
        uint64 expiresAt;
    }

    bytes32 private constant CREDENTIAL_TYPEHASH =
        keccak256("Credential(address subject,bytes32 credentialHash,uint64 issuedAt,uint64 expiresAt)");

    constructor() EIP712("TrustFrameworkCredential", "1") {}

    /// @notice Computes the EIP-712 digest for a given credential, exactly
    ///         as an off-chain signer (e.g. ethers' signTypedData) would.
    function hashCredential(Credential calldata cred) public view returns (bytes32) {
        bytes32 structHash = keccak256(
            abi.encode(CREDENTIAL_TYPEHASH, cred.subject, cred.credentialHash, cred.issuedAt, cred.expiresAt)
        );
        return _hashTypedDataV4(structHash);
    }

    /// @notice Recovers the address that signed the given credential.
    function recoverSigner(Credential calldata cred, bytes calldata signature) public view returns (address) {
        bytes32 digest = hashCredential(cred);
        return ECDSA.recover(digest, signature);
    }

    /// @notice Convenience check: does this signature, over this credential,
    ///         recover to the expected signer, and has it not expired?
    function verify(Credential calldata cred, bytes calldata signature, address expectedSigner)
        external
        view
        returns (bool)
    {
        if (block.timestamp > cred.expiresAt) return false;
        return recoverSigner(cred, signature) == expectedSigner;
    }

    /// @notice Exposed mainly so off-chain scripts / tests can sanity check
    ///         they're constructing the same domain separator on-chain and
    ///         off-chain before debugging anything more complicated.
    function domainSeparator() external view returns (bytes32) {
        return _domainSeparatorV4();
    }
}
