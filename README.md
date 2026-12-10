# AevumMandate
### *Scoped On-Chain Payment Mandates for Autonomous AI Agents on QDay Aevum (Chain ID `44005`)*

> **Built for the QDay Aevum Builder Challenge #1 (DoraHacks)** · [Hackathon Details](https://dorahacks.io/hackathon/qday/detail)  
> **Network:** QDay Aevum Testnet (`eip155:44005`) · **RPC:** `https://rpc-test.qday.info` · **Settlement Token:** `tUSD8` (`6 decimals`)

| Quick Access | Link |
|---|---|
| **Live App (Vercel)** | [https://aevummandate.vercel.app](https://aevummandate.vercel.app) |
| **Wallet-Free Demo (`/app`)** | [https://aevummandate.vercel.app/app](https://aevummandate.vercel.app/app) |
| **On-Chain Verifier (`/proof`)** | [https://aevummandate.vercel.app/proof](https://aevummandate.vercel.app/proof) |
| **Explorer Contract (`AevumGuardVault`)** | [`0x87d4A1669336882e3355b83f953Ad3B8b944c908`](https://explorer-test.qday.info/address/0x87d4A1669336882e3355b83f953Ad3B8b944c908) |
| **Deployed Contract Commit** | [`327dfa4ae4664fcce6e19479eb6a7772d62d6545`](https://github.com/JimmyOgb/AevumMandate/commit/327dfa4ae4664fcce6e19479eb6a7772d62d6545) |

---

## 60-Second Judge Verification Guide (Zero Wallet Needed)

1. **Inspect Live Telemetry (`/`):** Open [`/`](https://aevummandate.vercel.app/) to view real-time `AevumSmartVault` `tUSD8` balance, remaining 24h agent allowance, and latest on-chain event receipt pulled directly from `https://rpc-test.qday.info`.
2. **Run Wallet-Free Agent Triggers (`/app`):** Open [`/app`](https://aevummandate.vercel.app/app) and click:
   - **`Pay Valid B2B Invoice (0.05 tUSD8)`** — verifies ERC-8004/CoP payee status and settles `0.05 tUSD8` on-chain via the pre-funded backend session key.
   - **`Pay HTTP 402 (x402) API Request`** — calls `/api/x402/market-brief`, intercepts `402 Payment Required`, settles `0.10 tUSD8` on-chain, and unlocks the response.
   - **`Simulate Prompt-Injection Attack`** — attempts to exfiltrate `500.00 tUSD8` to an unverified address (`0x6666...6666`), catches the live Solidity revert, and displays the decoded plain-language block (`UNVERIFIED_PAYEE` / `EXCEEDS_PER_TX_LIMIT`).
3. **Verify RPC & Contract Logs (`/proof`):** Open [`/proof`](https://aevummandate.vercel.app/proof) to confirm live RPC block height, `/api/status` health, deployed contract links, and paginated on-chain vault events.

---

## Problem & Solution

Autonomous AI agents executing B2B procurement or HTTP 402 pay-per-request APIs cannot safely hold unconstrained treasury private keys:
- **Unbounded Spend & Runaway Loops:** A single bug or retry loop can drain an entire wallet.
- **Prompt Injection & Rogue Payees:** Poisoned invoices or hijacked LLM prompts can redirect funds to attacker addresses.
- **Replay Attacks:** Malicious endpoints can attempt to reuse prior transaction receipts.

**AevumMandate** solves this at the smart-contract layer (`AevumGuardVault.sol`):
- **Strict Key Separation:** Owner treasury keys remain cold; agents operate with scoped session keys.
- **Per-Tx & Rolling 24h Caps:** `maxPerTx` and `dailyLimit` are enforced atomically in Solidity (`executePayment`).
- **ERC-8004 Confirmation of Payee (CoP):** Every recipient must be active in `verifiedPayees` (`IdentityRegistry` module).
- **1-Click Emergency Revocation:** Owners can call `revokeSession(agentKey)` at any time to permanently kill a compromised key.

---

## System Architecture & Integration Depth

- **`/contracts`:** Foundry project (`solc 0.8.24`, `evm_version = "shanghai"`) containing `AevumGuardVault.sol`, unit/fuzz tests (`forge test`), and deployment scripts.
- **`/agent` (Next.js API Routes in `web/src/app/api/`):**
  - `/api/status` — Live QDay Aevum RPC health, block height, and contract registry.
  - `/api/vault/status` — Live `tUSD8` liquidity, active session policy, `verifiedPayees` check, escalations, and paginated audit logs.
  - `/api/agent/run` — Wallet-free Judge Mode runner (`invoice`, `x402`, `attack`, `escalation`).
  - `/api/x402/market-brief` & `/api/x402/deep-audit` — HTTP 402 pay-per-request endpoints verified on-chain.
- **`/web`:** Next.js App Router + Tailwind CSS + `viem` terminal with 3 clean routes (`/`, `/app`, `/proof`).

```mermaid
flowchart LR
    Owner["Treasury Owner (Optional Wallet)"] -->|"deposit tUSD8 / createSession / revokeSession"| Vault["AevumGuardVault (Chain 44005)"]
    AgentUI["/app Judge Mode UI"] -->|"POST /api/agent/run"| Backend["/agent API (Session Key)"]
    Backend -->|"GET /api/x402/market-brief"| X402["HTTP 402 Endpoint"]
    X402 -->|"402 Payment Required (requestHash)"| Backend
    Backend -->|"executePayment (Type-0 Legacy Tx)"| Vault
    Vault -->|"Verified CoP & Within Cap -> Transfer tUSD8"| X402
    Vault -->|"UnverifiedPayee / ExceedsPerTxLimit -> Revert"| Backend
    ProofUI["/proof Verifier"] -->|"GET /api/status & /api/vault/status"| RPC["https://rpc-test.qday.info"]
```

### Concrete API Examples

```bash
# 1. Check live RPC & backend health
curl -s https://aevummandate.vercel.app/api/status | jq .
# -> { "ok": true, "rpcHealth": { "status": "live", "blockNumber": "..." }, "agentBackend": { "status": "ready" } }

# 2. Fetch live vault telemetry, session policy & paginated logs
curl -s https://aevummandate.vercel.app/api/vault/status | jq .

# 3. Execute wallet-free B2B invoice settlement (0.05 tUSD8)
curl -s -X POST https://aevummandate.vercel.app/api/agent/run \
  -H "Content-Type: application/json" \
  -d '{"mode":"invoice"}' | jq .

# 4. Execute wallet-free HTTP 402 (x402) API settlement (0.10 tUSD8)
curl -s -X POST https://aevummandate.vercel.app/api/agent/run \
  -H "Content-Type: application/json" \
  -d '{"mode":"x402"}' | jq .

# 5. Simulate live prompt-injection attack (500 tUSD8 to unverified address -> decoded revert)
curl -s -X POST https://aevummandate.vercel.app/api/agent/run \
  -H "Content-Type: application/json" \
  -d '{"mode":"attack"}' | jq .
# -> { "mode": "attack", "status": "BLOCKED", "revertCode": "UNVERIFIED_PAYEE", ... }
```

### Known Constraints (QDay Aevum Testnet)
- **Explorer Source Verification:** QDay Aevum Testnet's Blockscout explorer does not currently support automated Foundry/Sourcify verification via API. To guarantee transparency, the exact deployed bytecode (`solc 0.8.24`, Shanghai EVM) is pinned to GitHub commit [`327dfa4ae4664fcce6e19479eb6a7772d62d6545`](https://github.com/JimmyOgb/AevumMandate/commit/327dfa4ae4664fcce6e19479eb6a7772d62d6545).
- **6-Decimal Stablecoin (`tUSD8`):** All `tUSD8` amounts use `6` decimals (`1.00 tUSD8 = 1_000_000` base units), while native `tQDAY` gas uses `18` decimals.
- **RPC `getLogs` Window & Legacy Tx:** `getVaultAuditLogs` paginates `eth_getLogs` in `<= 999`-block chunks to respect Aevum RPC limits, and all state-modifying writes use Type-0 (`legacy`) transactions.

---

## Live Aevum Testnet (`44005`) On-Chain Proof

| Asset / Action | Address / Transaction Hash | Block | Explorer Link |
|---|---|---|---|
| **`AevumGuardVault` (Vault + CoP/Identity)** | `0x87d4A1669336882e3355b83f953Ad3B8b944c908` | — | [`0x87d4...c908`](https://explorer-test.qday.info/address/0x87d4A1669336882e3355b83f953Ad3B8b944c908) |
| **Official `tUSD8` (6 decimals)** | `0x456569838f1d43009A91ebA4263147Afd7233483` | — | [`0x4565...3483`](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) |
| **Contract Deployment** | `0x3dea5939a72f54eaa39954dd627a39d459699cfb523edf9ab6b0846f2cd293d3` | `3584872` | [`View Tx`](https://explorer-test.qday.info/tx/0x3dea5939a72f54eaa39954dd627a39d459699cfb523edf9ab6b0846f2cd293d3) |
| **Vault Deposit (`tUSD8`)** | `0xbbca078c194e0d71bb956b9a71cfda10ef89efa9d6d7af2205610e5552e55545` | `3585054` | [`View Tx`](https://explorer-test.qday.info/tx/0xbbca078c194e0d71bb956b9a71cfda10ef89efa9d6d7af2205610e5552e55545) |
| **Session Authorization (`createSession`)** | `0x5c13d086b65da06ab6856e340498da906e4fa49e28babf9df66e2f6b8b5465d1` | `3585054` | [`View Tx`](https://explorer-test.qday.info/tx/0x5c13d086b65da06ab6856e340498da906e4fa49e28babf9df66e2f6b8b5465d1) |
| **Live `tUSD8` x402 Settlement** | `0xa444778c0afc407d563c352ddf43d80dff9d4b8847e7eb7a1424cbffb9f17902` | `3585459` | [`View Tx`](https://explorer-test.qday.info/tx/0xa444778c0afc407d563c352ddf43d80dff9d4b8847e7eb7a1424cbffb9f17902) |
| **Live Session Revocation (`revokeSession`)** | `0x79722c6253eb9a36cc4e021b2c8b0e5014f17d83c49c3d9b097bae67e8f7b81e` | `5272672` | [`View Tx`](https://explorer-test.qday.info/tx/0x79722c6253eb9a36cc4e021b2c8b0e5014f17d83c49c3d9b097bae67e8f7b81e) |

---

## Judging Criteria Mapping (DoraHacks Criteria 1–8)

| # | Criterion | Implementation in AevumMandate |
|---|---|---|
| **1** | **UX & Polish** | 3-route financial terminal ([`/`](web/src/app/page.tsx), [`/app`](web/src/app/app/page.tsx), [`/proof`](web/src/app/proof/page.tsx)) verified at `390x844` with zero raw hex errors. |
| **2** | **Demo & Accessibility** | Wallet-free Judge Mode in [`AgentPlayground.tsx`](web/src/components/AgentPlayground.tsx) backed by [`/api/agent/run`](web/src/app/api/agent/run/route.ts). |
| **3** | **Documentation** | 60-second judge checklist, API `curl` examples, known Aevum constraints, and live tx proof table in `README.md`. |
| **4** | **Innovation** | HTTP 402 (`x402`) autonomous settlement combined with on-chain ERC-8004 Confirmation of Payee and scoped session mandates. |
| **5** | **Technical Quality** | Shanghai-targeted Solidity ([`AevumGuardVault.sol`](contracts/src/AevumGuardVault.sol)), typed `viem` ABI ([`index.ts`](web/src/lib/abi/index.ts)), and zero-error ESLint + TypeScript build. |
| **6** | **Real-World Utility** | B2B invoice settlement + pay-per-request API procurement with human-in-the-loop escalation ([`EscalationsAndAudit.tsx`](web/src/components/EscalationsAndAudit.tsx)). |
| **7** | **Safety & Controls** | Per-tx/24h caps, replay protection, `UnverifiedPayee` reverts, and 1-click `revokeSession` kill switch ([`GovernanceAndTreasury.tsx`](web/src/components/GovernanceAndTreasury.tsx)). |
| **8** | **Ecosystem Contribution** | Open-source MIT-licensed vault contract, `aevumGuardFetch` x402 SDK ([`aevumGuardClient.ts`](web/src/lib/aevumGuardClient.ts)), and `decodeVaultError` helper ([`aevum.ts`](web/src/lib/aevum.ts)). |

---

## Turnkey Local Setup, Environment Variables & Docker

### Environment Variables (`.env.example`)
| Variable | Description | Default / Example |
|---|---|---|
| `NEXT_PUBLIC_AEVUM_RPC_URL` | QDay Aevum Testnet RPC | `https://rpc-test.qday.info` |
| `NEXT_PUBLIC_AEVUM_CHAIN_ID` | Aevum Chain ID | `44005` |
| `NEXT_PUBLIC_AEVUM_EXPLORER_URL` | Block Explorer URL | `https://explorer-test.qday.info` |
| `NEXT_PUBLIC_TUSD8_ADDRESS` | Official `tUSD8` ERC-20 | `0x456569838f1d43009A91ebA4263147Afd7233483` |
| `NEXT_PUBLIC_TUSD8_DECIMALS` | Stablecoin decimals | `6` |
| `AEVUM_GUARD_VAULT_ADDRESS` | Deployed Vault address | `0x87d4A1669336882e3355b83f953Ad3B8b944c908` |
| `DEPLOYER_PRIVATE_KEY` | Optional (contract deploy only) | — |
| `AGENT_SESSION_PRIVATE_KEY` | Pre-funded testnet session key for `/app` Judge Mode | — |

### Run Locally
```bash
cd web
npm install
cp ../.env.example .env.local   # add AGENT_SESSION_PRIVATE_KEY for live Judge Mode writes
npm run dev                     # opens http://localhost:3000
```

### Run with Docker Compose
```bash
docker compose up --build -d
```

---

## What's Next: Path to Production, Monetization & QDay Mainnet

AevumMandate is built around a **zero-incentive B2B pain point**: a single prompt-injection drain or runaway x402 loop can wipe an AI agent's operating budget. Teams running autonomous payments generally pay for hard treasury guardrails without needing token incentives—the same reason organizations pay for transaction firewalls and policy engines like Blowfish, Blockaid, or Fireblocks.

### Why Teams Pay & Stay

| Dimension | Assessment | Rationale |
| :--- | :--- | :--- |
| **Zero-Incentive Demand** | B2B-native | Protecting live operating budgets from prompt-injection exfiltration and runaway spend solves an immediate financial risk. |
| **Defensible Wedge** | Beyond session keys | Basic spend caps and revocable keys are quickly becoming table stakes. AevumMandate's wedge is combining **prompt-injection defense + human-in-the-loop escalation + on-chain ERC-8004 / x402 verification** into a corporate spend-control layer for AI agents. |
| **Organic Retention** | High once integrated | Once an agent team wires the TypeScript SDK and vault policies into its production x402 payment loop, switching costs are high even in quiet markets. |

### Monetization Model

Individual developers experimenting on testnet stay on a free tier. Revenue targets AI agent startups, automated ops/trading teams, and API marketplaces across three tiers:

- **Usage-Based x402 Metering:** A small flat fee or basis-point cut (e.g., 0.05%–0.15% per policy-verified settlement) on production stablecoin volume.
- **SDK & Policy SaaS Tier:** Free for single-agent spend caps; paid monthly plans (typically $49–$299/mo for dev infrastructure) for multi-agent fleets, human-in-the-loop escalation workflows, audit logs, and custom policy rules.
- **Enterprise Treasury Compliance:** Custom pricing for organizations requiring managed ERC-8004 payee allowlisting, role-based approvals, and verifiable on-chain audit trails for finance and legal sign-off.

### Immediate Post-Hackathon Roadmap & Ecosystem Contribution

1. **Design-Partner Pilots (3–5 Active Agent Teams):** Onboard 3–5 builder teams running real API and compute budgets to integrate the `aevumGuardFetch` TypeScript SDK and validate policy ergonomics ahead of QDay Mainnet launch.
2. **QDay Mainnet Production Launch:** Deploy `AevumGuardVault` to QDay Mainnet with external ERC-8004 registry integration, hosted x402 facilitator support, and Phase 2 hybrid post-quantum signature migration.
3. **Cross-EVM SDK Onboarding Funnel:** Package the MIT-licensed TypeScript SDK (`aevumGuardFetch`), vault ABI, and `decodeVaultError` utilities as a reusable EVM spend-control layer so teams operating on other EVM chains can adopt the same policy interface and route high-frequency agentic settlements onto QDay Mainnet's low-cost, post-quantum rail.
