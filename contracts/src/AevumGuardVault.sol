// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title IAevumGuardVaultErrors
/// @notice Custom errors for AevumGuardVault so the frontend can decode and display plain-language security alerts.
interface IAevumGuardVaultErrors {
    error ZeroAddress();
    error ZeroAmount();
    error InvalidExpiry(uint64 expiresAt, uint256 currentTimestamp);
    error InvalidLimit(uint256 maxPerTx, uint256 dailyLimit);
    error SessionNotFound(address agentKey);
    error SessionRevoked(address agentKey);
    error SessionExpired(address agentKey, uint64 expiresAt, uint256 currentTimestamp);
    error UnverifiedPayee(address payee);
    error ExceedsPerTxLimit(uint256 requested, uint256 maxAllowed);
    error DailyCapReached(uint256 spentInWindow, uint256 requested, uint256 dailyLimit);
    error InsufficientVaultBalance(uint256 available, uint256 required);
    error RequestAlreadyProcessed(bytes32 requestHash);
    error EscalationNotPending(uint256 escalationId);
    error EscalationNotFound(uint256 escalationId);
}

/// @title AevumGuardVault
/// @notice Autonomous on-chain treasury guard for autonomous AI agents on QDay Aevum Testnet.
/// @dev Implements Confirmation of Payee (CoP), scoped session keys, rolling daily limits,
///      and a human-in-the-loop escalation queue. Fully compatible with Shanghai EVM.
contract AevumGuardVault is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ─── Structs ───────────────────────────────────────────────────────────

    /// @notice Confirmation of Payee registry metadata
    struct PayeeInfo {
        string name;
        string domain;
        bool active;
    }

    /// @notice Policy enforced on an autonomous agent session key
    struct SessionPolicy {
        uint256 maxPerTx;
        uint256 dailyLimit;
        uint256 spentInWindow;
        uint64 windowStart;
        uint64 expiresAt;
        bool active;
        bool revoked;
        bytes32 agentId; // Optional ERC-8004 aligned identity hash
    }

    /// @notice Escalation status for over-limit or high-risk payments
    enum EscalationStatus {
        Pending,
        Approved,
        Rejected
    }

    /// @notice Human-in-the-loop escalation request
    struct Escalation {
        uint256 id;
        address agentKey;
        address to;
        uint256 amount;
        bytes32 requestHash;
        uint64 createdAt;
        EscalationStatus status;
    }

    // ─── State Variables ───────────────────────────────────────────────────

    /// @notice The underlying settlement stablecoin (tUSD8 on Aevum Testnet)
    IERC20 public immutable token;

    /// @notice Verified payees (Confirmation of Payee)
    mapping(address => PayeeInfo) public verifiedPayees;

    /// @notice Scoped session policies for agent keys
    mapping(address => SessionPolicy) public sessions;

    /// @notice Replay protection for x402 payment request hashes
    mapping(bytes32 => bool) public processedRequests;

    /// @notice Escalation queue
    mapping(uint256 => Escalation) public escalations;

    /// @notice Total escalations created
    uint256 public escalationCount;

    // ─── Events ────────────────────────────────────────────────────────────

    event PayeeUpdated(address indexed payee, string name, string domain, bool active);
    event SessionCreated(
        address indexed agentKey,
        uint256 maxPerTx,
        uint256 dailyLimit,
        uint64 expiresAt,
        bytes32 agentId
    );
    event SessionRevoked(address indexed agentKey);
    event VaultDeposited(address indexed sender, uint256 amount);
    event VaultWithdrawn(address indexed recipient, uint256 amount);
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

    // ─── Constructor ───────────────────────────────────────────────────────

    /// @param token_ Address of the settlement token (e.g. tUSD8)
    /// @param initialOwner Owner of the vault (governance / admin)
    constructor(IERC20 token_, address initialOwner) Ownable(initialOwner) {
        if (address(token_) == address(0) || initialOwner == address(0)) {
            revert IAevumGuardVaultErrors.ZeroAddress();
        }
        token = token_;
    }

    // ─── Confirmation of Payee (CoP) ───────────────────────────────────────

    /// @notice Register or update a verified payee destination
    /// @param payee On-chain recipient address
    /// @param name Human-readable entity / service name (e.g. "QDay Inference API")
    /// @param domain Associated verified domain or service URI (e.g. "inference.qday.info")
    /// @param active Whether the payee is authorized to receive funds
    function setVerifiedPayee(
        address payee,
        string calldata name,
        string calldata domain,
        bool active
    ) external onlyOwner {
        if (payee == address(0)) revert IAevumGuardVaultErrors.ZeroAddress();
        verifiedPayees[payee] = PayeeInfo({name: name, domain: domain, active: active});
        emit PayeeUpdated(payee, name, domain, active);
    }

    // ─── Scoped Session Keys ───────────────────────────────────────────────

    /// @notice Provision a scoped session key for an autonomous agent
    /// @param agentKey Dedicated session key address used by the agent
    /// @param maxPerTx Maximum tokens allowed per individual payment
    /// @param dailyLimit Maximum tokens allowed in any rolling 24-hour window
    /// @param expiresAt Unix timestamp when the session expires
    /// @param agentId Optional ERC-8004 identifier hash
    function createSession(
        address agentKey,
        uint256 maxPerTx,
        uint256 dailyLimit,
        uint64 expiresAt,
        bytes32 agentId
    ) external onlyOwner {
        if (agentKey == address(0)) revert IAevumGuardVaultErrors.ZeroAddress();
        if (expiresAt <= block.timestamp) {
            revert IAevumGuardVaultErrors.InvalidExpiry(expiresAt, block.timestamp);
        }
        if (maxPerTx == 0 || dailyLimit < maxPerTx) {
            revert IAevumGuardVaultErrors.InvalidLimit(maxPerTx, dailyLimit);
        }

        sessions[agentKey] = SessionPolicy({
            maxPerTx: maxPerTx,
            dailyLimit: dailyLimit,
            spentInWindow: 0,
            windowStart: uint64(block.timestamp),
            expiresAt: expiresAt,
            active: true,
            revoked: false,
            agentId: agentId
        });

        emit SessionCreated(agentKey, maxPerTx, dailyLimit, expiresAt, agentId);
    }

    /// @notice Emergency kill switch to revoke an agent session key immediately
    /// @param agentKey Session key address to revoke
    function revokeSession(address agentKey) external onlyOwner {
        SessionPolicy storage policy = sessions[agentKey];
        if (!policy.active && !policy.revoked) {
            revert IAevumGuardVaultErrors.SessionNotFound(agentKey);
        }

        policy.active = false;
        policy.revoked = true;

        emit SessionRevoked(agentKey);
    }

    // ─── Treasury Funding ──────────────────────────────────────────────────

    /// @notice Deposit stablecoins into the treasury vault
    /// @param amount Token amount to deposit (requires prior approval)
    function deposit(uint256 amount) external nonReentrant {
        if (amount == 0) revert IAevumGuardVaultErrors.ZeroAmount();
        token.safeTransferFrom(msg.sender, address(this), amount);
        emit VaultDeposited(msg.sender, amount);
    }

    /// @notice Withdraw treasury funds back to the vault owner
    /// @param amount Token amount to withdraw
    function withdraw(uint256 amount) external nonReentrant onlyOwner {
        if (amount == 0) revert IAevumGuardVaultErrors.ZeroAmount();
        uint256 bal = token.balanceOf(address(this));
        if (bal < amount) revert IAevumGuardVaultErrors.InsufficientVaultBalance(bal, amount);

        token.safeTransfer(owner(), amount);
        emit VaultWithdrawn(owner(), amount);
    }

    /// @notice Get the current stablecoin balance held by the vault
    function vaultBalance() external view returns (uint256) {
        return token.balanceOf(address(this));
    }

    // ─── Autonomous x402 Payment Execution ─────────────────────────────────

    /// @notice Execute an autonomous micro-payment under scoped session constraints
    /// @param to Recipient address (must be an active verified payee)
    /// @param amount Amount to disburse
    /// @param requestHash Unique payment identifier (prevents duplicate execution)
    function executePayment(
        address to,
        uint256 amount,
        bytes32 requestHash
    ) external nonReentrant {
        SessionPolicy storage policy = sessions[msg.sender];

        // 1. Session state validation
        if (!policy.active && !policy.revoked) {
            revert IAevumGuardVaultErrors.SessionNotFound(msg.sender);
        }
        if (policy.revoked) {
            revert IAevumGuardVaultErrors.SessionRevoked(msg.sender);
        }
        if (block.timestamp >= policy.expiresAt) {
            revert IAevumGuardVaultErrors.SessionExpired(msg.sender, policy.expiresAt, block.timestamp);
        }

        // 2. Request validation
        if (amount == 0) revert IAevumGuardVaultErrors.ZeroAmount();
        if (processedRequests[requestHash]) {
            revert IAevumGuardVaultErrors.RequestAlreadyProcessed(requestHash);
        }
        if (!verifiedPayees[to].active) revert IAevumGuardVaultErrors.UnverifiedPayee(to);
        if (amount > policy.maxPerTx) {
            revert IAevumGuardVaultErrors.ExceedsPerTxLimit(amount, policy.maxPerTx);
        }

        // 3. Rolling 24h window calculation
        if (block.timestamp >= policy.windowStart + 1 days) {
            policy.windowStart = uint64(block.timestamp);
            policy.spentInWindow = 0;
        }

        if (policy.spentInWindow + amount > policy.dailyLimit) {
            revert IAevumGuardVaultErrors.DailyCapReached(
                policy.spentInWindow,
                amount,
                policy.dailyLimit
            );
        }

        // 4. Vault liquidity verification
        uint256 bal = token.balanceOf(address(this));
        if (bal < amount) revert IAevumGuardVaultErrors.InsufficientVaultBalance(bal, amount);

        // 5. State update and disbursement
        processedRequests[requestHash] = true;
        policy.spentInWindow += amount;

        token.safeTransfer(to, amount);

        emit PaymentExecuted(msg.sender, to, amount, requestHash, verifiedPayees[to].name);
    }

    // ─── Human-in-the-Loop Escalation Queue ────────────────────────────────

    /// @notice Request human owner approval for an over-limit or high-value payment
    /// @param to Verified payee destination
    /// @param amount Requested payment amount
    /// @param requestHash Unique payment identifier
    /// @return escalationId ID of the queued escalation
    function requestEscalation(
        address to,
        uint256 amount,
        bytes32 requestHash
    ) external returns (uint256 escalationId) {
        SessionPolicy storage policy = sessions[msg.sender];

        // Caller must be an active, non-revoked, non-expired session key
        if (!policy.active && !policy.revoked) {
            revert IAevumGuardVaultErrors.SessionNotFound(msg.sender);
        }
        if (policy.revoked) {
            revert IAevumGuardVaultErrors.SessionRevoked(msg.sender);
        }
        if (block.timestamp >= policy.expiresAt) {
            revert IAevumGuardVaultErrors.SessionExpired(msg.sender, policy.expiresAt, block.timestamp);
        }

        if (amount == 0) revert IAevumGuardVaultErrors.ZeroAmount();
        if (processedRequests[requestHash]) {
            revert IAevumGuardVaultErrors.RequestAlreadyProcessed(requestHash);
        }
        if (!verifiedPayees[to].active) revert IAevumGuardVaultErrors.UnverifiedPayee(to);

        escalationId = ++escalationCount;
        escalations[escalationId] = Escalation({
            id: escalationId,
            agentKey: msg.sender,
            to: to,
            amount: amount,
            requestHash: requestHash,
            createdAt: uint64(block.timestamp),
            status: EscalationStatus.Pending
        });

        emit EscalationRequested(escalationId, msg.sender, to, amount, requestHash);
    }

    /// @notice Approve and execute a pending escalation
    /// @param escalationId ID of the escalation to approve
    function approveEscalation(uint256 escalationId) external nonReentrant onlyOwner {
        if (escalationId == 0 || escalationId > escalationCount) {
            revert IAevumGuardVaultErrors.EscalationNotFound(escalationId);
        }

        Escalation storage esc = escalations[escalationId];
        if (esc.status != EscalationStatus.Pending) {
            revert IAevumGuardVaultErrors.EscalationNotPending(escalationId);
        }
        if (!verifiedPayees[esc.to].active) revert IAevumGuardVaultErrors.UnverifiedPayee(esc.to);
        if (processedRequests[esc.requestHash]) {
            revert IAevumGuardVaultErrors.RequestAlreadyProcessed(esc.requestHash);
        }

        uint256 bal = token.balanceOf(address(this));
        if (bal < esc.amount) revert IAevumGuardVaultErrors.InsufficientVaultBalance(bal, esc.amount);

        esc.status = EscalationStatus.Approved;
        processedRequests[esc.requestHash] = true;

        token.safeTransfer(esc.to, esc.amount);

        emit EscalationApproved(escalationId, msg.sender, esc.to, esc.amount, esc.requestHash);
    }

    /// @notice Reject a pending escalation
    /// @param escalationId ID of the escalation to reject
    function rejectEscalation(uint256 escalationId) external onlyOwner {
        if (escalationId == 0 || escalationId > escalationCount) {
            revert IAevumGuardVaultErrors.EscalationNotFound(escalationId);
        }

        Escalation storage esc = escalations[escalationId];
        if (esc.status != EscalationStatus.Pending) {
            revert IAevumGuardVaultErrors.EscalationNotPending(escalationId);
        }

        esc.status = EscalationStatus.Rejected;

        emit EscalationRejected(escalationId, msg.sender, esc.requestHash);
    }

    // ─── Frontend Read Helpers ─────────────────────────────────────────────

    /// @notice Fetch session policy details for an agent key
    /// @param agentKey Address of the agent session key
    function getSession(address agentKey) external view returns (SessionPolicy memory) {
        return sessions[agentKey];
    }

    /// @notice Calculate remaining daily spending allowance in the current 24-hour window
    /// @param agentKey Address of the agent session key
    function getRemainingDailyAllowance(address agentKey) external view returns (uint256) {
        SessionPolicy memory policy = sessions[agentKey];
        if (!policy.active || policy.revoked || block.timestamp >= policy.expiresAt) {
            return 0;
        }

        if (block.timestamp >= policy.windowStart + 1 days) {
            return policy.dailyLimit;
        }

        if (policy.spentInWindow >= policy.dailyLimit) {
            return 0;
        }

        return policy.dailyLimit - policy.spentInWindow;
    }

    /// @notice Fetch escalation details by ID
    /// @param escalationId Escalation ID
    function getEscalation(uint256 escalationId) external view returns (Escalation memory) {
        return escalations[escalationId];
    }
}
