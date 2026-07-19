// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {TrustFrameworkRegistry} from "../src/TrustFrameworkRegistry.sol";
import {StatusListAnchor} from "../src/StatusListAnchor.sol";

contract StatusListAnchorTest is Test {
    TrustFrameworkRegistry registry;
    StatusListAnchor statusList;

    address owner1 = address(0x1);
    address owner2 = address(0x2);
    address attester = address(0xA11E57E5);
    address notAnAttester = address(0xBAD);

    function setUp() public {
        address[] memory owners = new address[](2);
        owners[0] = owner1;
        owners[1] = owner2;
        registry = new TrustFrameworkRegistry(owners, 2);
        statusList = new StatusListAnchor(registry);

        vm.prank(owner1);
        uint256 id = registry.proposeAddAttester(attester);
        vm.prank(owner2);
        registry.confirm(id);
    }

    function test_AccreditedAttesterCanPublishAnchor() public {
        bytes32 hash = keccak256("initial bitmap contents");
        vm.prank(attester);
        statusList.updateAnchor("https://status.example.com/list.bin", hash, 1);

        StatusListAnchor.Anchor memory anchor = statusList.getAnchor(attester);
        assertEq(anchor.hash, hash);
        assertEq(anchor.version, 1);
        assertEq(anchor.url, "https://status.example.com/list.bin");
    }

    function test_UnaccreditedAddressCannotPublishAnchor() public {
        vm.prank(notAnAttester);
        vm.expectRevert(StatusListAnchor.NotAccreditedAttester.selector);
        statusList.updateAnchor("https://evil.example.com/list.bin", keccak256("fake"), 1);
    }

    function test_VersionMustStrictlyIncrease() public {
        vm.prank(attester);
        statusList.updateAnchor("https://status.example.com/list.bin", keccak256("v1"), 1);

        vm.prank(attester);
        vm.expectRevert(StatusListAnchor.StaleVersion.selector);
        statusList.updateAnchor("https://status.example.com/list.bin", keccak256("v1-again"), 1);
    }

    /// @notice The core Week 4 exercise: publish a bitmap hash, then
    ///         re-anchor with a flipped bit (different hash) at a higher
    ///         version, and confirm the on-chain anchor reflects the new
    ///         hash - this is what makes an off-chain verifier's check flip
    ///         from pass to fail without touching the credential itself.
    function test_ReanchoringAfterBitFlip_UpdatesHashAndVersion() public {
        bytes32 hashBeforeRevocation = keccak256(hex"00"); // toy "all bits clear" bitmap
        bytes32 hashAfterRevocation = keccak256(hex"01"); // toy "bit 0 set" bitmap

        vm.prank(attester);
        statusList.updateAnchor("https://status.example.com/list.bin", hashBeforeRevocation, 1);
        assertEq(statusList.getAnchor(attester).hash, hashBeforeRevocation);

        vm.prank(attester);
        statusList.updateAnchor("https://status.example.com/list.bin", hashAfterRevocation, 2);

        StatusListAnchor.Anchor memory anchor = statusList.getAnchor(attester);
        assertEq(anchor.hash, hashAfterRevocation);
        assertEq(anchor.version, 2);
        assertTrue(anchor.hash != hashBeforeRevocation);
    }

    function test_EachAttesterHasIndependentAnchor() public {
        vm.prank(owner1);
        uint256 id = registry.proposeAddAttester(address(0xC0FFEE));
        vm.prank(owner2);
        registry.confirm(id);
        address attester2 = address(0xC0FFEE);

        vm.prank(attester);
        statusList.updateAnchor("https://a.example.com", keccak256("a"), 1);

        vm.prank(attester2);
        statusList.updateAnchor("https://b.example.com", keccak256("b"), 1);

        assertEq(statusList.getAnchor(attester).hash, keccak256("a"));
        assertEq(statusList.getAnchor(attester2).hash, keccak256("b"));
    }
}
