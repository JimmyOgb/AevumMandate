import { NextResponse } from "next/server";
import { privateKeyToAccount } from "viem/accounts";
import {
  publicClient,
  AEVUM_GUARD_VAULT_ADDRESS,
  IDENTITY_REGISTRY_ADDRESS,
  TUSD8_ADDRESS,
  RPC_URL,
  EXPLORER_URL,
} from "@/lib/aevum";

/**
 * GET /api/status
 * Live backend health, QDay Aevum RPC connectivity, and deployed contract registry.
 */
export async function GET() {
  const startedAt = Date.now();
  let rpcOk = false;
  let blockNumber: string | null = null;
  let finalizedBlockNumber: string | null = null;
  let rpcError: string | null = null;

  try {
    const [latest, finalized] = await Promise.all([
      publicClient.getBlockNumber(),
      publicClient.getBlock({ blockTag: "finalized" }).catch(() => null),
    ]);
    rpcOk = true;
    blockNumber = latest.toString();
    finalizedBlockNumber = finalized?.number?.toString() ?? null;
  } catch (err: unknown) {
    rpcError = err instanceof Error ? err.message : String(err);
  }

  let agentAddress: string | null = null;
  const rawKey = process.env.AGENT_SESSION_PRIVATE_KEY;
  if (rawKey) {
    try {
      const formatted = (rawKey.startsWith("0x") ? rawKey : `0x${rawKey}`) as `0x${string}`;
      agentAddress = privateKeyToAccount(formatted).address;
    } catch {
      agentAddress = null;
    }
  }

  return NextResponse.json({
    ok: rpcOk,
    service: "AevumMandate Agent Backend",
    network: "QDay Aevum Testnet (Chain ID 44005)",
    rpcUrl: RPC_URL,
    explorerUrl: EXPLORER_URL,
    rpcHealth: {
      status: rpcOk ? "live" : "failed",
      blockNumber,
      finalizedBlockNumber,
      latencyMs: Date.now() - startedAt,
      error: rpcError,
    },
    agentBackend: {
      status: agentAddress ? "ready" : "unconfigured",
      agentAddress,
    },
    contracts: {
      AevumSmartVault: AEVUM_GUARD_VAULT_ADDRESS,
      IdentityRegistry: IDENTITY_REGISTRY_ADDRESS,
      tUSD8: TUSD8_ADDRESS,
    },
  });
}
