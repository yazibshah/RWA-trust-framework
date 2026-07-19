// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {EIP712Verifier} from "../src/EIP712Verifier.sol";
import {TrustFrameworkRegistry} from "../src/TrustFrameworkRegistry.sol";
import {StatusListAnchor} from "../src/StatusListAnchor.sol";

/// @notice Deploys all three contracts to Base Sepolia.
/// @dev Usage:
///   forge script script/Deploy.s.sol:Deploy \
///     --rpc-url base_sepolia \
///     --broadcast \
///     --verify
///
///   Requires env vars:
///     PRIVATE_KEY       - deployer key (funded with Base Sepolia ETH)
///     OWNER_1, OWNER_2, OWNER_3 - the three multisig owner addresses
///     REQUIRED_CONFIRMATIONS    - e.g. 2 (for 2-of-3)
contract Deploy is Script {
    function run() external {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        address owner1 = vm.envAddress("OWNER_1");
        address owner2 = vm.envAddress("OWNER_2");
        address owner3 = vm.envAddress("OWNER_3");
        uint256 required = vm.envUint("REQUIRED_CONFIRMATIONS");

        address[] memory owners = new address[](3);
        owners[0] = owner1;
        owners[1] = owner2;
        owners[2] = owner3;

        vm.startBroadcast(deployerKey);

        EIP712Verifier eip712Verifier = new EIP712Verifier();
        TrustFrameworkRegistry registry = new TrustFrameworkRegistry(owners, required);
        StatusListAnchor statusList = new StatusListAnchor(registry);

        vm.stopBroadcast();

        console.log("EIP712Verifier deployed at:", address(eip712Verifier));
        console.log("TrustFrameworkRegistry deployed at:", address(registry));
        console.log("StatusListAnchor deployed at:", address(statusList));
        console.log("");
        console.log("Save these addresses into offchain/config.ts before running any scripts.");
    }
}
