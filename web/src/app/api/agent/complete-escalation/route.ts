import { NextRequest, NextResponse } from "next/server";
import { type Hash } from "viem";


/**
 * POST /api/agent/complete-escalation
 * Once a pending escalation is approved by the vault owner on-chain,
 * the agent submits the approval transaction hash to claim the unlocked x402 resource.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { approvalTxHash, requestHash } = body as {
      approvalTxHash?: Hash;
      requestHash?: Hash;
    };

    if (!approvalTxHash || !requestHash) {
      return NextResponse.json(
        { error: "Missing required fields: approvalTxHash and requestHash are required." },
        { status: 400 }
      );
    }

    const origin = req.nextUrl.origin;
    const targetUrl = `${origin}/api/x402/deep-audit`;

    const signaturePayload = Buffer.from(
      JSON.stringify({ txHash: approvalTxHash, requestHash })
    ).toString("base64");

    const response = await fetch(targetUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "payment-signature": signaturePayload,
      },
      body: JSON.stringify({ target: "AutonomousVaultV1", action: "claim_escalated_audit" }),
    });

    const data = await response.json();
    return NextResponse.json({
      status: response.ok ? "UNLOCKED" : "VERIFICATION_FAILED",
      statusCode: response.status,
      approvalTxHash,
      requestHash,
      report: data,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error: "Failed to complete escalation",
        message: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
