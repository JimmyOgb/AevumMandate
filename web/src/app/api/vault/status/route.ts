import { NextRequest, NextResponse } from "next/server";
import { type Address } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import {
  publicClient,
  AEVUM_GUARD_VAULT_ADDRESS,
  IDENTITY_REGISTRY_ADDRESS,
  DEMO_VERIFIED_PAYEE,
  TUSD8_ADDRESS,
  getVaultAuditLogs,
} from "@/lib/aevum";
import { AevumGuardVaultAbi, erc20Abi } from "@/lib/abi";


/**
 * GET /api/vault/status
 * Returns comprehensive live state of AevumGuardVault on QDay Aevum Testnet:
 *  - Vault tUSD8 liquidity
 *  - Active agent session policy & remaining 24h allowance
 *  - Pending escalations awaiting governance signature
 *  - Live paginated audit event logs (with SEEN vs FINAL status)
 *  - Latest block & finalized block numbers
 */
export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const requestedVault = (searchParams.get("vault") || AEVUM_GUARD_VAULT_ADDRESS) as Address;

    const [currentBlock, finalizedBlock] = await Promise.all([
      publicClient.getBlockNumber(),
      publicClient.getBlock({ blockTag: "finalized" }).catch(() => null),
    ]);

    const finalizedNumber = finalizedBlock?.number ?? 0n;

    // If vault is unconfigured placeholder, return network connectivity info
    if (requestedVault === "0x0000000000000000000000000000000000000000") {
      return NextResponse.json({
        network: "QDay Aevum Testnet (Chain ID 44005)",
        status: "VAULT_NOT_DEPLOYED",
        message: "No vault address configured. Deploy with `forge script script/DeployAevumGuardVault.s.sol`.",
        currentBlock: currentBlock.toString(),
        finalizedBlock: finalizedNumber.toString(),
        twoStateFinalitySupported: true,
      });
    }

    // Determine agent key to inspect (query param or from env)
    let agentAddress: Address | null = null;
    const agentParam = searchParams.get("agent");
    if (agentParam && agentParam.startsWith("0x")) {
      agentAddress = agentParam as Address;
    } else if (process.env.AGENT_SESSION_PRIVATE_KEY) {
      try {
        const raw = process.env.AGENT_SESSION_PRIVATE_KEY;
        const key = (raw.startsWith("0x") ? raw : `0x${raw}`) as `0x${string}`;
        agentAddress = privateKeyToAccount(key).address;
      } catch {
        // Ignore invalid env key
      }
    }

    // Live contract queries
    const [balanceRaw, ownerAddress, escalationCountRaw, payeeTuple] = await Promise.all([
      publicClient.readContract({
        address: TUSD8_ADDRESS,
        abi: erc20Abi,
        functionName: "balanceOf",
        args: [requestedVault],
      }).catch(() => 0n),

      publicClient.readContract({
        address: requestedVault,
        abi: AevumGuardVaultAbi,
        functionName: "owner",
      }).catch(() => "0x0000000000000000000000000000000000000000" as Address),

      publicClient.readContract({
        address: requestedVault,
        abi: AevumGuardVaultAbi,
        functionName: "escalationCount",
      }).catch(() => 0n),

      publicClient.readContract({
        address: requestedVault,
        abi: AevumGuardVaultAbi,
        functionName: "verifiedPayees",
        args: [DEMO_VERIFIED_PAYEE],
      }).catch(() => null) as Promise<readonly [string, string, boolean] | null>,
    ]);

    // Agent session query
    let sessionData = null;
    let remainingDailyAllowance = 0n;

    interface RawSessionPolicy {
      maxPerTx: bigint;
      dailyLimit: bigint;
      spentInWindow: bigint;
      windowStart: bigint;
      expiresAt: bigint;
      active: boolean;
      revoked: boolean;
      agentId: `0x${string}`;
    }

    interface RawEscalation {
      id: bigint;
      agentKey: Address;
      to: Address;
      amount: bigint;
      requestHash: `0x${string}`;
      createdAt: bigint;
      status: number;
    }

    if (agentAddress) {
      const [policy, allowance] = await Promise.all([
        publicClient.readContract({
          address: requestedVault,
          abi: AevumGuardVaultAbi,
          functionName: "getSession",
          args: [agentAddress],
        }).catch(() => null) as Promise<RawSessionPolicy | null>,

        publicClient.readContract({
          address: requestedVault,
          abi: AevumGuardVaultAbi,
          functionName: "getRemainingDailyAllowance",
          args: [agentAddress],
        }).catch(() => 0n) as Promise<bigint>,
      ]);

      if (policy && policy.active !== undefined) {
        sessionData = {
          agentKey: agentAddress,
          maxPerTx: (Number(policy.maxPerTx) / 1e6).toFixed(2),
          dailyLimit: (Number(policy.dailyLimit) / 1e6).toFixed(2),
          spentInWindow: (Number(policy.spentInWindow) / 1e6).toFixed(2),
          windowStart: new Date(Number(policy.windowStart) * 1000).toISOString(),
          expiresAt: new Date(Number(policy.expiresAt) * 1000).toISOString(),
          active: policy.active,
          revoked: policy.revoked,
          agentId: policy.agentId,
        };
      }
      remainingDailyAllowance = allowance || 0n;
    }

    // Escalations query (read recent escalations)
    const totalEscalations = Number(escalationCountRaw);
    const escalationsList = [];
    const maxToFetch = Math.min(totalEscalations, 10);

    for (let id = totalEscalations; id > totalEscalations - maxToFetch && id > 0; id--) {
      try {
        const esc = (await publicClient.readContract({
          address: requestedVault,
          abi: AevumGuardVaultAbi,
          functionName: "getEscalation",
          args: [BigInt(id)],
        })) as RawEscalation;

        const statusNames = ["Pending", "Approved", "Rejected"];
        escalationsList.push({
          id: esc.id.toString(),
          agentKey: esc.agentKey,
          to: esc.to,
          amountUSD8: (Number(esc.amount) / 1e6).toFixed(2),
          requestHash: esc.requestHash,
          createdAt: new Date(Number(esc.createdAt) * 1000).toISOString(),
          status: statusNames[esc.status] || "Unknown",
        });
      } catch {
        // Continue
      }
    }

    // Paginated audit logs
    const auditLogs = await getVaultAuditLogs(undefined, requestedVault);

    const payload = {
      network: "QDay Aevum Testnet (Chain ID 44005)",
      vaultAddress: requestedVault,
      identityRegistryAddress: IDENTITY_REGISTRY_ADDRESS,
      tusd8Address: TUSD8_ADDRESS,
      owner: ownerAddress,
      verifiedPayee: payeeTuple
        ? {
            address: DEMO_VERIFIED_PAYEE,
            name: payeeTuple[0],
            domain: payeeTuple[1],
            active: payeeTuple[2],
          }
        : null,
      tusd8Balance: {
        raw: balanceRaw.toString(),
        formatted: (Number(balanceRaw) / 1e6).toFixed(2),
      },
      currentBlock: currentBlock.toString(),
      finalizedBlock: finalizedNumber.toString(),
      session: sessionData,
      remainingDailyAllowanceUSD8: (Number(remainingDailyAllowance) / 1e6).toFixed(2),
      pendingEscalations: escalationsList.filter((e) => e.status === "Pending"),
      allRecentEscalations: escalationsList,
      recentAuditLogs: auditLogs.slice(0, 20),
    };

    // Serialize any nested BigInts safely for JSON response
    const safePayload = JSON.parse(
      JSON.stringify(payload, (_, v) => (typeof v === "bigint" ? v.toString() : v))
    );

    return NextResponse.json(safePayload);
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error: "Failed to fetch vault status",
        message: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
