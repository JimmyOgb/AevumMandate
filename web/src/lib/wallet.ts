import {
  createWalletClient,
  custom,
  type Address,
  type Hash,
  type WalletClient,
  type CustomTransport,
} from "viem";
import {
  aevumTestnet,
  publicClient,
  TUSD8_ADDRESS,
  decodeVaultError,
} from "./aevum";
import { AevumGuardVaultAbi, erc20Abi } from "./abi";

export const AEVUM_CHAIN_ID_HEX = "0xabe5"; // 44005 in hex

export interface ConnectedWalletState {
  address: Address;
  chainId: number;
  isCorrectNetwork: boolean;
}

/**
 * Check if a browser Web3 provider (MetaMask, Rabby, etc.) is available
 */
export function getEthereumProvider(): unknown {
  if (typeof window !== "undefined" && (window as unknown as { ethereum?: unknown }).ethereum) {
    return (window as unknown as { ethereum: unknown }).ethereum;
  }
  return null;
}

/**
 * Connect browser wallet and return current address & chainId
 */
export async function connectBrowserWallet(): Promise<ConnectedWalletState> {
  const provider = getEthereumProvider() as {
    request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  } | null;

  if (!provider) {
    throw new Error("No Web3 browser wallet detected. Please install MetaMask, Rabby, or a compatible wallet.");
  }

  const accounts = (await provider.request({
    method: "eth_requestAccounts",
  })) as string[];

  if (!accounts || accounts.length === 0) {
    throw new Error("No accounts authorized.");
  }

  const rawChainId = (await provider.request({
    method: "eth_chainId",
  })) as string;

  const chainId = parseInt(rawChainId, 16);

  return {
    address: accounts[0] as Address,
    chainId,
    isCorrectNetwork: chainId === aevumTestnet.id,
  };
}

/**
 * 1-Click "Switch / Add QDay Aevum Testnet (Chain ID 44005)" helper
 */
export async function switchToAevumNetwork(): Promise<boolean> {
  const provider = getEthereumProvider() as {
    request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  } | null;

  if (!provider) {
    throw new Error("No Web3 wallet detected.");
  }

  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: AEVUM_CHAIN_ID_HEX }],
    });
    return true;
  } catch (switchError: unknown) {
    // Error code 4902 indicates that the chain has not been added to the wallet
    const err = switchError as { code?: number };
    if (err.code === 4902 || String(switchError).includes("4902")) {
      try {
        await provider.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: AEVUM_CHAIN_ID_HEX,
              chainName: aevumTestnet.name,
              nativeCurrency: aevumTestnet.nativeCurrency,
              rpcUrls: aevumTestnet.rpcUrls.default.http,
              blockExplorerUrls: [aevumTestnet.blockExplorers.default.url],
            },
          ],
        });
        return true;
      } catch (addError) {
        throw new Error(`Failed to add QDay Aevum Testnet: ${addError instanceof Error ? addError.message : String(addError)}`);
      }
    }
    throw new Error(`Failed to switch network: ${switchError instanceof Error ? switchError.message : String(switchError)}`);
  }
}

/**
 * Create a viem WalletClient using window.ethereum
 */
export function getBrowserWalletClient(accountAddress: Address): WalletClient<CustomTransport, typeof aevumTestnet> {
  const provider = getEthereumProvider();
  if (!provider) {
    throw new Error("Browser wallet not available");
  }

  return createWalletClient({
    account: accountAddress,
    chain: aevumTestnet,
    transport: custom(provider as { request: (...args: unknown[]) => Promise<unknown> }),
  });
}

// ────────────────────────────────────────────────────────────────────────────
// Live On-Chain Governance & Treasury Operations (Legacy Tx Format)
// ────────────────────────────────────────────────────────────────────────────

/**
 * Approve tUSD8 spending to the vault
 */
export async function approveTUSD8(params: {
  account: Address;
  spender: Address;
  amount: bigint;
}): Promise<Hash> {
  try {
    const client = getBrowserWalletClient(params.account);
    const hash = await client.writeContract({
      address: TUSD8_ADDRESS,
      abi: erc20Abi,
      functionName: "approve",
      args: [params.spender, params.amount],
      type: "legacy",
    } as never);

    await publicClient.waitForTransactionReceipt({ hash });
    return hash;
  } catch (err) {
    const decoded = decodeVaultError(err);
    throw new Error(decoded.message);
  }
}

/**
 * Deposit tUSD8 into AevumGuardVault
 */
export async function depositVault(params: {
  account: Address;
  vaultAddress: Address;
  amount: bigint;
}): Promise<Hash> {
  try {
    const client = getBrowserWalletClient(params.account);
    const hash = await client.writeContract({
      address: params.vaultAddress,
      abi: AevumGuardVaultAbi,
      functionName: "deposit",
      args: [params.amount],
      type: "legacy",
    } as never);

    await publicClient.waitForTransactionReceipt({ hash });
    return hash;
  } catch (err) {
    const decoded = decodeVaultError(err);
    throw new Error(decoded.message);
  }
}

/**
 * Withdraw tUSD8 from AevumGuardVault (owner only)
 */
export async function withdrawVault(params: {
  account: Address;
  vaultAddress: Address;
  amount: bigint;
}): Promise<Hash> {
  try {
    const client = getBrowserWalletClient(params.account);
    const hash = await client.writeContract({
      address: params.vaultAddress,
      abi: AevumGuardVaultAbi,
      functionName: "withdraw",
      args: [params.amount],
      type: "legacy",
    } as never);

    await publicClient.waitForTransactionReceipt({ hash });
    return hash;
  } catch (err) {
    const decoded = decodeVaultError(err);
    throw new Error(decoded.message);
  }
}

/**
 * Register or update a verified payee (Confirmation of Payee)
 */
export async function setVerifiedPayee(params: {
  account: Address;
  vaultAddress: Address;
  payee: Address;
  name: string;
  domain: string;
  active: boolean;
}): Promise<Hash> {
  try {
    const client = getBrowserWalletClient(params.account);
    const hash = await client.writeContract({
      address: params.vaultAddress,
      abi: AevumGuardVaultAbi,
      functionName: "setVerifiedPayee",
      args: [params.payee, params.name, params.domain, params.active],
      type: "legacy",
    } as never);

    await publicClient.waitForTransactionReceipt({ hash });
    return hash;
  } catch (err) {
    const decoded = decodeVaultError(err);
    throw new Error(decoded.message);
  }
}

/**
 * Provision an autonomous agent session key
 */
export async function createSession(params: {
  account: Address;
  vaultAddress: Address;
  agentKey: Address;
  maxPerTx: bigint;
  dailyLimit: bigint;
  expiresAt: bigint;
  agentId: `0x${string}`;
}): Promise<Hash> {
  try {
    const client = getBrowserWalletClient(params.account);
    const hash = await client.writeContract({
      address: params.vaultAddress,
      abi: AevumGuardVaultAbi,
      functionName: "createSession",
      args: [
        params.agentKey,
        params.maxPerTx,
        params.dailyLimit,
        params.expiresAt,
        params.agentId,
      ],
      type: "legacy",
    } as never);

    await publicClient.waitForTransactionReceipt({ hash });
    return hash;
  } catch (err) {
    const decoded = decodeVaultError(err);
    throw new Error(decoded.message);
  }
}

/**
 * Kill Switch: Revoke agent session key immediately
 */
export async function revokeSession(params: {
  account: Address;
  vaultAddress: Address;
  agentKey: Address;
}): Promise<Hash> {
  try {
    const client = getBrowserWalletClient(params.account);
    const hash = await client.writeContract({
      address: params.vaultAddress,
      abi: AevumGuardVaultAbi,
      functionName: "revokeSession",
      args: [params.agentKey],
      type: "legacy",
    } as never);

    await publicClient.waitForTransactionReceipt({ hash });
    return hash;
  } catch (err) {
    const decoded = decodeVaultError(err);
    throw new Error(decoded.message);
  }
}

/**
 * Approve pending escalation and disburse tokens
 */
export async function approveEscalation(params: {
  account: Address;
  vaultAddress: Address;
  escalationId: bigint;
}): Promise<Hash> {
  try {
    const client = getBrowserWalletClient(params.account);
    const hash = await client.writeContract({
      address: params.vaultAddress,
      abi: AevumGuardVaultAbi,
      functionName: "approveEscalation",
      args: [params.escalationId],
      type: "legacy",
    } as never);

    await publicClient.waitForTransactionReceipt({ hash });
    return hash;
  } catch (err) {
    const decoded = decodeVaultError(err);
    throw new Error(decoded.message);
  }
}

/**
 * Reject pending escalation
 */
export async function rejectEscalation(params: {
  account: Address;
  vaultAddress: Address;
  escalationId: bigint;
}): Promise<Hash> {
  try {
    const client = getBrowserWalletClient(params.account);
    const hash = await client.writeContract({
      address: params.vaultAddress,
      abi: AevumGuardVaultAbi,
      functionName: "rejectEscalation",
      args: [params.escalationId],
      type: "legacy",
    } as never);

    await publicClient.waitForTransactionReceipt({ hash });
    return hash;
  } catch (err) {
    const decoded = decodeVaultError(err);
    throw new Error(decoded.message);
  }
}
