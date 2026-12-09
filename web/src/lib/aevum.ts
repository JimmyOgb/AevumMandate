import {
  defineChain,
  createPublicClient,
  http,
  type Address,
  type Hash,
  decodeErrorResult,
  BaseError,
  ContractFunctionRevertedError,
  parseAbiItem,
} from "viem";
import { AevumGuardVaultAbi } from "./abi";
import deployments from "@/config/deployments.json";

export const RPC_URL = process.env.NEXT_PUBLIC_AEVUM_RPC_URL || deployments.rpcUrl;
export const EXPLORER_URL = process.env.NEXT_PUBLIC_AEVUM_EXPLORER_URL || deployments.explorerUrl;

export const aevumTestnet = defineChain({
  id: deployments.chainId,
  name: deployments.network,
  nativeCurrency: { name: "Test QDAY", symbol: "tQDAY", decimals: deployments.decimals.tQDAY },
  rpcUrls: {
    default: { http: [RPC_URL] },
  },
  blockExplorers: {
    default: { name: "Aevum Explorer", url: EXPLORER_URL },
  },
  contracts: {
    multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" },
  },
  testnet: true,
});

export const TUSD8_ADDRESS: Address = (
  process.env.NEXT_PUBLIC_TUSD8_ADDRESS || deployments.contracts.tUSD8
) as Address;
export const TUSD8_DECIMALS = deployments.decimals.tUSD8;

export const AEVUM_GUARD_VAULT_ADDRESS: Address = (
  process.env.AEVUM_GUARD_VAULT_ADDRESS ||
  process.env.NEXT_PUBLIC_AEVUM_GUARD_VAULT_ADDRESS ||
  deployments.contracts.AevumSmartVault
) as Address;

export const IDENTITY_REGISTRY_ADDRESS: Address = deployments.contracts.IdentityRegistry as Address;
export const DEMO_VERIFIED_PAYEE: Address = deployments.verifiedPayees.MarketBrief as Address;

export const publicClient = createPublicClient({
  chain: aevumTestnet,
  transport: http(RPC_URL, {
    retryCount: 3,
    retryDelay: 1000,
  }),
});

export type FinalityState = "PENDING" | "SEEN" | "FINAL";

export interface TxFinalityReport {
  status: FinalityState;
  blockNumber: bigint | null;
  finalizedBlockNumber: bigint | null;
  explorerUrl: string;
}

/**
 * Fetch live finality state of a transaction on Aevum Testnet (Chain ID 44005)
 * Compares inclusion block against live RPC 'finalized' block tag
 */
export async function getTxFinalityStatus(txHash: Hash): Promise<TxFinalityReport> {
  const explorerUrl = `${aevumTestnet.blockExplorers.default.url}/tx/${txHash}`;
  try {
    const receipt = await publicClient.getTransactionReceipt({ hash: txHash }).catch(() => null);
    if (!receipt || !receipt.blockNumber) {
      return {
        status: "PENDING",
        blockNumber: null,
        finalizedBlockNumber: null,
        explorerUrl,
      };
    }

    const finalizedBlock = await publicClient.getBlock({ blockTag: "finalized" }).catch(() => null);
    const finalizedNumber = finalizedBlock?.number ?? 0n;

    const status: FinalityState = receipt.blockNumber <= finalizedNumber ? "FINAL" : "SEEN";

    return {
      status,
      blockNumber: receipt.blockNumber,
      finalizedBlockNumber: finalizedNumber,
      explorerUrl,
    };
  } catch {
    return {
      status: "PENDING",
      blockNumber: null,
      finalizedBlockNumber: null,
      explorerUrl,
    };
  }
}

export interface VaultAuditLog {
  id: string; // `${txHash}:${logIndex}`
  eventName: string;
  txHash: Hash;
  blockNumber: bigint;
  timestamp?: number;
  finality: FinalityState;
  args: Record<string, unknown>;
}

const auditEventItems = [
  parseAbiItem("event PaymentExecuted(address indexed agentKey, address indexed to, uint256 amount, bytes32 indexed requestHash, string payeeName)"),
  parseAbiItem("event EscalationRequested(uint256 indexed escalationId, address indexed agentKey, address indexed to, uint256 amount, bytes32 requestHash)"),
  parseAbiItem("event EscalationApproved(uint256 indexed escalationId, address indexed approver, address indexed to, uint256 amount, bytes32 requestHash)"),
  parseAbiItem("event EscalationRejected(uint256 indexed escalationId, address indexed rejecter, bytes32 indexed requestHash)"),
  parseAbiItem("event SessionRevoked(address indexed agentKey)"),
  parseAbiItem("event VaultDeposited(address indexed sender, uint256 amount)"),
  parseAbiItem("event VaultWithdrawn(address indexed recipient, uint256 amount)"),
];

/**
 * Fetch and paginate audit event logs from AevumGuardVault in chunks <= 1000 blocks
 */
export async function getVaultAuditLogs(
  fromBlockParam?: bigint,
  vaultAddress: Address = AEVUM_GUARD_VAULT_ADDRESS
): Promise<VaultAuditLog[]> {
  if (vaultAddress === "0x0000000000000000000000000000000000000000") {
    return [];
  }

  const [currentBlock, finalizedBlock] = await Promise.all([
    publicClient.getBlockNumber(),
    publicClient.getBlock({ blockTag: "finalized" }).catch(() => null),
  ]);

  const finalizedNumber = finalizedBlock?.number ?? 0n;
  const CHUNK_SIZE = 999n;

  // Default scan window: last 10,000 blocks or fromBlockParam
  const targetFrom = fromBlockParam !== undefined
    ? fromBlockParam
    : (currentBlock > 10000n ? currentBlock - 10000n : 0n);

  const seenKeys = new Set<string>();
  const logs: VaultAuditLog[] = [];

  const ranges: Array<{ from: bigint; to: bigint }> = [];
  for (let from = targetFrom; from <= currentBlock; from += CHUNK_SIZE + 1n) {
    const to = from + CHUNK_SIZE > currentBlock ? currentBlock : from + CHUNK_SIZE;
    ranges.push({ from, to });
  }

  await Promise.all(
    ranges.map(async ({ from, to }) => {
      await Promise.all(
        auditEventItems.map(async (eventAbi) => {
          try {
            const rawLogs = await publicClient.getLogs({
              address: vaultAddress,
              event: eventAbi,
              fromBlock: from,
              toBlock: to,
            });

            for (const log of rawLogs) {
              const key = `${log.transactionHash}:${log.logIndex}`;
              if (!seenKeys.has(key)) {
                seenKeys.add(key);
                const blockNum = log.blockNumber ?? 0n;
                logs.push({
                  id: key,
                  eventName: (eventAbi as { name: string }).name,
                  txHash: log.transactionHash as Hash,
                  blockNumber: blockNum,
                  finality: blockNum <= finalizedNumber ? "FINAL" : "SEEN",
                  args: (log.args as Record<string, unknown>) || {},
                });
              }
            }
          } catch (err) {
            console.warn(`[aevum] getLogs chunk [${from} - ${to}] failed for event:`, err);
          }
        })
      );
    })
  );

  // Sort descending by blockNumber
  logs.sort((a, b) => Number(b.blockNumber - a.blockNumber));
  return logs;
}

/**
 * Strip raw hex revert payloads / calldata from fallback error strings
 * so no raw hex revert errors ever appear in the UI.
 */
function sanitizeRevertMessage(msg: string): string {
  return msg
    .replace(/reverted with custom error\s*'0x[0-9a-fA-F]+'/gi, "reverted due to an on-chain policy check")
    .replace(/data:\s*"?0x[0-9a-fA-F]{8,}"?/gi, "")
    .replace(/0x[0-9a-fA-F]{64,}/g, "[encoded-data]")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Decodes AevumGuardVault custom contract errors into user-friendly plain-language security alerts
 */
export function decodeVaultError(err: unknown): {
  code: string;
  title: string;
  message: string;
  details?: Record<string, unknown>;
} {
  if (!err) {
    return {
      code: "UNKNOWN",
      title: "Unknown Error",
      message: "An unknown error occurred during execution.",
    };
  }

  // Handle user wallet rejection cleanly
  const rawStr = err instanceof Error ? err.message : String(err);
  if (
    rawStr.includes("User rejected") ||
    rawStr.includes("User denied") ||
    rawStr.includes("ACTION_REJECTED")
  ) {
    return {
      code: "USER_REJECTED",
      title: "Transaction Cancelled",
      message: "Transaction signature was cancelled in your browser wallet.",
    };
  }

  // Handle viem ContractFunctionRevertedError
  if (err instanceof BaseError) {
    const revertError = err.walk((e) => e instanceof ContractFunctionRevertedError) as
      | ContractFunctionRevertedError
      | undefined;

    if (revertError?.data) {
      try {
        const errorData = (typeof revertError.data === "string" ? revertError.data : (revertError.data as { data?: `0x${string}` })?.data || "0x") as `0x${string}`;
        if (errorData !== "0x") {
          const decoded = decodeErrorResult({
            abi: AevumGuardVaultAbi,
            data: errorData,
          });
          return formatDecodedError(decoded.errorName, (decoded.args || []) as readonly unknown[]);
        }
      } catch {
        // Continue to fallback checks
      }
    }

    const rawMessage = err.message || "";
    for (const errorName of [
      "UnverifiedPayee",
      "ExceedsPerTxLimit",
      "DailyCapReached",
      "SessionExpired",
      "SessionRevoked",
      "SessionNotFound",
      "RequestAlreadyProcessed",
      "InsufficientVaultBalance",
      "EscalationNotPending",
      "EscalationNotFound",
      "InvalidExpiry",
      "InvalidLimit",
      "ZeroAmount",
      "ZeroAddress",
    ]) {
      if (rawMessage.includes(errorName)) {
        return formatDecodedError(errorName, []);
      }
    }

    return {
      code: "CONTRACT_REVERT",
      title: "Transaction Reverted",
      message: sanitizeRevertMessage(revertError?.shortMessage || err.shortMessage || err.message),
    };
  }

  const strErr = String(err);
  for (const errorName of [
    "UnverifiedPayee",
    "ExceedsPerTxLimit",
    "DailyCapReached",
    "SessionExpired",
    "SessionRevoked",
    "SessionNotFound",
    "RequestAlreadyProcessed",
    "InsufficientVaultBalance",
    "EscalationNotPending",
    "EscalationNotFound",
    "InvalidExpiry",
    "InvalidLimit",
    "ZeroAmount",
    "ZeroAddress",
  ]) {
    if (strErr.includes(errorName)) {
      return formatDecodedError(errorName, []);
    }
  }

  return {
    code: "EXECUTION_ERROR",
    title: "Execution Error",
    message: sanitizeRevertMessage(err instanceof Error ? err.message : strErr),
  };
}

function formatDecodedError(errorName: string, args: readonly unknown[]): {
  code: string;
  title: string;
  message: string;
  details?: Record<string, unknown>;
} {
  switch (errorName) {
    case "UnverifiedPayee":
      return {
        code: "UNVERIFIED_PAYEE",
        title: "Confirmation of Payee (CoP) Block",
        message: `Payment rejected: Destination address ${args[0] ? String(args[0]) : "provided"} is NOT an authorized verified payee.`,
        details: { payee: args[0] },
      };
    case "ExceedsPerTxLimit":
      return {
        code: "EXCEEDS_PER_TX_LIMIT",
        title: "Per-Transaction Limit Exceeded",
        message: `Payment rejected: Amount (${formatTokens(args[0])} tUSD8) exceeds the agent's scoped transaction cap (${formatTokens(args[1])} tUSD8).`,
        details: { requested: args[0], cap: args[1] },
      };
    case "DailyCapReached":
      return {
        code: "DAILY_CAP_REACHED",
        title: "Rolling 24-Hour Allowance Exhausted",
        message: `Payment rejected: Spent ${formatTokens(args[0])} tUSD8 + requested ${formatTokens(args[1])} tUSD8 exceeds 24-hour limit of ${formatTokens(args[2])} tUSD8.`,
        details: { spent: args[0], requested: args[1], limit: args[2] },
      };
    case "SessionExpired":
      return {
        code: "SESSION_EXPIRED",
        title: "Agent Session Expired",
        message: "Payment rejected: The autonomous agent's authorization window has expired.",
        details: { agentKey: args[0], expiresAt: args[1] },
      };
    case "SessionRevoked":
      return {
        code: "SESSION_REVOKED",
        title: "Kill Switch Activated",
        message: "Payment rejected: Agent session key has been permanently revoked by treasury governance.",
        details: { agentKey: args[0] },
      };
    case "SessionNotFound":
      return {
        code: "SESSION_NOT_FOUND",
        title: "Unauthorized Session Key",
        message: "Payment rejected: Calling address is not an authorized session key.",
        details: { caller: args[0] },
      };
    case "RequestAlreadyProcessed":
      return {
        code: "REQUEST_ALREADY_PROCESSED",
        title: "Replay Attack Prevented",
        message: "Payment rejected: This unique requestHash has already been executed on-chain.",
        details: { requestHash: args[0] },
      };
    case "InsufficientVaultBalance":
      return {
        code: "INSUFFICIENT_VAULT_BALANCE",
        title: "Treasury Deficit",
        message: `Payment rejected: Vault holds ${formatTokens(args[0])} tUSD8, but payment requires ${formatTokens(args[1])} tUSD8.`,
        details: { balance: args[0], required: args[1] },
      };
    case "EscalationNotPending":
      return {
        code: "ESCALATION_NOT_PENDING",
        title: "Escalation Already Resolved",
        message: "This escalation ticket has already been approved or rejected.",
      };
    case "EscalationNotFound":
      return {
        code: "ESCALATION_NOT_FOUND",
        title: "Escalation Not Found",
        message: "The requested escalation ticket does not exist on-chain.",
      };
    case "InvalidExpiry":
      return {
        code: "INVALID_EXPIRY",
        title: "Invalid Session Expiry",
        message: "Session expiration timestamp must be in the future.",
      };
    case "InvalidLimit":
      return {
        code: "INVALID_LIMIT",
        title: "Invalid Spending Limit",
        message: "Per-transaction limit cannot exceed the daily rolling limit.",
      };
    case "ZeroAmount":
      return {
        code: "ZERO_AMOUNT",
        title: "Invalid Zero Amount",
        message: "Transaction amount must be greater than zero.",
      };
    case "ZeroAddress":
      return {
        code: "ZERO_ADDRESS",
        title: "Invalid Zero Address",
        message: "Address cannot be the zero address (0x0000...0000).",
      };
    default:
      return {
        code: errorName,
        title: `Security Policy Violation: ${errorName}`,
        message: `Smart contract reverted with rule violation: ${errorName}`,
      };
  }
}

function formatTokens(raw: unknown): string {
  if (typeof raw === "bigint" || typeof raw === "number") {
    return (Number(raw) / 1e6).toFixed(2);
  }
  return String(raw);
}
