"use client";

import React, { useState } from "react";
import type { Address } from "viem";
import { approveEscalation, rejectEscalation } from "@/lib/wallet";

interface EscalationItem {
  id: string;
  to: string;
  amountUSD8: string;
  requestHash: string;
  createdAt: string;
}

interface AuditLogItem {
  id: string;
  eventName: string;
  txHash: string;
  blockNumber: string | number | bigint;
  finality: string;
}

interface EscalationsAndAuditProps {
  account: Address | null;
  vaultAddress: Address;
  pendingEscalations: EscalationItem[];
  recentAuditLogs: AuditLogItem[];
  onRefresh: () => void;
}

export function EscalationsAndAudit({
  account,
  vaultAddress,
  pendingEscalations,
  recentAuditLogs,
  onRefresh,
}: EscalationsAndAuditProps) {
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [unlockedReports, setUnlockedReports] = useState<Record<string, unknown>>({});
  const [banner, setBanner] = useState<{
    type: "info" | "success" | "error";
    message: string;
  } | null>(null);

  // Approve & Unlock flow
  const handleApprove = async (esc: EscalationItem) => {
    if (!account) {
      setBanner({
        type: "info",
        message: "Connect your Owner wallet in the top bar to approve or reject escalated requests.",
      });
      return;
    }
    setActionLoadingId(esc.id);
    setBanner(null);

    try {
      // 1. Submit on-chain approval transaction (legacy type 0)
      const approvalTxHash = await approveEscalation({
        account,
        vaultAddress,
        escalationId: BigInt(esc.id),
      });

      setBanner({
        type: "info",
        message: `Approval tx submitted (${approvalTxHash.slice(0, 10)}...). Unlocking resource...`,
      });

      // 2. Claim unlocked x402 resource via complete-escalation endpoint
      const res = await fetch("/api/agent/complete-escalation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approvalTxHash,
          requestHash: esc.requestHash,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || data.error || "Failed to complete escalation unlock");
      }

      setUnlockedReports((prev) => ({
        ...prev,
        [esc.id]: data.report,
      }));

      setBanner({
        type: "success",
        message: `Escalation #${esc.id} approved & resource unlocked successfully!`,
      });
      onRefresh();
    } catch (err: unknown) {
      setBanner({
        type: "error",
        message: `Approval failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setActionLoadingId(null);
    }
  };

  // Reject flow
  const handleReject = async (escalationId: string) => {
    if (!account) {
      setBanner({
        type: "info",
        message: "Connect your Owner wallet in the top bar to approve or reject escalated requests.",
      });
      return;
    }
    setActionLoadingId(escalationId);
    setBanner(null);
    try {
      await rejectEscalation({
        account,
        vaultAddress,
        escalationId: BigInt(escalationId),
      });
      setBanner({
        type: "success",
        message: `Escalation #${escalationId} rejected.`,
      });
      onRefresh();
    } catch (err: unknown) {
      setBanner({
        type: "error",
        message: `Rejection failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setActionLoadingId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* Pending Approvals Queue (5 Cols) */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <div className="lg:col-span-5 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-white text-base flex items-center gap-2">
              <svg className="w-4 h-4 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Pending Approvals Queue
            </h3>
            <span className="text-xs font-mono font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded-full">
              {pendingEscalations.length} Pending
            </span>
          </div>

          {banner && (
            <div
              role="status"
              className={`flex items-start justify-between gap-3 p-3 rounded-xl border text-xs mb-3 ${
                banner.type === "success"
                  ? "bg-emerald-950/60 border-emerald-800/80 text-emerald-300"
                  : banner.type === "error"
                  ? "bg-rose-950/60 border-rose-800/80 text-rose-300"
                  : "bg-amber-950/60 border-amber-700/70 text-amber-200"
              }`}
            >
              <span className="font-mono leading-relaxed">{banner.message}</span>
              <button
                type="button"
                onClick={() => setBanner(null)}
                aria-label="Dismiss status banner"
                className="shrink-0 text-current/70 hover:text-current font-bold px-1"
              >
                ✕
              </button>
            </div>
          )}

          {pendingEscalations.length > 0 ? (
            <div className="space-y-4">
              {pendingEscalations.map((esc) => (
                <div
                  key={esc.id}
                  className="bg-slate-950/80 border border-amber-900/30 rounded-xl p-4 text-xs space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-300">
                      Escalation #{esc.id}
                    </span>
                    <span className="text-emerald-400 font-bold font-mono text-sm">
                      {esc.amountUSD8} tUSD8
                    </span>
                  </div>

                  <div className="space-y-1 font-mono text-[11px] text-slate-400">
                    <div className="break-all">
                      <strong>Payee:</strong> <span className="text-slate-300">{esc.to}</span>
                    </div>
                    <div className="truncate">
                      <strong>RequestHash:</strong> <span className="text-slate-300">{esc.requestHash}</span>
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Requested: {new Date(esc.createdAt).toLocaleTimeString()}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2 pt-1">
                    <button
                      disabled={actionLoadingId === esc.id}
                      onClick={() => handleApprove(esc)}
                      className="flex-1 py-2 px-3 bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold rounded-lg transition disabled:opacity-50 text-xs flex items-center justify-center gap-1.5"
                    >
                      {actionLoadingId === esc.id ? "Processing..." : "Approve & Unlock"}
                    </button>
                    <button
                      disabled={actionLoadingId === esc.id}
                      onClick={() => handleReject(esc.id)}
                      className="py-2 px-3 bg-slate-800 hover:bg-rose-950 hover:text-rose-300 text-slate-400 font-semibold rounded-lg transition disabled:opacity-50 text-xs"
                    >
                      Reject
                    </button>
                  </div>

                  {/* Inline Unlocked Report Card */}
                  {Boolean(unlockedReports[esc.id]) && (
                    <div className="mt-3 p-3 bg-emerald-950/40 border border-emerald-500/40 rounded-lg">
                      <span className="text-[11px] font-bold text-emerald-400 block mb-1">
                        Unlocked DeepAudit Security Report:
                      </span>
                      <pre className="text-[10px] text-slate-300 font-mono overflow-x-auto max-h-36">
                        {JSON.stringify(unlockedReports[esc.id], null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="h-44 flex flex-col items-center justify-center text-slate-500 text-xs text-center p-4">
              <svg className="w-8 h-8 text-slate-700 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
              <span>No pending escalations awaiting governance signature. Trigger Act 2 in the playground above to test over-cap routing.</span>
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-slate-800/60 text-[11px] text-slate-500">
          Governance actions require connected owner wallet on Aevum Testnet (44005).
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* Live On-Chain Audit Log (7 Cols) */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <div className="lg:col-span-7 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-white text-base flex items-center gap-2">
              <svg className="w-4 h-4 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
              Live On-Chain Audit Log
            </h3>
            <button
              onClick={onRefresh}
              className="text-xs text-slate-400 hover:text-white flex items-center gap-1 transition"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              <span>Refresh</span>
            </button>
          </div>

          {recentAuditLogs.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-[11px] font-semibold">
                    <th className="pb-2.5">Event</th>
                    <th className="pb-2.5">Block</th>
                    <th className="pb-2.5">Tx Hash</th>
                    <th className="pb-2.5 text-right">Finality</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {recentAuditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-800/30 transition">
                      <td className="py-2.5 text-slate-200 font-semibold font-sans">
                        <span className="flex items-center gap-1.5">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              log.eventName === "PaymentExecuted"
                                ? "bg-emerald-400"
                                : log.eventName.includes("Escalation")
                                ? "bg-amber-400"
                                : "bg-rose-400"
                            }`}
                          />
                          {log.eventName}
                        </span>
                      </td>
                      <td className="py-2.5 text-slate-400 text-[11px]">
                        #{log.blockNumber.toString()}
                      </td>
                      <td className="py-2.5">
                        <a
                          href={`https://explorer-test.qday.info/tx/${log.txHash}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-cyan-400 hover:text-cyan-300 underline text-[11px]"
                        >
                          {log.txHash.slice(0, 8)}...{log.txHash.slice(-6)}
                        </a>
                      </td>
                      <td className="py-2.5 text-right font-sans">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            log.finality === "FINAL"
                              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                              : "bg-amber-500/10 text-amber-400 border-amber-500/30 animate-pulse"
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
            <div className="h-44 flex flex-col items-center justify-center text-slate-500 text-xs text-center p-4">
              <svg className="w-8 h-8 text-slate-700 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
              </svg>
              <span>No audit logs retrieved in the current block range. Logs paginate live across QDay Aevum Testnet blocks.</span>
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-slate-800/60 text-[11px] text-slate-500 flex flex-wrap justify-between gap-2">
          <span>Pagination: Max 999 blocks / RPC call</span>
          <span>Target Contract: AevumMandate Vault</span>
        </div>
      </div>
    </div>
  );
}
