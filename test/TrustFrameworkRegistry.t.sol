// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {TrustFrameworkRegistry} from "../src/TrustFrameworkRegistry.sol";

contract TrustFrameworkRegistryTest is Test {
    TrustFrameworkRegistry registry;

    address owner1 = address(0x1);
    address owner2 = address(0x2);
    address owner3 = address(0x3);
    address nonOwner = address(0x4);
    address attester = address(0xA11E57E5);

    function setUp() public {
        address[] memory owners = new address[](3);
        owners[0] = owner1;
        owners[1] = owner2;
        owners[2] = owner3;
        registry = new TrustFrameworkRegistry(owners, 2); // 2-of-3
    }

    // ---------------- Construction ----------------

    function test_ConstructorRevertsOnInvalidRequired() public {
        address[] memory owners = new address[](2);
        owners[0] = owner1;
        owners[1] = owner2;

        vm.expectRevert(TrustFrameworkRegistry.InvalidRequired.selector);
        new TrustFrameworkRegistry(owners, 0);

        vm.expectRevert(TrustFrameworkRegistry.InvalidRequired.selector);
        new TrustFrameworkRegistry(owners, 3);
    }

    // ---------------- Add attester (2-of-3) ----------------

    function test_ProposeAddAttester_AutoConfirmsProposer() public {
        vm.prank(owner1);
        uint256 id = registry.proposeAddAttester(attester);

        (,, uint256 confirmations, bool executed) = registry.proposals(id);
        assertEq(confirmations, 1);
        assertFalse(executed);
        assertFalse(registry.isAccreditedAttester(attester)); // not yet - only 1 of 2 needed
    }

    function test_SecondConfirmation_ExecutesAndAddsAttester() public {
        vm.prank(owner1);
        uint256 id = registry.proposeAddAttester(attester);

        vm.prank(owner2);
        registry.confirm(id);

        assertTrue(registry.isAccreditedAttester(attester));
        (,,, bool executed) = registry.proposals(id);
        assertTrue(executed);
    }

    function test_NonOwnerCannotPropose() public {
        vm.prank(nonOwner);
        vm.expectRevert(TrustFrameworkRegistry.NotOwner.selector);
        registry.proposeAddAttester(attester);
    }

    function test_NonOwnerCannotConfirm() public {
        vm.prank(owner1);
        uint256 id = registry.proposeAddAttester(attester);

        vm.prank(nonOwner);
        vm.expectRevert(TrustFrameworkRegistry.NotOwner.selector);
        registry.confirm(id);
    }

    function test_DoubleConfirmReverts() public {
        vm.prank(owner1);
        uint256 id = registry.proposeAddAttester(attester);

        vm.prank(owner1);
        vm.expectRevert(TrustFrameworkRegistry.AlreadyConfirmed.selector);
        registry.confirm(id);
    }

    function test_ConfirmAfterExecutionReverts() public {
        vm.prank(owner1);
        uint256 id = registry.proposeAddAttester(attester);
        vm.prank(owner2);
        registry.confirm(id); // executes here

        vm.prank(owner3);
        vm.expectRevert(TrustFrameworkRegistry.AlreadyExecuted.selector);
        registry.confirm(id);
    }

    function test_ConfirmNonexistentProposalReverts() public {
        vm.prank(owner1);
        vm.expectRevert(TrustFrameworkRegistry.ProposalDoesNotExist.selector);
        registry.confirm(999);
    }

    // ---------------- Remove attester ----------------

    function test_RemoveAttester_RequiresSameThreshold() public {
        // first, add the attester
        vm.prank(owner1);
        uint256 addId = registry.proposeAddAttester(attester);
        vm.prank(owner2);
        registry.confirm(addId);
        assertTrue(registry.isAccreditedAttester(attester));

        // now remove it
        vm.prank(owner2);
        uint256 removeId = registry.proposeRemoveAttester(attester);
        assertTrue(registry.isAccreditedAttester(attester)); // still true, only 1 confirmation

        vm.prank(owner3);
        registry.confirm(removeId);

        assertFalse(registry.isAccreditedAttester(attester));
    }

    // ---------------- Events ----------------

    function test_EventsEmittedOnFullLifecycle() public {
        vm.prank(owner1);
        vm.expectEmit(true, true, true, true);
        emit TrustFrameworkRegistry.ProposalCreated(0, TrustFrameworkRegistry.ActionType.Add, attester, owner1);
        uint256 id = registry.proposeAddAttester(attester);

        vm.prank(owner2);
        vm.expectEmit(true, false, false, false);
        emit TrustFrameworkRegistry.AttesterAdded(attester);
        registry.confirm(id);
    }

    function test_GetOwnersReturnsFullList() public view {
        address[] memory result = registry.getOwners();
        assertEq(result.length, 3);
        assertEq(result[0], owner1);
        assertEq(result[1], owner2);
        assertEq(result[2], owner3);
    }
}
