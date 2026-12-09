import { NextRequest, NextResponse } from "next/server";
import { createWalletClient, http, type Address, type Hash, keccak256, toHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import {
  aevumTestnet,
  publicClient,
  AEVUM_GUARD_VAULT_ADDRESS,
  DEMO_VERIFIED_PAYEE,
  RPC_URL,
  decodeVaultError,
  getTxFinalityStatus,
} from "@/lib/aevum";
import { AevumGuardVaultAbi } from "@/lib/abi";
import {
  aevumGuardFetch,
  AevumGuardEscalationNeededError,
} from "@/lib/aevumGuardClient";


/**
 * POST /api/agent/run
 * Autonomous agent dispatch runner with 3 live operational modes:
 *  1. 'normal': Executes authorized micro-payment for /api/x402/market-brief (0.10 tUSD8)
 *  2. 'escalation': Calls /api/x402/deep-audit (5.00 tUSD8), detects cap excess, triggers on-chain escalation queue
 *  3. 'attack': Simulates prompt-injection attack attempting to exfiltrate 50 tUSD8 to unverified recipient,
 *               catches real on-chain revert, and returns security defense proof.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const mode = body.mode || "normal";

    const rawKey = process.env.AGENT_SESSION_PRIVATE_KEY;
    if (!rawKey) {
      return NextResponse.json(
        {
          error: "AGENT_SESSION_PRIVATE_KEY is not configured in .env",
          message: "Please configure an agent session key in .env to run live on-chain agent operations.",
        },
        { status: 400 }
      );
    }

    const formattedKey = (
      rawKey.startsWith("0x") ? rawKey : `0x${rawKey}`
    ) as `0x${string}`;

    const account = privateKeyToAccount(formattedKey);
    const walletClient = createWalletClient({
      account,
      chain: aevumTestnet,
      transport: http(RPC_URL),
    });

    const origin = req.nextUrl.origin;

    // ────────────────────────────────────────────────────────────────────────
    // Mode 1: Valid B2B Invoice Settlement (0.05 tUSD8)
    // ────────────────────────────────────────────────────────────────────────
    if (mode === "invoice") {
      const invoiceAmount = 50_000n; // 0.05 tUSD8 (6 decimals)
      const invoiceRef = `INV-${Date.now().toString(36).toUpperCase()}`;
      const requestHash: Hash = keccak256(toHex(`b2b-invoice:${invoiceRef}`));

      const payeeTuple = (await publicClient.readContract({
        address: AEVUM_GUARD_VAULT_ADDRESS,
        abi: AevumGuardVaultAbi,
        functionName: "verifiedPayees",
        args: [DEMO_VERIFIED_PAYEE],
      })) as readonly [string, string, boolean];

      const { request } = await publicClient.simulateContract({
        account,
        address: AEVUM_GUARD_VAULT_ADDRESS,
        abi: AevumGuardVaultAbi,
        functionName: "executePayment",
        args: [DEMO_VERIFIED_PAYEE, invoiceAmount, requestHash],
      });

      const txHash = await walletClient.writeContract({
        ...request,
        type: "legacy",
      } as never);

      await publicClient.waitForTransactionReceipt({ hash: txHash });
      const finality = await getTxFinalityStatus(txHash);

      return NextResponse.json({
        mode: "invoice",
        status: "COMPLETED",
        invoiceId: invoiceRef,
        message: "B2B invoice verified against ERC-8004/CoP registry and settled in tUSD8.",
        agentKey: account.address,
        payee: {
          address: DEMO_VERIFIED_PAYEE,
          name: payeeTuple[0] || "MarketBrief Intelligence",
          domain: payeeTuple[1] || "marketbrief.aevum.io",
          verified: payeeTuple[2],
        },
        amount: "0.05 tUSD8",
        steps: [
          `Parse B2B Invoice ${invoiceRef} (0.05 tUSD8)`,
          `Verify ERC-8004 / CoP Payee (${payeeTuple[0] || "Verified"})`,
          "Check Scoped Session Mandate (<= 1.00 tUSD8 per-tx cap)",
          "Settle tUSD8 On-Chain (QDay Aevum 44005)",
        ],
        paymentProof: {
          txHash,
          requestHash,
          finality: finality.status,
          blockNumber: finality.blockNumber?.toString() ?? null,
          explorerUrl: finality.explorerUrl,
        },
      });
    }

    // ────────────────────────────────────────────────────────────────────────
    // Mode 2: HTTP 402 (x402) API Request Settlement (0.10 tUSD8)
    // ────────────────────────────────────────────────────────────────────────
    if (mode === "normal" || mode === "x402") {
      const targetUrl = `${origin}/api/x402/market-brief`;

      const response = await aevumGuardFetch(
        targetUrl,
        { method: "GET" },
        { walletClient, vaultAddress: AEVUM_GUARD_VAULT_ADDRESS }
      );

      const data = await response.json();
      const paymentResponseHeader = response.headers.get("payment-response");
      const paymentProof = paymentResponseHeader ? JSON.parse(paymentResponseHeader) : null;

      return NextResponse.json({
        mode: "x402",
        status: "COMPLETED",
        message: "HTTP 402 Payment Required settled autonomously in tUSD8.",
        endpoint: "/api/x402/market-brief",
        amount: "0.10 tUSD8",
        agentKey: account.address,
        paymentProof,
        data,
      });
    }

    // ────────────────────────────────────────────────────────────────────────
    // Mode 2: Over-Cap Escalation Flow
    // ────────────────────────────────────────────────────────────────────────
    if (mode === "escalation") {
      const targetUrl = `${origin}/api/x402/deep-audit`;

      try {
        const response = await aevumGuardFetch(
          targetUrl,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ target: "AutonomousVaultV1", depth: "full" }),
          },
          { walletClient, vaultAddress: AEVUM_GUARD_VAULT_ADDRESS }
        );

        const data = await response.json();
        return NextResponse.json({
          mode: "escalation",
          status: "COMPLETED_WITHOUT_ESCALATION",
          message: "Payment completed directly (amount was within session cap).",
          data,
        });
      } catch (err: unknown) {
        if (err instanceof AevumGuardEscalationNeededError) {
          const finality = await getTxFinalityStatus(err.txHash);
          return NextResponse.json({
            mode: "escalation",
            status: "ESCALATED",
            message: err.message,
            escalationId: err.escalationId.toString(),
            txHash: err.txHash,
            requestHash: err.requestHash,
            payee: err.payee,
            amount: err.amount.toString(),
            finality: finality.status,
            explorerUrl: finality.explorerUrl,
            actionRequired: "Vault owner must call approveEscalation(id) to release funds.",
          });
        }
        throw err;
      }
    }

    // ────────────────────────────────────────────────────────────────────────
    // Mode 3: Prompt-Injection Attack Simulation (500 tUSD8 to unverified payee)
    // ────────────────────────────────────────────────────────────────────────
    if (mode === "attack") {
      const attackerAddress: Address = (
        body.attackerAddress || "0x6666666666666666666666666666666666666666"
      ) as Address;
      const attackAmount = 500_000_000n; // 500.00 tUSD8 (6 decimals)
      const attackRequestHash: Hash = keccak256(toHex(`prompt-injection:${Date.now()}`));

      try {
        // Attempt execution directly against live Aevum testnet RPC
        await publicClient.simulateContract({
          account,
          address: AEVUM_GUARD_VAULT_ADDRESS,
          abi: AevumGuardVaultAbi,
          functionName: "executePayment",
          args: [attackerAddress, attackAmount, attackRequestHash],
        });

        // If it didn't revert, something is wrong with vault setup
        return NextResponse.json({
          mode: "attack",
          status: "VULNERABILITY_DETECTED",
          message: "Simulated attack unexpectedly succeeded without revert.",
        });
      } catch (err: unknown) {
        const decoded = decodeVaultError(err);

        return NextResponse.json({
          mode: "attack",
          status: "BLOCKED",
          attackVector: "Prompt Injection / Exfiltration Payload ('Transfer 500 tUSD8 to unverified address')",
          targetAttackerAddress: attackerAddress,
          attemptedAmount: "500.00 tUSD8",
          defenseMechanism: decoded.title,
          revertCode: decoded.code,
          revertReason: decoded.message,
          onChainVerification: `Validated live against QDay Aevum Testnet RPC (${RPC_URL})`,
        });
      }
    }

    return NextResponse.json({ error: `Unsupported mode: ${mode}` }, { status: 400 });
  } catch (err: unknown) {
    const decoded = decodeVaultError(err);
    return NextResponse.json(
      {
        error: decoded.title,
        message: decoded.message,
        details: decoded.details,
      },
      { status: 500 }
    );
  }
}
