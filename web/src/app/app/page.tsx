"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Navbar } from "@/components/Navbar";
import {
  AgentPlayground,
  type BlockedAttemptEntry,
} from "@/components/AgentPlayground";
import { GovernanceAndTreasury } from "@/components/GovernanceAndTreasury";
import { EscalationsAndAudit } from "@/components/EscalationsAndAudit";
import {
  connectBrowserWallet,
  switchToAevumNetwork,
  getEthereumProvider,
  type ConnectedWalletState,
} from "@/lib/wallet";
import {
  AEVUM_GUARD_VAULT_ADDRESS,
  EXPLORER_URL,
  decodeVaultError,
} from "@/lib/aevum";

interface AuditLogEntry {
  id: string;
  eventName: string;
  txHash: string;
  blockNumber: string;
  finality: string;
}

interface VaultStatusState {
  vaultAddress?: string;
  currentBlock?: string;
  finalizedBlock?: string;
  tusd8Balance?: { formatted: string };
  session?: {
    agentKey: string;
    maxPerTx: string;
    dailyLimit: string;
    spentInWindow: string;
    expiresAt: string;
    active: boolean;
    revoked: boolean;
  } | null;
  remainingDailyAllowanceUSD8?: string;
  pendingEscalations?: unknown[];
  recentAuditLogs?: AuditLogEntry[];
}

export default function AppWorkspacePage() {
  const [wallet, setWallet] = useState<ConnectedWalletState | null>(null);
  const [vaultStatus, setVaultStatus] = useState<VaultStatusState | null>(null);
  const [blockedAttempts, setBlockedAttempts] = useState<BlockedAttemptEntry[]>([]);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/vault/status");
      const data = await res.json();
      setVaultStatus(data);
    } catch {
      // Non-fatal polling error
    }
  }, []);

  useEffect(() => {
    const initialTimer = setTimeout(fetchStatus, 0);
    const interval = setInterval(fetchStatus, 10000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [fetchStatus]);

  useEffect(() => {
    const provider = getEthereumProvider() as {
      selectedAddress?: string;
      on?: (ev: string, cb: () => void) => void;
    } | null;

    if (provider?.selectedAddress) {
      connectBrowserWallet().then(setWallet).catch(() => {});
    }
    if (provider?.on) {
      provider.on("accountsChanged", () => {
        connectBrowserWallet().then(setWallet).catch(() => setWallet(null));
      });
      provider.on("chainChanged", () => {
        connectBrowserWallet().then(setWallet).catch(() => setWallet(null));
      });
    }
  }, []);

  const handleConnect = async () => {
    try {
      const state = await connectBrowserWallet();
      setWallet(state);
      if (!state.isCorrectNetwork) {
        await switchToAevumNetwork();
        const updated = await connectBrowserWallet();
        setWallet(updated);
      }
    } catch (err: unknown) {
      alert(`Wallet connection failed: ${decodeVaultError(err).message}`);
    }
  };

  const handleSwitchNetwork = async () => {
    try {
      await switchToAevumNetwork();
      if (wallet) {
        const updated = await connectBrowserWallet();
        setWallet(updated);
      }
    } catch (err: unknown) {
      alert(`Network switch failed: ${decodeVaultError(err).message}`);
    }
  };

  const effectiveVault = (vaultStatus?.vaultAddress ||
    AEVUM_GUARD_VAULT_ADDRESS) as `0x${string}`;

  return (
    <div className="min-h-screen bg-[#080c14] text-slate-100 flex flex-col selection:bg-emerald-500 selection:text-slate-950">
      <Navbar
        wallet={wallet}
        onConnect={handleConnect}
        onSwitchNetwork={handleSwitchNetwork}
        currentBlock={vaultStatus?.currentBlock || null}
        finalizedBlock={vaultStatus?.finalizedBlock || null}
        vaultBalance={vaultStatus?.tusd8Balance?.formatted || "0.00"}
      />

      <main className="flex-1 max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-8 w-full space-y-6 sm:space-y-8">
        {/* Top Workspace Status Bar */}
        <section className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-4 sm:gap-8">
            <div>
              <span className="text-[11px] uppercase tracking-wider text-slate-400 block">
                Vault tUSD8 Balance
              </span>
              <span className="text-lg sm:text-xl font-mono font-bold text-emerald-400">
                {vaultStatus?.tusd8Balance?.formatted ?? "—"} tUSD8
              </span>
            </div>
            <div>
              <span className="text-[11px] uppercase tracking-wider text-slate-400 block">
                24h Allowance Left
              </span>
              <span className="text-lg sm:text-xl font-mono font-bold text-white">
                {vaultStatus?.remainingDailyAllowanceUSD8 ?? "—"} tUSD8
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleSwitchNetwork}
              className="text-xs font-semibold bg-slate-950 hover:bg-slate-800 text-amber-300 border border-amber-500/30 rounded-lg px-3 py-2 transition"
            >
              Switch to QDay Aevum (44005)
            </button>
            {!wallet ? (
              <button
                onClick={handleConnect}
                className="text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg px-3.5 py-2 transition"
              >
                Connect Owner Wallet (Optional)
              </button>
            ) : (
              <span className="text-xs font-mono bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-emerald-400">
                Owner: {wallet.address.slice(0, 6)}...{wallet.address.slice(-4)}
              </span>
            )}
          </div>
        </section>

        {/* 3 One-Click Agent Demo Triggers */}
        <section>
          <AgentPlayground
            onRefreshStatus={fetchStatus}
            onBlockedAttempt={(entry) =>
              setBlockedAttempts((prev) => [entry, ...prev].slice(0, 10))
            }
          />
        </section>

        {/* Owner Controls Panel */}
        <section className="space-y-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-white">
              Owner Controls (Wallet Optional)
            </h2>
            <p className="text-xs text-slate-400">
              Deposit tUSD8, update agent session mandates, or trigger the Emergency Revoke kill
              switch. Wallet signature is requested only when submitting an owner transaction.
            </p>
          </div>
          <GovernanceAndTreasury
            account={wallet?.address || null}
            vaultAddress={effectiveVault}
            session={vaultStatus?.session}
            remainingDailyAllowanceUSD8={vaultStatus?.remainingDailyAllowanceUSD8 || "0.00"}
            onRefresh={fetchStatus}
          />
        </section>

        {/* Blocked Policy Attempts (if triggered in this session) */}
        {blockedAttempts.length > 0 && (
          <section className="bg-rose-950/20 border border-rose-900/50 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-rose-400 uppercase tracking-wider">
              Blocked Policy Attempts (Live Session)
            </h3>
            <div className="space-y-2">
              {blockedAttempts.map((b) => (
                <div
                  key={b.id}
                  className="bg-slate-950/80 border border-rose-900/40 rounded-xl p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="font-mono text-rose-300 font-bold">
                      {b.revertCode} · {b.amount}
                    </div>
                    <div className="text-slate-300">{b.revertReason}</div>
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 break-all">
                    Target: {b.targetAddress}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Live Activity Log & Escalation Queue */}
        <section>
          <EscalationsAndAudit
            account={wallet?.address || null}
            vaultAddress={effectiveVault}
            pendingEscalations={(vaultStatus?.pendingEscalations as never[]) || []}
            recentAuditLogs={vaultStatus?.recentAuditLogs || []}
            onRefresh={fetchStatus}
          />
        </section>
      </main>

      <footer className="border-t border-slate-900 bg-slate-950 py-5 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-2">
          <span>AevumMandate Workspace · QDay Aevum Testnet (44005)</span>
          <a
            href={`${EXPLORER_URL}/address/${effectiveVault}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-cyan-400 hover:text-cyan-300 underline"
          >
            Vault: {effectiveVault.slice(0, 8)}...{effectiveVault.slice(-6)}
          </a>
        </div>
      </footer>
    </div>
  );
}
