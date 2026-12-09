"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { EXPLORER_URL } from "@/lib/aevum";

interface StatusApiResponse {
  ok: boolean;
  network: string;
  rpcUrl: string;
  explorerUrl: string;
  rpcHealth: {
    status: "live" | "failed";
    blockNumber: string | null;
    finalizedBlockNumber: string | null;
    latencyMs: number;
    error: string | null;
  };
  agentBackend: {
    status: "ready" | "unconfigured";
    agentAddress: string | null;
  };
  contracts: {
    AevumSmartVault: string;
    IdentityRegistry: string;
    tUSD8: string;
  };
}

interface AuditLogEntry {
  id: string;
  eventName: string;
  txHash: string;
  blockNumber: string;
  finality: string;
}

export default function ProofPage() {
  const [backendStatus, setBackendStatus] = useState<StatusApiResponse | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [vaultBalance, setVaultBalance] = useState<string>("—");
  const [loading, setLoading] = useState(true);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      const [statusRes, vaultRes] = await Promise.all([
        fetch("/api/status"),
        fetch("/api/vault/status"),
      ]);
      const statusData = await statusRes.json();
      const vaultData = await vaultRes.json();
      setBackendStatus(statusData);
      setAuditLogs(vaultData.recentAuditLogs || []);
      setVaultBalance(vaultData.tusd8Balance?.formatted ?? "—");
    } catch {
      // Keep graceful error state
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(refreshAll, 0);
    return () => clearTimeout(timer);
  }, [refreshAll]);

  const rpcLive = backendStatus?.rpcHealth?.status === "live";
  const agentReady = backendStatus?.agentBackend?.status === "ready";
  const contracts = backendStatus?.contracts;

  return (
    <div className="min-h-screen bg-[#080c14] text-slate-100 flex flex-col selection:bg-emerald-500 selection:text-slate-950">
      <Navbar
        currentBlock={backendStatus?.rpcHealth?.blockNumber || null}
        finalizedBlock={backendStatus?.rpcHealth?.finalizedBlockNumber || null}
      />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
              Wallet-Free On-Chain Verifier
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Aevum Testnet (44005) Proof &amp; Telemetry
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={refreshAll}
              disabled={loading}
              className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 transition disabled:opacity-50"
            >
              {loading ? "Refreshing..." : "Refresh Live RPC"}
            </button>
            <Link
              href="/app"
              className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition"
            >
              Open Terminal
            </Link>
          </div>
        </div>

        {/* Live Health Cards */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* RPC Health */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                QDay Aevum RPC
              </span>
              <span
                className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full border ${
                  rpcLive
                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                    : "bg-rose-500/10 text-rose-400 border-rose-500/30"
                }`}
              >
                {backendStatus ? backendStatus.rpcHealth.status : "checking"}
              </span>
            </div>
            <div className="font-mono text-lg font-bold text-white">
              Block #{backendStatus?.rpcHealth?.blockNumber ?? "—"}
            </div>
            <div className="font-mono text-[11px] text-slate-400 truncate">
              {backendStatus?.rpcUrl || "https://rpc-test.qday.info"} (
              {backendStatus?.rpcHealth?.latencyMs ?? "—"} ms)
            </div>
          </div>

          {/* Backend Agent /api/status Health */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Agent /api/status
              </span>
              <span
                className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full border ${
                  agentReady
                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                    : "bg-amber-500/10 text-amber-300 border-amber-500/30"
                }`}
              >
                {agentReady ? "live" : "read-only"}
              </span>
            </div>
            <div className="font-mono text-sm font-bold text-white truncate">
              {backendStatus?.agentBackend?.agentAddress || "No session key configured"}
            </div>
            <div className="text-[11px] text-slate-400">
              Vault Liquidity:{" "}
              <span className="font-mono text-emerald-400 font-semibold">
                {vaultBalance} tUSD8
              </span>
            </div>
          </div>

          {/* Finality Tag */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Finalized Checkpoint
              </span>
              <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                Chain 44005
              </span>
            </div>
            <div className="font-mono text-lg font-bold text-emerald-400">
              Block #{backendStatus?.rpcHealth?.finalizedBlockNumber ?? "—"}
            </div>
            <div className="text-[11px] text-slate-400">
              Two-stage finality (`SEEN` → `FINAL`)
            </div>
          </div>
        </section>

        {/* Deployed Contract Addresses */}
        <section className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold text-white">
            Deployed Aevum Testnet (44005) Contracts
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {[
              {
                label: "AevumSmartVault (AevumGuardVault)",
                address: contracts?.AevumSmartVault || "0x87d4A1669336882e3355b83f953Ad3B8b944c908",
              },
              {
                label: "IdentityRegistry (ERC-8004 / CoP Module)",
                address: contracts?.IdentityRegistry || "0x87d4A1669336882e3355b83f953Ad3B8b944c908",
              },
              {
                label: "Official tUSD8 (6 Decimals)",
                address: contracts?.tUSD8 || "0x456569838f1d43009A91ebA4263147Afd7233483",
              },
            ].map((c) => (
              <div
                key={c.label}
                className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 space-y-1.5"
              >
                <div className="text-slate-400 font-semibold">{c.label}</div>
                <a
                  href={`${EXPLORER_URL}/address/${c.address}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-cyan-400 hover:text-cyan-300 underline break-all block"
                >
                  {c.address}
                </a>
              </div>
            ))}
          </div>
        </section>

        {/* Live Contract Event Table */}
        <section className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">
              Recent On-Chain Vault &amp; PaymentExecuted Events
            </h2>
            <span className="text-[11px] font-mono text-slate-400">
              {auditLogs.length} events in recent window
            </span>
          </div>

          {auditLogs.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-[11px]">
                    <th className="pb-2.5">Event</th>
                    <th className="pb-2.5">Block</th>
                    <th className="pb-2.5">Transaction Hash</th>
                    <th className="pb-2.5 text-right">Finality</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-800/30">
                      <td className="py-2.5 text-slate-200 font-sans font-semibold">
                        {log.eventName}
                      </td>
                      <td className="py-2.5 text-slate-400">#{log.blockNumber}</td>
                      <td className="py-2.5">
                        <a
                          href={`${EXPLORER_URL}/tx/${log.txHash}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-cyan-400 hover:text-cyan-300 underline"
                        >
                          {log.txHash.slice(0, 10)}...{log.txHash.slice(-8)}
                        </a>
                      </td>
                      <td className="py-2.5 text-right font-sans">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            log.finality === "FINAL"
                              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                              : "bg-amber-500/10 text-amber-300 border-amber-500/30"
                          }`}
                        >
                          {log.finality}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-xs text-slate-400 py-6 text-center">
              No events found in the current 10,000-block window. Trigger a payment in{" "}
              <Link href="/app" className="text-emerald-400 underline">
                /app
              </Link>{" "}
              to generate a live on-chain event.
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
