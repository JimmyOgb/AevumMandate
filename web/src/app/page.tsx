"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Navbar } from "@/components/Navbar";
import { AgentPlayground } from "@/components/AgentPlayground";
import { GovernanceAndTreasury } from "@/components/GovernanceAndTreasury";
import { EscalationsAndAudit } from "@/components/EscalationsAndAudit";
import {
  connectBrowserWallet,
  switchToAevumNetwork,
  getEthereumProvider,
  type ConnectedWalletState,
} from "@/lib/wallet";
import { AEVUM_GUARD_VAULT_ADDRESS } from "@/lib/aevum";

export default function Home() {
  const [wallet, setWallet] = useState<ConnectedWalletState | null>(null);
  const [vaultStatus, setVaultStatus] = useState<any>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [customVaultAddress, setCustomVaultAddress] = useState<string>(AEVUM_GUARD_VAULT_ADDRESS);

  // Fetch status from live /api/vault/status
  const fetchStatus = useCallback(async () => {
    try {
      setLoadingStatus(true);
      const url = customVaultAddress && customVaultAddress !== "0x0000000000000000000000000000000000000000"
        ? `/api/vault/status?vault=${customVaultAddress}`
        : "/api/vault/status";

      const res = await fetch(url);
      const data = await res.json();
      setVaultStatus(data);
    } catch (err) {
      console.error("Failed to load vault status:", err);
    } finally {
      setLoadingStatus(false);
    }
  }, [customVaultAddress]);

  // Initial load and periodic refresh
  useEffect(() => {
    fetchStatus();
    const interval = setInterval(fetchStatus, 10000);
    return () => clearInterval(interval);
  }, [fetchStatus]);

  // Check if wallet is already connected
  useEffect(() => {
    const provider = getEthereumProvider() as any;
    if (provider && provider.selectedAddress) {
      connectBrowserWallet()
        .then(setWallet)
        .catch(() => {});
    }

    if (provider && provider.on) {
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
    } catch (err: any) {
      alert(`Wallet connection failed: ${err.message || String(err)}`);
    }
  };

  const handleSwitchNetwork = async () => {
    try {
      await switchToAevumNetwork();
      const updated = await connectBrowserWallet();
      setWallet(updated);
    } catch (err: any) {
      alert(`Network switch failed: ${err.message || String(err)}`);
    }
  };

  const effectiveVault = (
    customVaultAddress ||
    vaultStatus?.vaultAddress ||
    AEVUM_GUARD_VAULT_ADDRESS
  ) as `0x${string}`;

  return (
    <div className="min-h-screen bg-[#080c14] text-slate-100 flex flex-col selection:bg-emerald-500 selection:text-slate-950">
      {/* Section A: Top Navigation & Live Telemetry */}
      <Navbar
        wallet={wallet}
        onConnect={handleConnect}
        onSwitchNetwork={handleSwitchNetwork}
        currentBlock={vaultStatus?.currentBlock || null}
        finalizedBlock={vaultStatus?.finalizedBlock || null}
        vaultBalance={vaultStatus?.tusd8Balance?.formatted || "0.00"}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-8">
        {/* Vault Configuration Notice (if unconfigured) */}
        {effectiveVault === "0x0000000000000000000000000000000000000000" && (
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="p-2 rounded-xl bg-amber-500/10 text-amber-400 text-lg">⚠️</span>
              <div>
                <h4 className="font-bold text-white text-sm">
                  AevumGuardVault Address Unconfigured
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Deploy the contract to Aevum Testnet (`forge script script/DeployAevumGuardVault.s.sol --broadcast --legacy`) and paste the deployed address below or into `.env`.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <input
                type="text"
                placeholder="0x... (Deployed Vault)"
                value={customVaultAddress}
                onChange={(e) => setCustomVaultAddress(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-amber-400 flex-1 sm:w-72"
              />
              <button
                onClick={fetchStatus}
                className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-lg text-xs font-semibold"
              >
                Connect
              </button>
            </div>
          </div>
        )}

        {/* Section B: Interactive Agent Playground (The 3-Act Live Demo) */}
        <section>
          <AgentPlayground onRefreshStatus={fetchStatus} />
        </section>

        {/* Section C: Treasury, Confirmation of Payee & Session Policies */}
        <section>
          <div className="mb-4">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-cyan-400" />
              Treasury Defense & Policy Enforcement
            </h2>
            <p className="text-xs text-slate-400">
              Manage Confirmation of Payee destinations, session spending envelopes, and stablecoin deposits.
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

        {/* Section D: Pending Escalations Queue & On-Chain Audit Log */}
        <section>
          <div className="mb-4">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              Governance Queue & Live Finality Audit
            </h2>
            <p className="text-xs text-slate-400">
              Human-in-the-loop escalation authorization and paginated on-chain event stream from Aevum Testnet.
            </p>
          </div>
          <EscalationsAndAudit
            account={wallet?.address || null}
            vaultAddress={effectiveVault}
            pendingEscalations={vaultStatus?.pendingEscalations || []}
            recentAuditLogs={vaultStatus?.recentAuditLogs || []}
            onRefresh={fetchStatus}
          />
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950 py-6 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-400">AevumGuard</span>
            <span>—</span>
            <span>QDay Aevum Builder Challenge #1 (DoraHacks)</span>
          </div>
          <div className="flex items-center gap-4 text-[11px]">
            <a
              href="https://explorer-test.qday.info"
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-400 hover:text-white transition"
            >
              Aevum Explorer
            </a>
            <a
              href="https://fi.qday.info/en/dapps/faucet"
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-400 hover:text-white transition"
            >
              QDay Faucet
            </a>
            <a
              href="https://rpc-test.qday.info"
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-400 hover:text-white transition font-mono"
            >
              RPC: 44005
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
