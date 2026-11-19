// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {AevumGuardVault} from "../src/AevumGuardVault.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

contract InitAevumGuardVault is Script {
    address public constant TUSD8_AEVUM = 0x456569838f1d43009A91ebA4263147Afd7233483;
    address public constant VAULT_ADDRESS = 0x87d4A1669336882e3355b83f953Ad3B8b944c908;
    address public constant MERCHANT_PAYEE = 0x3333333333333333333333333333333333333333;

    function run() external {
        uint256 deployerPrivateKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address deployer = vm.addr(deployerPrivateKey);

        console.log("--------------------------------------------------");
        console.log("Initializing AevumGuardVault on Aevum Testnet (44005)");
        console.log("Vault:", VAULT_ADDRESS);
        console.log("Deployer / Owner:", deployer);
        console.log("--------------------------------------------------");

        AevumGuardVault vault = AevumGuardVault(VAULT_ADDRESS);
        IERC20 token = IERC20(TUSD8_AEVUM);

        vm.startBroadcast(deployerPrivateKey);

        // 1. Whitelist official demo payee (Confirmation of Payee)
        console.log("Setting verified payee:", MERCHANT_PAYEE);
        vault.setVerifiedPayee(
            MERCHANT_PAYEE,
            "MarketBrief Intelligence",
            "marketbrief.aevum.io",
            true
        );

        // 2. Create Scoped Session Key for Agent
        // maxPerTx: 1.00 tUSD8 (1,000,000 base units)
        // dailyLimit: 10.00 tUSD8 (10,000,000 base units)
        // expiresAt: 90 days from now
        uint64 expiresAt = uint64(block.timestamp + 90 days);
        console.log("Creating session for agent:", deployer);
        vault.createSession(
            deployer,
            1_000_000,
            10_000_000,
            expiresAt,
            bytes32(0)
        );

        // 3. Fund Vault Treasury with 2.00 tUSD8
        uint256 depositAmount = 2_000_000; // 2.00 tUSD8
        console.log("Approving tUSD8 deposit:", depositAmount);
        token.approve(VAULT_ADDRESS, depositAmount);

        console.log("Depositing tUSD8 into Vault...");
        vault.deposit(depositAmount);

        vm.stopBroadcast();

        console.log("--------------------------------------------------");
        console.log("Initialization Complete!");
        console.log("Vault tUSD8 Balance:", vault.vaultBalance());
        console.log("--------------------------------------------------");
    }
}
