// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {AevumGuardVault} from "../src/AevumGuardVault.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @title DeployAevumGuardVault
/// @notice Deployment script for AevumGuardVault on QDay Aevum Testnet (chain 44005)
contract DeployAevumGuardVault is Script {
    // Official tUSD8 address on QDay Aevum Testnet (Chain ID 44005)
    address public constant TUSD8_AEVUM = 0x456569838f1d43009A91ebA4263147Afd7233483;

    function run() external returns (AevumGuardVault vault) {
        uint256 deployerPrivateKey = vm.envOr("DEPLOYER_PRIVATE_KEY", uint256(0));
        address deployer;

        if (deployerPrivateKey != 0) {
            deployer = vm.addr(deployerPrivateKey);
            vm.startBroadcast(deployerPrivateKey);
        } else {
            deployer = msg.sender;
            vm.startBroadcast();
        }

        console.log("--------------------------------------------------");
        console.log("Deploying AevumGuardVault to QDay Aevum Testnet");
        console.log("Deployer Address:", deployer);
        console.log("Pinned tUSD8:", TUSD8_AEVUM);
        console.log("--------------------------------------------------");

        vault = new AevumGuardVault(IERC20(TUSD8_AEVUM), deployer);

        console.log("AevumGuardVault deployed successfully at:", address(vault));
        console.log("Vault Owner:", vault.owner());
        console.log("Underlying Token:", address(vault.token()));
        console.log("--------------------------------------------------");

        vm.stopBroadcast();
    }
}
