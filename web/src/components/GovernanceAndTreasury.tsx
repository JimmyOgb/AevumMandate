"use client";

import React, { useState } from "react";
import type { Address } from "viem";
import {
  approveTUSD8,
  depositVault,
  setVerifiedPayee,
  createSession,
  revokeSession,
} from "@/lib/wallet";

interface SessionInfo {
  agentKey: string;
  maxPerTx: string;
  dailyLimit: string;
  spentInWindow: string;
  expiresAt: string;
  active: boolean;
  revoked: boolean;
}

interface GovernanceAndTreasuryProps {
  account: Address | null;
  vaultAddress: Address;
  session?: SessionInfo | null;
  remainingDailyAllowanceUSD8: string;
  onRefresh: () => void;
}

export function GovernanceAndTreasury({
  account,
  vaultAddress,
  session,
  remainingDailyAllowanceUSD8,
  onRefresh,
}: GovernanceAndTreasuryProps) {
  // Inline dismissible status banner
  const [banner, setBanner] = useState<{
    type: "info" | "success" | "error";
    message: string;
  } | null>(null);

  // Deposit form state
  const [depositAmount, setDepositAmount] = useState("50");
  const [depositStep, setDepositStep] = useState<"IDLE" | "APPROVING" | "DEPOSITING">("IDLE");
  const [depositError, setDepositError] = useState<string | null>(null);

  // Payee form state
  const [payeeAddr, setPayeeAddr] = useState("");
  const [payeeName, setPayeeName] = useState("");
  const [payeeDomain, setPayeeDomain] = useState("");
  const [payeeActive, setPayeeActive] = useState(true);
  const [payeeLoading, setPayeeLoading] = useState(false);
  const [payeeStatus, setPayeeStatus] = useState<string | null>(null);

  // Session form state
  const [newAgentKey, setNewAgentKey] = useState("");
  const [newMaxPerTx, setNewMaxPerTx] = useState("1.00");
  const [newDailyLimit, setNewDailyLimit] = useState("10.00");
  const [durationDays, setDurationDays] = useState("7");
  const [erc8004Enabled, setErc8004Enabled] = useState(true);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [killSwitchLoading, setKillSwitchLoading] = useState(false);
  const [sessionStatus, setSessionStatus] = useState<string | null>(null);

  // Pre-fill demo merchant
  const prefillDemoMerchant = () => {
    setPayeeAddr("0x3333333333333333333333333333333333333333");
    setPayeeName("MarketBrief Intelligence");
    setPayeeDomain("marketbrief.aevum.io");
    setPayeeActive(true);
  };

  // Deposit handler (approve + deposit)
  const handleDeposit = async () => {
    if (!account) {
      setBanner({
        type: "info",
        message: "Connect your Owner wallet in the top bar to execute treasury or governance actions.",
      });
      return;
    }
    setBanner(null);
    setDepositError(null);
    try {
      const amountBigInt = BigInt(Math.floor(parseFloat(depositAmount) * 1e6));

      setDepositStep("APPROVING");
      await approveTUSD8({ account, spender: vaultAddress, amount: amountBigInt });

      setDepositStep("DEPOSITING");
      await depositVault({ account, vaultAddress, amount: amountBigInt });

      setDepositStep("IDLE");
      setBanner({
        type: "success",
        message: `Successfully deposited ${depositAmount} tUSD8 into AevumMandate Vault!`,
      });
      onRefresh();
    } catch (err: unknown) {
      setDepositError(err instanceof Error ? err.message : String(err));
      setDepositStep("IDLE");
    }
  };

  // Payee registration handler
  const handleSetPayee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) {
      setBanner({
        type: "info",
        message: "Connect your Owner wallet in the top bar to execute treasury or governance actions.",
      });
      return;
    }
    setBanner(null);
    setPayeeLoading(true);
    setPayeeStatus(null);
    try {
      await setVerifiedPayee({
        account,
        vaultAddress,
        payee: payeeAddr as Address,
        name: payeeName,
        domain: payeeDomain,
        active: payeeActive,
      });
      setPayeeStatus(`Payee ${payeeName} (${payeeAddr.slice(0, 8)}...) updated successfully on-chain!`);
      onRefresh();
    } catch (err: unknown) {
      setPayeeStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setPayeeLoading(false);
    }
  };

  // Create session handler
  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) {
      setBanner({
        type: "info",
        message: "Connect your Owner wallet in the top bar to execute treasury or governance actions.",
      });
      return;
    }
    setBanner(null);
    setSessionLoading(true);
    setSessionStatus(null);
    try {
      const maxPerTxBigInt = BigInt(Math.floor(parseFloat(newMaxPerTx) * 1e6));
      const dailyLimitBigInt = BigInt(Math.floor(parseFloat(newDailyLimit) * 1e6));
      const days = Math.max(1, parseInt(durationDays || "7", 10));
      const expiresAt = BigInt(Math.floor(Date.now() / 1000) + days * 86400);
      const agentIdBytes32 = erc8004Enabled
        ? ("0x4552433830303400000000000000000000000000000000000000000000000001" as `0x${string}`)
        : ("0x0000000000000000000000000000000000000000000000000000000000000000" as `0x${string}`);

      await createSession({
        account,
        vaultAddress,
        agentKey: newAgentKey as Address,
        maxPerTx: maxPerTxBigInt,
        dailyLimit: dailyLimitBigInt,
        expiresAt,
        agentId: agentIdBytes32,
      });

      setSessionStatus(`Session for ${newAgentKey.slice(0, 8)}... created successfully on-chain!`);
      onRefresh();
    } catch (err: unknown) {
      setSessionStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSessionLoading(false);
    }
  };

  // Kill Switch handler
  const handleKillSwitch = async () => {
    if (!account) {
      setBanner({
        type: "info",
        message: "Connect your Owner wallet in the top bar to execute treasury or governance actions.",
      });
      return;
    }
    if (!session?.agentKey) {
      setBanner({ type: "error", message: "No active session key found." });
      return;
    }
    if (!confirm(`EMERGENCY KILL SWITCH: Are you sure you want to permanently revoke session key ${session.agentKey}?`)) {
      return;
    }

    setBanner(null);
    setKillSwitchLoading(true);
    try {
      await revokeSession({
        account,
        vaultAddress,
        agentKey: session.agentKey as Address,
      });
      setBanner({
        type: "success",
        message: `Kill Switch engaged! Agent session ${session.agentKey} has been revoked on-chain.`,
      });
      onRefresh();
    } catch (err: unknown) {
      setBanner({
        type: "error",
        message: `Kill switch failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setKillSwitchLoading(false);
    }
  };

  const spentNum = parseFloat(session?.spentInWindow || "0");
  const limitNum = parseFloat(session?.dailyLimit || "1");
  const pctUsed = Math.min(100, Math.round((spentNum / (limitNum || 1)) * 100));

  return (
    <div className="space-y-4">
      {banner && (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
            banner.type === "success"
              ? "bg-emerald-950/60 border-emerald-700/70 text-emerald-200"
              : banner.type === "error"
              ? "bg-rose-950/60 border-rose-700/70 text-rose-200"
              : "bg-amber-950/60 border-amber-700/70 text-amber-200"
          }`}
        >
          <span className="font-medium leading-relaxed">{banner.message}</span>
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
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* Left: Scoped Session Policy & Spend Meter */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-white text-base flex items-center gap-2">
              <svg className="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
              </svg>
              Scoped Agent Session Policy
            </h3>
            {session ? (
              <span
                className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full border ${
                  session.revoked
                    ? "bg-rose-500/10 text-rose-400 border-rose-500/30"
                    : session.active
                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                    : "bg-slate-800 text-slate-400 border-slate-700"
                }`}
              >
                {session.revoked ? "REVOKED" : session.active ? "ACTIVE" : "INACTIVE"}
              </span>
            ) : (
              <span className="text-[10px] text-slate-500 font-mono">No Session Configured</span>
            )}
          </div>

          {session ? (
            <div className="space-y-4">
              {/* Daily Allowance Progress Meter */}
              <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4">
                <div className="flex justify-between items-center text-xs mb-2">
                  <span className="text-slate-400 font-medium">Rolling 24h Allowance</span>
                  <span className="font-mono text-emerald-400 font-bold">
                    {remainingDailyAllowanceUSD8} / {session.dailyLimit} tUSD8 left
                  </span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-2.5 overflow-hidden">
                  <div
                    className={`h-2.5 rounded-full transition-all duration-500 ${
                      pctUsed > 80 ? "bg-rose-500" : pctUsed > 50 ? "bg-amber-500" : "bg-emerald-500"
                    }`}
                    style={{ width: `${pctUsed}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] text-slate-500 mt-1.5 font-mono">
                  <span>Spent: {session.spentInWindow} tUSD8 ({pctUsed}%)</span>
                  <span>Per-Tx Cap: {session.maxPerTx} tUSD8</span>
                </div>
              </div>

              {/* Policy parameters */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
                  <span className="text-slate-500 block text-[10px] uppercase">Agent Key</span>
                  <span className="font-mono text-slate-200 text-xs block truncate" title={session.agentKey}>
                    {session.agentKey}
                  </span>
                </div>
                <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
                  <span className="text-slate-500 block text-[10px] uppercase">Expires At</span>
                  <span className="font-mono text-slate-200 text-xs block">
                    {new Date(session.expiresAt).toLocaleDateString()}
                  </span>
                </div>
              </div>

              {/* Kill Switch Button */}
              {!session.revoked && session.active && (
                <div className="pt-2">
                  <button
                    disabled={killSwitchLoading}
                    onClick={handleKillSwitch}
                    className="w-full py-2.5 px-4 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 hover:text-rose-200 border border-rose-500/40 text-xs font-bold transition flex items-center justify-center gap-2"
                  >
                    {killSwitchLoading ? (
                      <span>Engaging Kill Switch On-Chain...</span>
                    ) : (
                      <>
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                        </svg>
                        <span>Emergency Revoke Session</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="text-xs text-slate-400 p-4 rounded-xl bg-slate-950/50 border border-slate-800/60 mb-4">
              No session policy is registered for this agent key on the vault yet. Use the form below to provision a scoped session key.
            </div>
          )}

          {/* Form: Provision New Session */}
          <form onSubmit={handleCreateSession} className="mt-4 pt-4 border-t border-slate-800/80 space-y-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Provision / Update Session Key
            </span>
            <div>
              <input
                type="text"
                placeholder="Agent Key Address (0x...)"
                value={newAgentKey}
                onChange={(e) => setNewAgentKey(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-500"
                required
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="number"
                step="0.01"
                placeholder="Max/Tx (tUSD8)"
                value={newMaxPerTx}
                onChange={(e) => setNewMaxPerTx(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-500"
                required
              />
              <input
                type="number"
                step="0.01"
                placeholder="Daily Cap (tUSD8)"
                value={newDailyLimit}
                onChange={(e) => setNewDailyLimit(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-500"
                required
              />
              <select
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-500"
              >
                <option value="1">1 Day</option>
                <option value="7">7 Days</option>
                <option value="30">30 Days</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={erc8004Enabled}
                onChange={(e) => setErc8004Enabled(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-emerald-500 focus:ring-emerald-500"
              />
              <span>Enforce ERC-8004 Confirmation of Payee &amp; Agent ID Tag</span>
            </label>
            <button
              type="submit"
              disabled={sessionLoading}
              className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold transition"
            >
              {sessionLoading ? "Writing to Aevum Testnet..." : "Save Session Policy On-Chain"}
            </button>
            {sessionStatus && (
              <p className="text-[11px] text-emerald-400 font-mono mt-1">{sessionStatus}</p>
            )}
          </form>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* Right: Confirmation of Payee (CoP) & Vault Funding */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">
        {/* CoP Section */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-white text-base flex items-center gap-2">
              <svg className="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Confirmation of Payee (CoP) Registry
            </h3>
            <button
              type="button"
              onClick={prefillDemoMerchant}
              className="text-[10px] text-cyan-400 hover:text-cyan-300 font-medium underline"
            >
              + Pre-fill Demo Merchant
            </button>
          </div>

          {/* Active CoP Badge */}
          <div className="p-3.5 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-xs mb-4">
            <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
              <span className="font-bold text-emerald-400 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                VERIFIED PAYEE: MarketBrief Intelligence
              </span>
              <span className="text-[10px] text-emerald-500/80 font-mono">marketbrief.aevum.io</span>
            </div>
            <p className="text-[11px] font-mono text-slate-300 truncate">
              0x3333333333333333333333333333333333333333
            </p>
          </div>

          {/* Register / Update Payee form */}
          <form onSubmit={handleSetPayee} className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                placeholder="Payee Address (0x...)"
                value={payeeAddr}
                onChange={(e) => setPayeeAddr(e.target.value)}
                className="sm:col-span-1 bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-500"
                required
              />
              <input
                type="text"
                placeholder="Entity Name (e.g. QDay API)"
                value={payeeName}
                onChange={(e) => setPayeeName(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                required
              />
              <input
                type="text"
                placeholder="Domain (api.qday.io)"
                value={payeeDomain}
                onChange={(e) => setPayeeDomain(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                required
              />
            </div>
            <button
              type="submit"
              disabled={payeeLoading}
              className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold transition"
            >
              {payeeLoading ? "Authorizing Payee On-Chain..." : "Register / Update Verified Payee"}
            </button>
            {payeeStatus && (
              <p className="text-[11px] text-emerald-400 font-mono">{payeeStatus}</p>
            )}
          </form>
        </div>

        {/* Treasury Funding Form */}
        <div className="pt-4 border-t border-slate-800">
          <h3 className="font-bold text-white text-base flex items-center gap-2 mb-3">
            <svg className="w-4 h-4 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
            </svg>
            Deposit tUSD8 Treasury Buffer
          </h3>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="number"
              value={depositAmount}
              onChange={(e) => setDepositAmount(e.target.value)}
              placeholder="Amount in tUSD8"
              className="flex-1 min-w-0 bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-slate-200 font-mono focus:outline-none focus:border-cyan-500"
            />
            <button
              onClick={handleDeposit}
              disabled={depositStep !== "IDLE"}
              className="py-2 px-5 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs rounded-lg transition disabled:opacity-50"
            >
              {depositStep === "APPROVING"
                ? "1/2 Approving..."
                : depositStep === "DEPOSITING"
                ? "2/2 Depositing..."
                : "Deposit tUSD8"}
            </button>
          </div>
          {depositError && (
            <p className="text-xs text-rose-400 mt-2 font-mono">{depositError}</p>
          )}
        </div>
      </div>
    </div>
    </div>
  );
}
