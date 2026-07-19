// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {EIP712Verifier} from "../src/EIP712Verifier.sol";

contract EIP712VerifierTest is Test {
    EIP712Verifier verifier;

    uint256 issuerPrivateKey = 0xA11CE;
    address issuer;

    function setUp() public {
        verifier = new EIP712Verifier();
        issuer = vm.addr(issuerPrivateKey);
    }

    function _sign(EIP712Verifier.Credential memory cred, uint256 pk) internal view returns (bytes memory) {
        bytes32 digest = verifier.hashCredential(cred);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        return abi.encodePacked(r, s, v);
    }

    function test_ValidSignature_Verifies() public view {
        EIP712Verifier.Credential memory cred = EIP712Verifier.Credential({
            subject: address(0xBEEF),
            credentialHash: keccak256("some off-chain credential payload"),
            issuedAt: uint64(block.timestamp),
            expiresAt: uint64(block.timestamp + 365 days)
        });

        bytes memory sig = _sign(cred, issuerPrivateKey);

        assertTrue(verifier.verify(cred, sig, issuer));
        assertEq(verifier.recoverSigner(cred, sig), issuer);
    }

    function test_TamperedCredential_FailsVerification() public view {
        EIP712Verifier.Credential memory cred = EIP712Verifier.Credential({
            subject: address(0xBEEF),
            credentialHash: keccak256("original payload"),
            issuedAt: uint64(block.timestamp),
            expiresAt: uint64(block.timestamp + 365 days)
        });

        bytes memory sig = _sign(cred, issuerPrivateKey);

        // attacker swaps in a different credentialHash after the fact
        cred.credentialHash = keccak256("tampered payload");

        assertFalse(verifier.verify(cred, sig, issuer));
    }

    function test_WrongSigner_FailsVerification() public view {
        EIP712Verifier.Credential memory cred = EIP712Verifier.Credential({
            subject: address(0xBEEF),
            credentialHash: keccak256("payload"),
            issuedAt: uint64(block.timestamp),
            expiresAt: uint64(block.timestamp + 365 days)
        });

        uint256 attackerKey = 0xBAD;
        bytes memory sig = _sign(cred, attackerKey);

        assertFalse(verifier.verify(cred, sig, issuer));
    }

    function test_ExpiredCredential_FailsVerification() public {
        EIP712Verifier.Credential memory cred = EIP712Verifier.Credential({
            subject: address(0xBEEF),
            credentialHash: keccak256("payload"),
            issuedAt: uint64(block.timestamp),
            expiresAt: uint64(block.timestamp + 1 days)
        });

        bytes memory sig = _sign(cred, issuerPrivateKey);

        vm.warp(block.timestamp + 2 days);

        assertFalse(verifier.verify(cred, sig, issuer));
    }

    /// @notice Demonstrates domain separation: the same struct fields,
    ///         signed under a different domain (different contract address),
    ///         produce a different digest and therefore cannot be replayed
    ///         against this verifier.
    function test_DomainSeparation_DifferentContractProducesDifferentDigest() public {
        EIP712Verifier otherVerifier = new EIP712Verifier();

        EIP712Verifier.Credential memory cred = EIP712Verifier.Credential({
            subject: address(0xBEEF),
            credentialHash: keccak256("payload"),
            issuedAt: uint64(block.timestamp),
            expiresAt: uint64(block.timestamp + 365 days)
        });

        bytes32 digestHere = verifier.hashCredential(cred);
        bytes32 digestThere = otherVerifier.hashCredential(cred);

        assertTrue(digestHere != digestThere);
    }
}
