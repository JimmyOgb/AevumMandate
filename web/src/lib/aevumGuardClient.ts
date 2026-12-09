import {
  type Address,
  type Hash,
  type WalletClient,
  type Account,
  type Transport,
  type Chain,
  decodeEventLog,
} from "viem";
import {
  publicClient,
  AEVUM_GUARD_VAULT_ADDRESS,
  decodeVaultError,
} from "./aevum";
import { AevumGuardVaultAbi } from "./abi";
import type { X402Challenge } from "./x402Server";

export class AevumGuardEscalationNeededError extends Error {
  public escalationId: bigint;
  public txHash: Hash;
  public requestHash: Hash;
  public payee: Address;
  public amount: bigint;
  public challenge: X402Challenge;

  constructor(params: {
    message: string;
    escalationId: bigint;
    txHash: Hash;
    requestHash: Hash;
    payee: Address;
    amount: bigint;
    challenge: X402Challenge;
  }) {
    super(params.message);
    this.name = "AevumGuardEscalationNeededError";
    this.escalationId = params.escalationId;
    this.txHash = params.txHash;
    this.requestHash = params.requestHash;
    this.payee = params.payee;
    this.amount = params.amount;
    this.challenge = params.challenge;
  }
}

export interface AevumGuardClientOptions {
  walletClient: WalletClient<Transport, Chain, Account>;
  vaultAddress?: Address;
  autoEscalateOnCapExceeded?: boolean;
}

/**
 * Open-source client SDK to automatically execute micro-payments under AevumGuardVault protection
 * Intercepts HTTP 402 Payment Required, checks policies, dispatches on-chain tx, and retries.
 */
export async function aevumGuardFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
  clientOptions?: AevumGuardClientOptions
): Promise<Response> {
  const initialResponse = await fetch(input, init);

  // If not a 402 challenge, return response immediately
  if (initialResponse.status !== 402) {
    return initialResponse;
  }

  const paymentRequiredHeader = initialResponse.headers.get("payment-required");
  if (!paymentRequiredHeader) {
    return initialResponse;
  }

  if (!clientOptions?.walletClient) {
    throw new Error("HTTP 402 received but no walletClient provided to aevumGuardFetch");
  }

  const { walletClient } = clientOptions;
  const vault = clientOptions.vaultAddress || AEVUM_GUARD_VAULT_ADDRESS;

  // Decode challenge
  let challenge: X402Challenge;
  try {
    const raw = Buffer.from(paymentRequiredHeader, "base64").toString("utf-8");
    challenge = JSON.parse(raw);
  } catch {
    throw new Error("Failed to decode payment-required challenge header");
  }

  const amountBigInt = BigInt(challenge.amount);

  // Attempt autonomous payment execution
  try {
    const { request } = await publicClient.simulateContract({
      account: walletClient.account,
      address: vault,
      abi: AevumGuardVaultAbi,
      functionName: "executePayment",
      args: [challenge.payee, amountBigInt, challenge.requestHash],
    });

    const txHash = await walletClient.writeContract({
      ...request,
      type: "legacy",
    } as never);

    await publicClient.waitForTransactionReceipt({ hash: txHash });

    // Retry request with live on-chain payment proof
    const signaturePayload = Buffer.from(
      JSON.stringify({ txHash, requestHash: challenge.requestHash })
    ).toString("base64");

    const retryHeaders = new Headers(init?.headers || {});
    retryHeaders.set("payment-signature", signaturePayload);

    return await fetch(input, {
      ...init,
      headers: retryHeaders,
    });
  } catch (err: unknown) {
    const decoded = decodeVaultError(err);

    // If transaction limit was exceeded and auto-escalation is enabled or desired
    if (decoded.code === "EXCEEDS_PER_TX_LIMIT") {
      const escResult = await requestVaultEscalation({
        walletClient,
        vaultAddress: vault,
        to: challenge.payee,
        amount: amountBigInt,
        requestHash: challenge.requestHash,
      });

      throw new AevumGuardEscalationNeededError({
        message: `Payment amount (${(Number(amountBigInt) / 1e6).toFixed(2)} tUSD8) exceeds per-tx cap. Escalation #${escResult.escalationId} queued for governance approval.`,
        escalationId: escResult.escalationId,
        txHash: escResult.txHash,
        requestHash: challenge.requestHash,
        payee: challenge.payee,
        amount: amountBigInt,
        challenge,
      });
    }

    throw err;
  }
}

/**
 * Queues an escalation request on AevumGuardVault
 */
export async function requestVaultEscalation(params: {
  walletClient: WalletClient<Transport, Chain, Account>;
  vaultAddress?: Address;
  to: Address;
  amount: bigint;
  requestHash: Hash;
}): Promise<{ escalationId: bigint; txHash: Hash }> {
  const { walletClient, to, amount, requestHash } = params;
  const vault = params.vaultAddress || AEVUM_GUARD_VAULT_ADDRESS;

  const { request } = await publicClient.simulateContract({
    account: walletClient.account,
    address: vault,
    abi: AevumGuardVaultAbi,
    functionName: "requestEscalation",
    args: [to, amount, requestHash],
  });

  const txHash = await walletClient.writeContract({
    ...request,
    type: "legacy",
  } as never);

  const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });

  let escalationId = 0n;
  for (const log of receipt.logs) {
    try {
      const decoded = decodeEventLog({
        abi: AevumGuardVaultAbi,
        eventName: "EscalationRequested",
        data: log.data,
        topics: log.topics,
      });
      if (decoded.eventName === "EscalationRequested" && decoded.args) {
        escalationId = (decoded.args as unknown as { escalationId: bigint }).escalationId;
        break;
      }
    } catch {
      // Continue search
    }
  }

  return { escalationId, txHash };
}
