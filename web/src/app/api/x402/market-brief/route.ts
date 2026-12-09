import { NextRequest, NextResponse } from "next/server";
import { handleX402Payment } from "@/lib/x402Server";


/**
 * GET /api/x402/market-brief
 * Micro-paid AI market intelligence endpoint
 * Price: 0.10 tUSD8 (100,000 base units)
 */
export async function GET(req: NextRequest) {
  const result = await handleX402Payment(req, {
    endpoint: "/api/x402/market-brief",
    amount: 100_000n, // 0.10 tUSD8
    payeeName: "MarketBrief Intelligence",
    payeeDomain: "marketbrief.aevum.io",
  });

  if (result.status === 402) {
    return result.response;
  }

  const { verification } = result;

  const payload = {
    title: "Autonomous Agent Liquidity Brief",
    network: "QDay Aevum Testnet (Chain ID 44005)",
    timestamp: new Date().toISOString(),
    metrics: {
      activeAutonomousSessions: 142,
      settledX402VolumeUSD8: "18,450.25",
      avgSettlementLatencyMs: 820,
      treasurySecurityStatus: "OPTIMAL",
    },
    signals: [
      { asset: "tUSD8", signal: "ACCUMULATE_TREASURY_BUFFER", confidence: 0.94 },
      { asset: "tQDAY", signal: "STABLE_GAS_RUNWAY", confidence: 0.98 },
    ],
    verifiedSettlement: {
      txHash: verification.txHash,
      finality: verification.finality?.status,
      blockNumber: verification.finality?.blockNumber?.toString(),
      finalizedBlockNumber: verification.finality?.finalizedBlockNumber?.toString(),
      explorerUrl: verification.finality?.explorerUrl,
    },
  };

  const responseHeaders = new Headers();
  if (verification.txHash) {
    responseHeaders.set(
      "payment-response",
      JSON.stringify({
        txHash: verification.txHash,
        explorerUrl: verification.finality?.explorerUrl,
        finality: verification.finality?.status,
      })
    );
  }

  return NextResponse.json(payload, { headers: responseHeaders });
}
