# AevumGuard: On-Chain Spending Firewall for x402 AI Agents

> **Built for the QDay Aevum Builder Challenge #1 (DoraHacks)**  
> Live on **QDay Aevum Testnet** (Chain ID: `44005` | RPC: `https://rpc-test.qday.info`)

AevumGuard is an institutional-grade, non-custodial on-chain spending firewall and treasury controller designed for autonomous AI agents paying for HTTP 402 pay-per-request web services on the QDay Aevum network.

---

## ⚡ Problem Statement & Solution

### The Problem
Autonomous AI agents executing web3 workflows cannot be entrusted with unconstrained private keys:
1. **Unbounded Keys:** Storing root treasury keys in agent environments risks catastrophic balance drain.
2. **Prompt Injections & Rogue Payees:** Malicious APIs, man-in-the-middle redirects, or hijacked LLM prompts can instruct agents to send funds to unverified attacker addresses.
3. **Runaway Loops:** Infinite retry loops or compromised agent logic can rapidly deplete stablecoin balances.
4. **Replay Attacks:** Malicious endpoints can attempt to reuse prior transaction receipts or hashes to claim double payments.

### The Solution: AevumGuard
AevumGuard introduces a smart contract firewall (`AevumGuardVault.sol`) coupled with an agent SDK (`aevumGuardFetch`) and self-verified x402 payment protocol:
- **Confirmation of Payee (CoP):** Whitelist registry verifying payees by address, merchant name, and domain. Payments to unverified addresses revert instantly.
- **Scoped Session Policies:** Daily rolling spend limits and strict per-transaction caps bound agent keys.
- **Human-in-the-Loop Escalation:** Over-cap requests generate on-chain escalation tickets for treasury operator review.
- **Emergency Kill Switch:** Instant 1-click on-chain revocation of compromised agent keys.
- **Two-Stage Finality:** Real-time state distinguishing between `Payment Seen` (block inclusion) and `Payment Final` (Aevum finalized block tag).

---

## 🎥 Hackathon Demo Video (2m 45s)

Watch the end-to-end live demonstration of AevumGuard executed against the live QDay Aevum Testnet (`44005`):
- **Video File:** [`demo/aevumguard_demo_final.mp4`](demo/aevumguard_demo_final.mp4) (1080p @ 30fps, exactly 165 seconds, Nigerian male voiceover, ducked tech soundtrack, burned-in subtitles).
- **Features Demonstrated Live (Zero Mocks):**
  1. **Beat 1 (0:00 – 0:27):** The AI Agent Treasury Vulnerability — prompt injection attacks, infinite retry loops, and rogue drains.
  2. **Beat 2 (0:28 – 0:48):** Architecture & Live Aevum Testnet (`44005`) Dashboard overview.
  3. **Beat 3 (0:49 – 1:22):** Act 1 — Autonomous x402 payment settlement (`0.50 tUSD8`), explorer verification, and two-stage finality (`SEEN` → `FINAL`).
  4. **Beat 4 (1:23 – 1:49):** Act 2 — Over-cap escalation (`5.00 tUSD8`) and human-in-the-loop governance approval.
  5. **Beat 5 (1:50 – 2:27):** Act 3 — Real-time defense against prompt injection / unverified payee attack (`UnverifiedPayee` on-chain revert) + 1-click Emergency Kill Switch.
  6. **Beat 6 (2:28 – 2:45):** Summary & Open-Source Agent SDK.

---

## 🏗️ Architecture Flow

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Treasury Operator
    participant Vault as AevumGuardVault (Chain 44005)
    participant Agent as AI Agent (aevumGuardFetch)
    participant API as x402 Resource Server

    Admin->>Vault: setVerifiedPayee(API, "MarketFeed", "market.qday.info")
    Admin->>Vault: createSession(AgentKey, maxPerTx: 1.0, dailyLimit: 10.0)
    Admin->>Vault: deposit(100 tUSD8)

    Agent->>API: GET /api/x402/market-brief
    API-->>Agent: HTTP 402 (PAYMENT-REQUIRED header, requestHash, price: 0.50 tUSD8)

    alt Amount <= maxPerTx & Payee Verified
        Agent->>Vault: executePayment(API, 0.50 tUSD8, requestHash)
        Vault-->>Agent: PaymentExecuted (tUSD8 transferred to API)
        Agent->>API: GET /api/x402/market-brief + PAYMENT-SIGNATURE (txHash)
        API->>Vault: Verify receipt & event on Aevum RPC (44005)
        API-->>Agent: HTTP 200 (Market Intelligence Data)
    else Amount > maxPerTx (Escalation Flow)
        Agent->>Vault: requestEscalation(API, 5.00 tUSD8, requestHash)
        Vault-->>Admin: EscalationRequested Event
        Admin->>Vault: approveEscalation(escalationId)
        Admin->>API: POST /api/agent/complete-escalation
        API-->>Admin: HTTP 200 (Resource Delivered)
    else Payee Not Whitelisted (Attack Vector)
        Agent->>Vault: executePayment(AttackerAddress, 0.50 tUSD8, requestHash)
        Vault-->>Agent: REVERT: UnverifiedPayee(0xAttacker)
    end
```

---

## 🔗 Live Aevum Testnet Deployment Table

| Parameter | Value | Live Explorer Link |
|---|---|---|
| **Network Name** | QDay Aevum Testnet | `eip155:44005` |
| **Chain ID** | `44005` | `https://rpc-test.qday.info` |
| **RPC URL** | `https://rpc-test.qday.info` | `https://explorer-test.qday.info` |
| **Native Gas Token** | `tQDAY` (18 decimals) | [Faucet](https://fi.qday.info/en/dapps/faucet) |
| **EVM Target** | **Shanghai** (`solc 0.8.24`) | Legacy Type-0 Transactions |
| **Official Stablecoin (`tUSD8`)** | `0x456569838f1d43009A91ebA4263147Afd7233483` (6 decimals) | [`0x4565...3483`](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) |
| **AevumGuardVault Contract** | `0x87d4A1669336882e3355b83f953Ad3B8b944c908` | [`0x87d4...c908`](https://explorer-test.qday.info/address/0x87d4A1669336882e3355b83f953Ad3B8b944c908) |

### 📜 Live On-Chain Proof-of-Execution Hashes

| Action | Live Transaction Hash | Block | Status |
|---|---|---|---|
| **Deploy `AevumGuardVault`** | [`0x3dea5939a72f54eaa39954dd627a39d459699cfb523edf9ab6b0846f2cd293d3`](https://explorer-test.qday.info/tx/0x3dea5939a72f54eaa39954dd627a39d459699cfb523edf9ab6b0846f2cd293d3) | `3584872` | `0x1` (Success) |
| **Whitelist Payee (CoP)** | [`0xba5373ebecd4fd3e601e129c52daac4574d3cc33d7e025dc1d7aa0c2cc442554`](https://explorer-test.qday.info/tx/0xba5373ebecd4fd3e601e129c52daac4574d3cc33d7e025dc1d7aa0c2cc442554) | `3585054` | `0x1` (Success) |
| **Create Agent Session Key** | [`0x5c13d086b65da06ab6856e340498da906e4fa49e28babf9df66e2f6b8b5465d1`](https://explorer-test.qday.info/tx/0x5c13d086b65da06ab6856e340498da906e4fa49e28babf9df66e2f6b8b5465d1) | `3585054` | `0x1` (Success) |
| **Fund Treasury Deposit** | [`0xbbca078c194e0d71bb956b9a71cfda10ef89efa9d6d7af2205610e5552e55545`](https://explorer-test.qday.info/tx/0xbbca078c194e0d71bb956b9a71cfda10ef89efa9d6d7af2205610e5552e55545) | `3585054` | `0x1` (Success) |
| **Act 1: Autonomous Payment** | [`0xa444778c0afc407d563c352ddf43d80dff9d4b8847e7eb7a1424cbffb9f17902`](https://explorer-test.qday.info/tx/0xa444778c0afc407d563c352ddf43d80dff9d4b8847e7eb7a1424cbffb9f17902) | `3585459` | `0x1` (Success) |
| **Act 2: Over-Cap Escalation** | [`0x87eb104240de18c294f625275e86838a86394a245428671bd453cda4a6e7de5b`](https://explorer-test.qday.info/tx/0x87eb104240de18c294f625275e86838a86394a245428671bd453cda4a6e7de5b) | `3585551` | `0x1` (Escalation #1 Queued) |
| **Act 3: Prompt-Injection Defense** | On-Chain Revert: `UnverifiedPayee(0x6666666666666666666666666666666666666666)` | Real-Time RPC | Revert Verified |

---

## 🛡️ Production Hardening Checklist (Aevum-Specific)

- **Shanghai EVM Target:** Compiled strictly targeting `shanghai` with `solc 0.8.24`. Zero Cancun-specific opcodes (`MCOPY`, `TSTORE`, `TLOAD`, `BLOB*`).
- **Legacy Transactions Only:** All state-modifying write calls set `type: 'legacy'` (Type 0 transactions) to ensure seamless inclusion on Aevum Testnet.
- **Token Pinning & Zero-Transfer Defense:** Strictly pinned to official `tUSD8` (`0x456569838f1d43009A91ebA4263147Afd7233483`) and ignores zero-value transfer spam.
- **RPC Log Pagination:** `getVaultAuditLogs` paginates block ranges in batches of `<= 1000` blocks to observe Aevum RPC node constraints, keyed idempotently by `${txHash}:${logIndex}`.
- **Two-Stage Finality Tracking:** Compares receipt block height with `publicClient.getBlock({ blockTag: 'finalized' })` to deliver high-assurance `SEEN` vs `FINAL` status.

---

## 📦 Reusable Open-Source SDK Snippet

Integrate autonomous x402 spending protection into any AI agent with **5 lines of code**:

```typescript
import { aevumGuardFetch } from "@/lib/aevumGuardClient";

// Automatically handles 402 challenge, on-chain AevumGuard verification, and retry:
const response = await aevumGuardFetch("https://api.qday.info/api/x402/market-brief", {
  method: "GET",
  agentAccount: agentWalletAccount,
  vaultAddress: "0xYourAevumGuardVaultAddress",
});

const data = await response.json();
console.log("Unlocked Intelligence:", data);
```

---

## 🧪 How to Test the App (Step-by-Step for Judges)

### Option A: Test Live on Vercel (Fastest — Under 2 Minutes)
> **Live Production URL:** [https://aevumguard.vercel.app](https://aevumguard.vercel.app)

1. **Network Setup & Wallet Onboarding:**
   - Open the live Vercel app at **[https://aevumguard.vercel.app](https://aevumguard.vercel.app)**.
   - Click **"Switch / Add Aevum (44005)"** in the top navigation bar to automatically configure your wallet for QDay Aevum Testnet.
   - If you need testnet gas or tokens, grab native `tQDAY` and official `tUSD8` from the official [QDay Testnet Faucet](https://fi.qday.info/en/dapps/faucet).
   - Click **"Connect Wallet"** to link your owner/operator account.

2. **Act 1 — Autonomous x402 Settlement (`0.50 tUSD8`):**
   - Click **"Run Act 1: Authorized Micro-Payment"**.
   - Watch the live execution trace: The AI agent requests `/api/x402/market-brief`, receives an HTTP `402 Payment Required` challenge with a cryptographic `requestHash`, broadcasts a Type-0 legacy transaction to `AevumGuardVault.executePayment(...)` on Aevum Testnet, verifies the transaction on-chain, and unlocks the **MarketBrief Intelligence** payload.
   - Note the live clickable `https://explorer-test.qday.info/tx/...` link and the two-stage **`Payment Seen` → `Payment Final`** badge.

3. **Act 2 — Over-Cap Escalation & Governance Approval (`5.00 tUSD8`):**
   - Click **"Run Act 2: Over-Cap Escalation"**.
   - The agent calls `/api/x402/deep-audit` (`5.00 tUSD8`), which exceeds the configured per-transaction session limit (`1.00 tUSD8`).
   - The agent automatically routes the request to `AevumGuardVault.requestEscalation(...)`, emitting an `EscalationRequested` event and queuing Ticket #1.
   - Look at the **"Pending Escalations Queue"** below: The ticket appears with the merchant name, requested amount (`5.00 tUSD8`), and cryptographic request hash.
   - As the connected vault owner, click **"Approve & Unlock"** to authorize the legacy transaction on-chain and release the deep audit report.

4. **Act 3 — Prompt-Injection / Rogue Payee Attack Defense:**
   - Click **"Run Act 3: Prompt-Injection Attack"**.
   - Simulates a rogue or hijacked LLM prompt attempting to drain `50.00 tUSD8` to an unverified external attacker address (`0x6666666666666666666666666666666666666666`).
   - The contract instantly **reverts on-chain** with custom error `UnverifiedPayee`.
   - The UI decodes the revert in real time and displays a crimson **Confirmation of Payee (CoP) Defense Banner**, proving the on-chain firewall neutralized the drain.

5. **Kill Switch & Treasury Controls:**
   - Under the Governance & Treasury section, test the **1-Click Emergency Kill Switch** (`Revoke Session Key`) to instantly invalidate compromised agent session keys on-chain.
   - Use the **Confirmation of Payee Registry** to whitelist new merchant addresses or the **Deposit Module** to fund treasury liquidity.

---

### Option B: Test via API (`curl`)

You can test the live endpoints directly via HTTP:

```bash
# 1. Test HTTP 402 Payment Required Challenge
curl -i https://aevumguard.vercel.app/api/x402/market-brief
# Returns: HTTP/2 402 with base64 'payment-required' header containing scheme, payee, and requestHash

# 2. Query Live Vault Telemetry & Audit Logs
curl -s https://aevumguard.vercel.app/api/vault/status | jq .
# Returns: Live Aevum block heights, vault tUSD8 liquidity, active session policy, and paginated on-chain event logs

# 3. Trigger Autonomous Agent Execution (Act 1)
curl -s -X POST https://aevumguard.vercel.app/api/agent/run \
  -H "Content-Type: application/json" \
  -d '{"mode":"normal"}' | jq .
```

---

### Option C: Run Locally or Reproduce Smart Contract Tests

```bash
# 1. Smart Contract Tests (14 passing unit, fuzz, & integration tests)
cd contracts
forge test -vvv

# 2. Run Local Web Dashboard (3 commands)
cd web
pnpm install
cp ../.env.example .env.local
pnpm dev

# 3. Or Run with Docker Compose
docker compose up --build -d
```

---

## 🛠️ Monorepo Structure

```
AevumGuard/
├── contracts/
│   ├── src/
│   │   └── AevumGuardVault.sol        # Core firewall contract (Shanghai EVM)
│   ├── test/
│   │   ├── AevumGuardVault.t.sol      # 14 unit, fuzz, & integration tests
│   │   └── mocks/MockERC20.sol        # 6-decimal mock token for local testing
│   ├── script/
│   │   └── DeployAevumGuardVault.s.sol# Deployment script pinning live tUSD8
│   └── foundry.toml                   # Foundry config (evm_version = "shanghai")
├── web/
│   ├── Dockerfile                     # Multi-stage production container build
│   ├── src/
│   │   ├── app/
│   │   │   ├── page.tsx               # Production security control panel
│   │   │   └── api/
│   │   │       ├── x402/market-brief/ # 0.50 tUSD8 pay-per-request endpoint
│   │   │       ├── x402/deep-audit/   # 5.00 tUSD8 high-value endpoint
│   │   │       ├── agent/run/         # Live agent runner (Normal, Escalation, Attack)
│   │   │       ├── agent/complete-escalation/ # Post-approval unlock
│   │   │       └── vault/status/      # Live telemetry & audit logs
│   │   ├── components/
│   │   │   ├── Navbar.tsx             # Live telemetry, block pill, wallet connect
│   │   │   ├── AgentPlayground.tsx    # 3-Act live demo & interactive trace panel
│   │   │   ├── GovernanceAndTreasury.tsx # Session keys, limits, CoP registry, deposit
│   │   │   └── EscalationsAndAudit.tsx# Escalation queue & paginated audit log
│   │   └── lib/
│   │       ├── aevum.ts               # Viem chain definition, RPC client, error decoder
│   │       ├── wallet.ts              # Browser wallet & 1-click Aevum network adder
│   │       ├── aevumGuardClient.ts    # Agent client SDK
│   │       ├── x402Server.ts          # Server-side verification of Aevum payments
│   │       └── abi/                   # Strongly typed contracts ABI
├── docker-compose.yml                 # Turnkey container orchestrator
├── .env.example
├── LICENSE                            # MIT License
└── README.md
```

---

## 🏃 Quickstart

### 1. Smart Contracts
```bash
cd contracts

# Build contracts (Shanghai EVM)
forge build

# Run unit & fuzz test suite (14 passing tests)
forge test -vvv
```

### 2. Deploy to Aevum Testnet
```bash
cd contracts

# Set environment variables
export RPC_URL="https://rpc-test.qday.info"
export PRIVATE_KEY="<YOUR_DEPLOYER_PRIVATE_KEY>"

# Deploy with legacy transaction support
forge script script/DeployAevumGuardVault.s.sol:DeployAevumGuardVault \
  --rpc-url $RPC_URL \
  --broadcast \
  --legacy \
  -vvvv
```

### 3. Local Web Dashboard
```bash
cd web

# Install dependencies
pnpm install

# Configure environment variables (copy from .env.example)
cp ../.env.example .env.local

# Run development server
pnpm dev
```
Visit `http://localhost:3000` to interact with the dashboard.

### 4. Turnkey Docker Deployment
```bash
# Build and run with Docker Compose
docker compose up --build -d
```

---

## 🗺️ Mainnet & Phase 2 Roadmap

- **Hosted x402 Facilitator Integration:** Connect to QDay's upcoming turnkey x402 facilitator endpoint as soon as it deploys to Aevum Mainnet.
- **ERC-8004 Agent Identity Alignment:** Full integration with the on-chain ERC-8004 agent registry using the already scaffolded `bytes32 agentId` parameter in session keys.
- **Post-Quantum Hybrid Signatures:** Upgrade session key signing scheme to incorporate post-quantum cryptographic primitives alongside secp256k1 as QDay's native quantum resistance features roll out.

---

## 📜 License
MIT License. Built for the QDay Aevum Ecosystem.
