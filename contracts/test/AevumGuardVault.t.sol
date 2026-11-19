// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {AevumGuardVault, IAevumGuardVaultErrors} from "../src/AevumGuardVault.sol";
import {MockERC20} from "./mocks/MockERC20.sol";

contract AevumGuardVaultTest is Test, IAevumGuardVaultErrors {
    AevumGuardVault public vault;
    MockERC20 public token;

    address public owner = makeAddr("owner");
    address public agent = makeAddr("agentKey");
    address public attacker = makeAddr("attacker");
    address public payee = makeAddr("payee");
    address public unverifiedPayee = makeAddr("unverifiedPayee");

    uint256 public constant INITIAL_VAULT_FUNDING = 10_000 * 1e6; // 10,000 tUSD8 (6 decimals)
    uint256 public constant MAX_PER_TX = 50 * 1e6; // 50 tUSD8
    uint256 public constant DAILY_LIMIT = 200 * 1e6; // 200 tUSD8
    uint64 public sessionExpiry;

    event PaymentExecuted(
        address indexed agentKey,
        address indexed to,
        uint256 amount,
        bytes32 indexed requestHash,
        string payeeName
    );
    event EscalationRequested(
        uint256 indexed escalationId,
        address indexed agentKey,
        address indexed to,
        uint256 amount,
        bytes32 requestHash
    );
    event EscalationApproved(
        uint256 indexed escalationId,
        address indexed approver,
        address indexed to,
        uint256 amount,
        bytes32 requestHash
    );
    event EscalationRejected(
        uint256 indexed escalationId,
        address indexed rejecter,
        bytes32 indexed requestHash
    );

    function setUp() public {
        token = new MockERC20("Test USD8", "tUSD8", 6);
        vault = new AevumGuardVault(token, owner);

        sessionExpiry = uint64(block.timestamp + 7 days);

        // Fund owner and deposit to vault
        token.mint(owner, INITIAL_VAULT_FUNDING * 2);
        vm.startPrank(owner);
        token.approve(address(vault), INITIAL_VAULT_FUNDING);
        vault.deposit(INITIAL_VAULT_FUNDING);

        // Register verified payee
        vault.setVerifiedPayee(payee, "QDay Inference API", "inference.qday.info", true);

        // Create active session for agent
        vault.createSession(agent, MAX_PER_TX, DAILY_LIMIT, sessionExpiry, bytes32(0));
        vm.stopPrank();
    }

    // ─── 1. Happy Path: Deposit, Verify, Execute Payment ────────────────────

    function test_HappyPath_DepositAndExecutePayment() public {
        assertEq(vault.vaultBalance(), INITIAL_VAULT_FUNDING);
        assertEq(vault.getRemainingDailyAllowance(agent), DAILY_LIMIT);

        bytes32 reqHash = keccak256("req-001");
        uint256 payAmount = 25 * 1e6; // 25 tUSD8

        vm.prank(agent);
        vm.expectEmit(true, true, false, true);
        emit PaymentExecuted(agent, payee, payAmount, reqHash, "QDay Inference API");
        vault.executePayment(payee, payAmount, reqHash);

        assertEq(token.balanceOf(payee), payAmount);
        assertEq(vault.vaultBalance(), INITIAL_VAULT_FUNDING - payAmount);
        assertTrue(vault.processedRequests(reqHash));
        assertEq(vault.getRemainingDailyAllowance(agent), DAILY_LIMIT - payAmount);

        AevumGuardVault.SessionPolicy memory policy = vault.getSession(agent);
        assertEq(policy.spentInWindow, payAmount);
    }

    // ─── 2. Rolling 24-Hour Window Reset via vm.warp ───────────────────────

    function test_Rolling24HourWindowReset() public {
        // Agent spends full daily limit (4 transactions of 50 tUSD8)
        vm.startPrank(agent);
        vault.executePayment(payee, 50 * 1e6, keccak256("tx-1"));
        vault.executePayment(payee, 50 * 1e6, keccak256("tx-2"));
        vault.executePayment(payee, 50 * 1e6, keccak256("tx-3"));
        vault.executePayment(payee, 50 * 1e6, keccak256("tx-4"));

        assertEq(vault.getRemainingDailyAllowance(agent), 0);

        // 5th transaction in same 24h window must revert with DailyCapReached
        vm.expectRevert(
            abi.encodeWithSelector(
                IAevumGuardVaultErrors.DailyCapReached.selector,
                200 * 1e6,
                50 * 1e6,
                DAILY_LIMIT
            )
        );
        vault.executePayment(payee, 50 * 1e6, keccak256("tx-5-rejected"));
        vm.stopPrank();

        // Warp time forward by exactly 24 hours
        vm.warp(block.timestamp + 1 days);

        // Rolling window has reset — full daily limit available again
        assertEq(vault.getRemainingDailyAllowance(agent), DAILY_LIMIT);

        vm.prank(agent);
        vault.executePayment(payee, 50 * 1e6, keccak256("tx-6-next-window"));
        assertEq(vault.getRemainingDailyAllowance(agent), DAILY_LIMIT - 50 * 1e6);
    }

    // ─── 3. Security Reverts (Prompt Injection / Attack Simulations) ────────

    function test_Security_Revert_UnverifiedPayee() public {
        bytes32 reqHash = keccak256("malicious-exfiltration");
        vm.prank(agent);
        vm.expectRevert(
            abi.encodeWithSelector(IAevumGuardVaultErrors.UnverifiedPayee.selector, unverifiedPayee)
        );
        vault.executePayment(unverifiedPayee, 25 * 1e6, reqHash);
    }

    function test_Security_Revert_ExceedsPerTxLimit() public {
        bytes32 reqHash = keccak256("over-limit");
        uint256 excessiveAmount = MAX_PER_TX + 1; // 50.000001 tUSD8

        vm.prank(agent);
        vm.expectRevert(
            abi.encodeWithSelector(
                IAevumGuardVaultErrors.ExceedsPerTxLimit.selector,
                excessiveAmount,
                MAX_PER_TX
            )
        );
        vault.executePayment(payee, excessiveAmount, reqHash);
    }

    function test_Security_Revert_DailyCapReached() public {
        vm.startPrank(agent);
        vault.executePayment(payee, 50 * 1e6, keccak256("tx-1"));
        vault.executePayment(payee, 50 * 1e6, keccak256("tx-2"));
        vault.executePayment(payee, 50 * 1e6, keccak256("tx-3"));
        vault.executePayment(payee, 30 * 1e6, keccak256("tx-4")); // 180 spent, 20 left

        // Attempting to spend 25 exceeds the remaining 20
        vm.expectRevert(
            abi.encodeWithSelector(
                IAevumGuardVaultErrors.DailyCapReached.selector,
                180 * 1e6,
                25 * 1e6,
                DAILY_LIMIT
            )
        );
        vault.executePayment(payee, 25 * 1e6, keccak256("tx-exceed-daily"));
        vm.stopPrank();
    }

    function test_Security_Revert_SessionExpired() public {
        // Warp past expiration timestamp
        vm.warp(sessionExpiry + 1);

        vm.prank(agent);
        vm.expectRevert(
            abi.encodeWithSelector(
                IAevumGuardVaultErrors.SessionExpired.selector,
                agent,
                sessionExpiry,
                sessionExpiry + 1
            )
        );
        vault.executePayment(payee, 10 * 1e6, keccak256("tx-expired"));
    }

    function test_Security_Revert_SessionNotFound() public {
        vm.prank(attacker);
        vm.expectRevert(
            abi.encodeWithSelector(IAevumGuardVaultErrors.SessionNotFound.selector, attacker)
        );
        vault.executePayment(payee, 10 * 1e6, keccak256("tx-unauthorized"));
    }

    function test_Security_Revert_RequestAlreadyProcessed() public {
        bytes32 reqHash = keccak256("replay-target");
        vm.startPrank(agent);
        vault.executePayment(payee, 10 * 1e6, reqHash);

        // Replay attempt with same requestHash
        vm.expectRevert(
            abi.encodeWithSelector(IAevumGuardVaultErrors.RequestAlreadyProcessed.selector, reqHash)
        );
        vault.executePayment(payee, 10 * 1e6, reqHash);
        vm.stopPrank();
    }

    // ─── 4. Kill Switch: Instant Revocation ─────────────────────────────────

    function test_KillSwitch_RevokeSession() public {
        vm.prank(owner);
        vault.revokeSession(agent);

        AevumGuardVault.SessionPolicy memory policy = vault.getSession(agent);
        assertFalse(policy.active);
        assertTrue(policy.revoked);
        assertEq(vault.getRemainingDailyAllowance(agent), 0);

        // Payment execution blocked
        vm.startPrank(agent);
        vm.expectRevert(
            abi.encodeWithSelector(IAevumGuardVaultErrors.SessionRevoked.selector, agent)
        );
        vault.executePayment(payee, 10 * 1e6, keccak256("after-revoke"));

        // Escalation queue blocked
        vm.expectRevert(
            abi.encodeWithSelector(IAevumGuardVaultErrors.SessionRevoked.selector, agent)
        );
        vault.requestEscalation(payee, 500 * 1e6, keccak256("esc-after-revoke"));
        vm.stopPrank();
    }

    // ─── 5. Human-in-the-Loop Escalation Flow ──────────────────────────────

    function test_EscalationFlow_Approve() public {
        uint256 escalationAmount = 500 * 1e6; // 500 tUSD8 (exceeds 50 maxPerTx)
        bytes32 reqHash = keccak256("large-model-fine-tuning");

        vm.prank(agent);
        vm.expectEmit(true, true, false, true);
        emit EscalationRequested(1, agent, payee, escalationAmount, reqHash);
        uint256 escId = vault.requestEscalation(payee, escalationAmount, reqHash);
        assertEq(escId, 1);

        AevumGuardVault.Escalation memory esc = vault.getEscalation(escId);
        assertEq(esc.amount, escalationAmount);
        assertEq(uint256(esc.status), uint256(AevumGuardVault.EscalationStatus.Pending));

        // Owner reviews and approves
        vm.prank(owner);
        vm.expectEmit(true, true, true, true);
        emit EscalationApproved(escId, owner, payee, escalationAmount, reqHash);
        vault.approveEscalation(escId);

        esc = vault.getEscalation(escId);
        assertEq(uint256(esc.status), uint256(AevumGuardVault.EscalationStatus.Approved));
        assertEq(token.balanceOf(payee), escalationAmount);
        assertTrue(vault.processedRequests(reqHash));

        // Attempting to re-approve reverts
        vm.prank(owner);
        vm.expectRevert(
            abi.encodeWithSelector(IAevumGuardVaultErrors.EscalationNotPending.selector, escId)
        );
        vault.approveEscalation(escId);
    }

    function test_EscalationFlow_Reject() public {
        uint256 escalationAmount = 1_000 * 1e6;
        bytes32 reqHash = keccak256("suspicious-gpu-burst");

        vm.prank(agent);
        uint256 escId = vault.requestEscalation(payee, escalationAmount, reqHash);

        vm.prank(owner);
        vm.expectEmit(true, true, false, true);
        emit EscalationRejected(escId, owner, reqHash);
        vault.rejectEscalation(escId);

        AevumGuardVault.Escalation memory esc = vault.getEscalation(escId);
        assertEq(uint256(esc.status), uint256(AevumGuardVault.EscalationStatus.Rejected));
        assertEq(token.balanceOf(payee), 0); // No tokens transferred
    }

    function test_EscalationFlow_Revert_UnverifiedPayee() public {
        vm.prank(agent);
        vm.expectRevert(
            abi.encodeWithSelector(IAevumGuardVaultErrors.UnverifiedPayee.selector, unverifiedPayee)
        );
        vault.requestEscalation(unverifiedPayee, 500 * 1e6, keccak256("evil-esc"));
    }

    // ─── 6. Treasury Management: Deposit & Withdraw ────────────────────────

    function test_Treasury_Withdraw_OnlyOwner() public {
        uint256 withdrawAmount = 1_000 * 1e6;

        vm.prank(attacker);
        vm.expectRevert();
        vault.withdraw(withdrawAmount);

        uint256 ownerBalBefore = token.balanceOf(owner);
        vm.prank(owner);
        vault.withdraw(withdrawAmount);

        assertEq(token.balanceOf(owner), ownerBalBefore + withdrawAmount);
        assertEq(vault.vaultBalance(), INITIAL_VAULT_FUNDING - withdrawAmount);
    }

    // ─── 7. Fuzz Testing: Execute Payment ──────────────────────────────────

    function testFuzz_ExecutePayment(uint256 amount) public {
        // Bound amount between 1 micro-token and twice the per-tx limit
        amount = bound(amount, 1, MAX_PER_TX * 2);
        bytes32 reqHash = keccak256(abi.encodePacked("fuzz-req", amount));

        vm.prank(agent);
        if (amount > MAX_PER_TX) {
            vm.expectRevert(
                abi.encodeWithSelector(
                    IAevumGuardVaultErrors.ExceedsPerTxLimit.selector,
                    amount,
                    MAX_PER_TX
                )
            );
            vault.executePayment(payee, amount, reqHash);
        } else {
            vault.executePayment(payee, amount, reqHash);
            assertEq(token.balanceOf(payee), amount);
            assertEq(vault.getRemainingDailyAllowance(agent), DAILY_LIMIT - amount);
        }
    }
}
