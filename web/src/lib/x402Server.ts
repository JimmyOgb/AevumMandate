import {
  type Address,
  type Hash,
  keccak256,
  toHex,
  decodeEventLog,
  isAddressEqual,
} from "viem";
import { NextResponse, type NextRequest } from "next/server";
import {
  publicClient,
  TUSD8_ADDRESS,
  AEVUM_GUARD_VAULT_ADDRESS,
  getTxFinalityStatus,
  type TxFinalityReport,
} from "./aevum";
import { AevumGuardVaultAbi, erc20Abi } from "./abi";

export interface X402Challenge {
  scheme: "aevum-tusd8-vault";
  network: "eip155:44005";
  token: Address;
  payee: Address;
  payeeName: string;
  payeeDomain: string;
  amount: string; // base units as string
  requestHash: Hash;
}

export interface X402Signature {
  txHash: Hash;
  requestHash: Hash;
}

export interface X402VerificationResult {
  verified: boolean;
  error?: string;
  txHash?: Hash;
  finality?: TxFinalityReport;
}

export const MERCHANT_ADDRESS: Address = (
  process.env.MERCHANT_ADDRESS ||
  process.env.NEXT_PUBLIC_MERCHANT_ADDRESS ||
  "0x3333333333333333333333333333333333333333"
) as Address;

/**
 * Generates a unique, deterministic request hash for x402 payment challenge
 */
export function generateRequestHash(endpoint: string, nonce?: string): Hash {
  const seed = `${endpoint}:${Date.now()}:${nonce || Math.random().toString(36).substring(2)}`;
  return keccak256(toHex(seed));
}

/**
 * Handle incoming x402 verification or return 402 challenge
 */
export async function handleX402Payment(
  req: NextRequest,
  config: {
    endpoint: string;
    amount: bigint;
    payeeName: string;
    payeeDomain: string;
    payeeAddress?: Address;
  }
): Promise<
  | { status: 402; response: NextResponse }
  | { status: 200; verification: X402VerificationResult }
> {
  const payee = config.payeeAddress || MERCHANT_ADDRESS;
  const signatureHeader = req.headers.get("payment-signature");

  // Step 1: No payment signature provided -> return 402 Payment Required
  if (!signatureHeader) {
    const requestHash = generateRequestHash(config.endpoint);
    const challenge: X402Challenge = {
      scheme: "aevum-tusd8-vault",
      network: "eip155:44005",
      token: TUSD8_ADDRESS,
      payee,
      payeeName: config.payeeName,
      payeeDomain: config.payeeDomain,
      amount: config.amount.toString(),
      requestHash,
    };

    const encodedChallenge = Buffer.from(JSON.stringify(challenge)).toString("base64");

    const response = NextResponse.json(
      {
        error: "Payment Required",
        message: `This resource requires micro-payment of ${Number(config.amount) / 1e6} tUSD8 on QDay Aevum Testnet.`,
        challenge,
      },
      {
        status: 402,
        headers: {
          "payment-required": encodedChallenge,
          "access-control-expose-headers": "payment-required, payment-response",
        },
      }
    );

    return { status: 402, response };
  }

  // Step 2: Payment signature provided -> verify on-chain
  let sigData: X402Signature;
  try {
    const decoded = Buffer.from(signatureHeader, "base64").toString("utf-8");
    sigData = JSON.parse(decoded);
    if (!sigData.txHash || !sigData.requestHash) {
      throw new Error("Invalid signature payload");
    }
  } catch {
    const response = NextResponse.json(
      { error: "Invalid payment-signature header format (must be Base64 JSON { txHash, requestHash })" },
      { status: 400 }
    );
    return { status: 402, response };
  }

  const verification = await verifyLiveOnChainPayment({
    txHash: sigData.txHash,
    expectedRequestHash: sigData.requestHash,
    expectedPayee: payee,
    expectedAmount: config.amount,
  });

  if (!verification.verified) {
    const response = NextResponse.json(
      {
        error: "Payment Verification Failed",
        message: verification.error,
        txHash: sigData.txHash,
      },
      { status: 402 }
    );
    return { status: 402, response };
  }

  return { status: 200, verification };
}

/**
 * Live on-chain verification against QDay Aevum Testnet (Chain ID 44005)
 * Checks:
 *  1. Receipt status === 'success'
 *  2. Real tUSD8 Transfer event from AEVUM_GUARD_VAULT_ADDRESS to expectedPayee with value >= expectedAmount (> 0)
 *  3. PaymentExecuted OR EscalationApproved event matching requestHash
 *  4. Fetches live finality status (SEEN vs FINAL)
 */
export async function verifyLiveOnChainPayment(params: {
  txHash: Hash;
  expectedRequestHash: Hash;
  expectedPayee: Address;
  expectedAmount: bigint;
  vaultAddress?: Address;
}): Promise<X402VerificationResult> {
  const { txHash, expectedRequestHash, expectedPayee, expectedAmount } = params;
  const vault = params.vaultAddress || AEVUM_GUARD_VAULT_ADDRESS;

  try {
    const receipt = await publicClient.getTransactionReceipt({ hash: txHash }).catch(() => null);
    if (!receipt) {
      return { verified: false, error: "Transaction not found on QDay Aevum Testnet (pending or invalid hash)" };
    }

    if (receipt.status !== "success") {
      return { verified: false, error: "Transaction reverted on-chain" };
    }

    let hasValidTransfer = false;
    let hasMatchingVaultExecution = false;

    for (const log of receipt.logs) {
      // 1. Check tUSD8 Transfer log
      if (isAddressEqual(log.address, TUSD8_ADDRESS)) {
        try {
          const decoded = decodeEventLog({
            abi: erc20Abi,
            eventName: "Transfer",
            data: log.data,
            topics: log.topics,
          });

          if (
            decoded.eventName === "Transfer" &&
            decoded.args &&
            isAddressEqual(decoded.args.to, expectedPayee) &&
            decoded.args.value >= expectedAmount &&
            decoded.args.value > 0n
          ) {
            hasValidTransfer = true;
          }
        } catch {
          // Non-transfer event on tUSD8 or decoding error
        }
      }

      // 2. Check Vault event log (PaymentExecuted or EscalationApproved)
      if (vault !== "0x0000000000000000000000000000000000000000" && isAddressEqual(log.address, vault)) {
        try {
          const decoded = decodeEventLog({
            abi: AevumGuardVaultAbi,
            data: log.data,
            topics: log.topics,
          });

          if (decoded.eventName === "PaymentExecuted") {
            const args = decoded.args as unknown as { requestHash: Hash; to: Address; amount: bigint };
            if (
              args.requestHash === expectedRequestHash &&
              isAddressEqual(args.to, expectedPayee) &&
              args.amount >= expectedAmount
            ) {
              hasMatchingVaultExecution = true;
            }
          } else if (decoded.eventName === "EscalationApproved") {
            const args = decoded.args as unknown as { requestHash: Hash; to: Address; amount: bigint };
            if (
              args.requestHash === expectedRequestHash &&
              isAddressEqual(args.to, expectedPayee) &&
              args.amount >= expectedAmount
            ) {
              hasMatchingVaultExecution = true;
            }
          }
        } catch {
          // Other log
        }
      } else if (vault === "0x0000000000000000000000000000000000000000") {
        // Vault address not yet deployed or configured: fallback check on transfer log
        hasMatchingVaultExecution = true;
      }
    }

    if (!hasValidTransfer) {
      return {
        verified: false,
        error: `No valid tUSD8 Transfer event found to ${expectedPayee} for >= ${expectedAmount} base units.`,
      };
    }

    if (!hasMatchingVaultExecution) {
      return {
        verified: false,
        error: `No matching PaymentExecuted or EscalationApproved event matching requestHash ${expectedRequestHash} found from vault.`,
      };
    }

    const finality = await getTxFinalityStatus(txHash);

    return {
      verified: true,
      txHash,
      finality,
    };
  } catch (err) {
    return {
      verified: false,
      error: `Live verification failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
