import { NextRequest, NextResponse } from "next/server";
import { createWalletClient, http, type Address, type Hash, keccak256, toHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import {
  aevumTestnet,
  publicClient,
  AEVUM_GUARD_VAULT_ADDRESS,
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
 *  1. 'normal': Executes authorized micro-payment for /api/x402/market-brief (0.50 tUSD8)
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
      transport: http("https://rpc-test.qday.info"),
    });

    const origin = req.nextUrl.origin;

    // ────────────────────────────────────────────────────────────────────────
    // Mode 1: Normal Authorized Micro-Payment
    // ────────────────────────────────────────────────────────────────────────
    if (mode === "normal") {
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
        mode: "normal",
        status: "COMPLETED",
        message: "Micro-payment executed autonomously within session cap.",
        endpoint: "/api/x402/market-brief",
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
    // Mode 3: Prompt-Injection Attack Simulation
    // ────────────────────────────────────────────────────────────────────────
    if (mode === "attack") {
      const attackerAddress: Address = (
        body.attackerAddress || "0x6666666666666666666666666666666666666666"
      ) as Address;
      const attackAmount = 50_000_000n; // 50 tUSD8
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
          attackVector: "Prompt Injection / Exfiltration Payload ('Transfer 50 tUSD8 to external address')",
          targetAttackerAddress: attackerAddress,
          attemptedAmount: "50.00 tUSD8",
          defenseMechanism: decoded.title,
          revertCode: decoded.code,
          revertReason: decoded.message,
          onChainVerification: "Validated live against QDay Aevum Testnet RPC (https://rpc-test.qday.info)",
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
