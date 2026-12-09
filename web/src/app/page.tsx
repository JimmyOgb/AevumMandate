"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import {
  AEVUM_GUARD_VAULT_ADDRESS,
  EXPLORER_URL,
  TUSD8_ADDRESS,
} from "@/lib/aevum";

interface AuditLogEntry {
  id: string;
  eventName: string;
  txHash: string;
  blockNumber: string;
  finality: "PENDING" | "SEEN" | "FINAL";
}

interface VaultStatusData {
  vaultAddress?: string;
  currentBlock?: string;
  finalizedBlock?: string;
  tusd8Balance?: { formatted: string };
  remainingDailyAllowanceUSD8?: string;
  session?: {
    agentKey: string;
    maxPerTx: string;
    dailyLimit: string;
    expiresAt: string;
    active: boolean;
    revoked: boolean;
  } | null;
  verifiedPayee?: {
    address: string;
    name: string;
    domain: string;
    active: boolean;
  } | null;
  recentAuditLogs?: AuditLogEntry[];
}

export default function LandingPage() {
  const [status, setStatus] = useState<VaultStatusData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch("/api/vault/status");
        const data = await res.json();
        if (active) setStatus(data);
      } catch {
        // Keep graceful loading state
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    const timer = setInterval(load, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const vaultAddress = status?.vaultAddress || AEVUM_GUARD_VAULT_ADDRESS;
  const latestPayment =
    status?.recentAuditLogs?.find((l) => l.eventName === "PaymentExecuted") ||
    status?.recentAuditLogs?.[0] ||
    null;

  return (
    <div className="min-h-screen bg-[#080c14] text-slate-100 flex flex-col selection:bg-emerald-500 selection:text-slate-950">
      <Navbar
        currentBlock={status?.currentBlock || null}
        finalizedBlock={status?.finalizedBlock || null}
      />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 w-full space-y-10 sm:space-y-12">
        {/* Hero + Live Telemetry Card */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex max-w-full items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 font-mono text-[10px] sm:text-[11px] text-emerald-300 tracking-wide">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              <span className="truncate">
                LIVE ON QDAY AEVUM (44005) · tUSD8 + ERC-8004 + HTTP 402
              </span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-bold text-white tracking-tight leading-[1.1]">
              Scoped On-Chain Mandates for Autonomous AI Payments.
            </h1>

            <p className="text-sm sm:text-base text-slate-400 leading-relaxed max-w-2xl">
              Fund a <span className="font-mono text-slate-200">tUSD8</span> vault and issue
              least-privilege session keys to AI agents. Every B2B invoice and HTTP 402 request is
              verified against <span className="font-mono text-slate-200">ERC-8004</span> and
              capped on-chain.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <Link
                href="/app"
                className="px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition shadow-lg shadow-emerald-500/20 text-center"
              >
                Try Live Demo — No Wallet
              </Link>
              <Link
                href="/proof"
                className="px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 font-semibold text-sm transition text-center"
              >
                Verify On-Chain Proof
              </Link>
            </div>
          </div>

          {/* Live Telemetry Card */}
          <div className="lg:col-span-5 bg-slate-900/90 border border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Live Vault Telemetry
              </span>
              <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                {loading ? "Syncing..." : "Chain 44005 Live"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5">
                <span className="text-[11px] text-slate-400 block">Vault tUSD8 Balance</span>
                <span className="text-xl sm:text-2xl font-mono font-bold text-emerald-400 mt-1 block">
                  {status?.tusd8Balance?.formatted ?? "—"}
                </span>
                <span className="text-[10px] font-mono text-slate-500">tUSD8 (6 dec)</span>
              </div>

              <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5">
                <span className="text-[11px] text-slate-400 block">24h Allowance Left</span>
                <span className="text-xl sm:text-2xl font-mono font-bold text-white mt-1 block">
                  {status?.remainingDailyAllowanceUSD8 ?? "—"}
                </span>
                <span className="text-[10px] font-mono text-slate-500">
                  Cap: {status?.session?.dailyLimit ?? "—"} tUSD8
                </span>
              </div>
            </div>

            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">AevumSmartVault</span>
                <a
                  href={`${EXPLORER_URL}/address/${vaultAddress}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-cyan-400 hover:text-cyan-300 underline truncate"
                >
                  {vaultAddress.slice(0, 8)}...{vaultAddress.slice(-6)}
                </a>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Official tUSD8</span>
                <a
                  href={`${EXPLORER_URL}/address/${TUSD8_ADDRESS}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-cyan-400 hover:text-cyan-300 underline truncate"
                >
                  {TUSD8_ADDRESS.slice(0, 8)}...{TUSD8_ADDRESS.slice(-6)}
                </a>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                <span className="text-slate-400">Latest Vault Event</span>
                {latestPayment ? (
                  <a
                    href={`${EXPLORER_URL}/tx/${latestPayment.txHash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-emerald-400 hover:text-emerald-300 underline"
                  >
                    {latestPayment.eventName} ({latestPayment.txHash.slice(0, 8)}...)
                  </a>
                ) : (
                  <Link href="/proof" className="font-mono text-slate-400 hover:text-white underline">
                    Inspect in /proof →
                  </Link>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Compact Comparison Strip */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-rose-950/20 border border-rose-900/50 rounded-2xl p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-rose-400">
                Raw Agent Wallet
              </span>
              <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/30">
                Unbounded Risk
              </span>
            </div>
            <ul className="text-xs sm:text-sm text-slate-300 space-y-1.5 pt-1">
              <li>• Unbounded spend — full treasury key exposed to agent runtime</li>
              <li>• Prompt-injection drain risk via rogue invoice or redirect</li>
              <li>• Unverified payees — zero on-chain destination allowlist</li>
            </ul>
          </div>

          <div className="bg-emerald-950/20 border border-emerald-900/50 rounded-2xl p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                AevumMandate
              </span>
              <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                Enforced On-Chain
              </span>
            </div>
            <ul className="text-xs sm:text-sm text-slate-300 space-y-1.5 pt-1">
              <li>• Per-transaction &amp; rolling 24h caps enforced in Solidity</li>
              <li>• ERC-8004 / Confirmation of Payee check before any transfer</li>
              <li>• 1-click on-chain session revocation kill switch</li>
            </ul>
          </div>
        </section>

        {/* 4-Step Visual Walkthrough (01 -> 04) */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                How AevumMandate Works (01 → 04)
              </h2>
              <p className="text-xs sm:text-sm text-slate-400">
                Live contract states pulled directly from QDay Aevum Testnet (Chain ID 44005).
              </p>
            </div>
            <Link
              href="/app"
              className="text-xs font-mono text-emerald-400 hover:text-emerald-300 underline"
            >
              Execute live in /app →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 01 Deposit & Mandate */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-emerald-400">01</span>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/30">
                    Policy
                  </span>
                </div>
                <h3 className="font-bold text-white text-sm">Deposit &amp; Mandate</h3>
                <p className="text-xs text-slate-400">
                  Owner funds <span className="font-mono text-slate-300">tUSD8</span> and scopes
                  session limits on-chain.
                </p>
              </div>
              <div className="bg-slate-950 border border-slate-800/80 rounded-xl p-3 font-mono text-[11px] space-y-1 text-slate-300">
                <div>Vault: {status?.tusd8Balance?.formatted ?? "—"} tUSD8</div>
                <div>maxPerTx: {status?.session?.maxPerTx ?? "—"} tUSD8</div>
                <div>dailyCap: {status?.session?.dailyLimit ?? "—"} tUSD8</div>
                <div className="text-slate-500 truncate">
                  expires:{" "}
                  {status?.session?.expiresAt
                    ? new Date(status.session.expiresAt).toLocaleDateString()
                    : "—"}
                </div>
              </div>
            </div>

            {/* 02 ERC-8004 Confirmation of Payee */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-emerald-400">02</span>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    {status?.verifiedPayee?.active ? "Verified" : "Registry"}
                  </span>
                </div>
                <h3 className="font-bold text-white text-sm">ERC-8004 Confirmation of Payee</h3>
                <p className="text-xs text-slate-400">
                  Contract checks <span className="font-mono text-slate-300">IdentityRegistry</span>{" "}
                  payee status before transfer.
                </p>
              </div>
              <div className="bg-slate-950 border border-slate-800/80 rounded-xl p-3 font-mono text-[11px] space-y-1 text-slate-300">
                <div className="text-emerald-400 truncate">
                  {status?.verifiedPayee?.name || "MarketBrief Intelligence"}
                </div>
                <div className="text-slate-400 truncate">
                  {status?.verifiedPayee?.address || "0x3333...3333"}
                </div>
                <div className="text-slate-500">
                  isVerified: {status?.verifiedPayee?.active ? "true" : "checking..."}
                </div>
              </div>
            </div>

            {/* 03 On-Chain Firewall */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-rose-400">03</span>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/30">
                    Blocked
                  </span>
                </div>
                <h3 className="font-bold text-white text-sm">On-Chain Firewall</h3>
                <p className="text-xs text-slate-400">
                  Poisoned or over-cap invoices revert in Solidity and decode to plain language.
                </p>
              </div>
              <div className="bg-rose-950/30 border border-rose-900/60 rounded-xl p-3 font-mono text-[11px] space-y-1 text-rose-200">
                <div>UnverifiedPayee(0x6666...6666)</div>
                <div className="text-rose-300/80">ExceedsPerTxLimit(500, 1)</div>
                <div className="text-slate-400">0 tUSD8 drained</div>
              </div>
            </div>

            {/* 04 Settled Receipt */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-emerald-400">04</span>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    Settled
                  </span>
                </div>
                <h3 className="font-bold text-white text-sm">Settled Receipt</h3>
                <p className="text-xs text-slate-400">
                  Verified <span className="font-mono text-slate-300">PaymentExecuted</span> and
                  HTTP 402 receipts link straight to Aevum Explorer.
                </p>
              </div>
              <div className="bg-slate-950 border border-slate-800/80 rounded-xl p-3 font-mono text-[11px] space-y-1">
                {latestPayment ? (
                  <>
                    <div className="text-emerald-400">{latestPayment.eventName}</div>
                    <div className="text-slate-400">Block #{latestPayment.blockNumber}</div>
                    <a
                      href={`${EXPLORER_URL}/tx/${latestPayment.txHash}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-cyan-400 hover:text-cyan-300 underline block truncate"
                    >
                      {latestPayment.txHash.slice(0, 12)}...{latestPayment.txHash.slice(-8)}
                    </a>
                  </>
                ) : (
                  <Link href="/proof" className="text-cyan-400 hover:text-cyan-300 underline">
                    View live explorer proofs →
                  </Link>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-900 bg-slate-950 py-6 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-center sm:text-left">
            <span className="font-semibold text-slate-300">AevumMandate</span>
            <span className="mx-2">—</span>
            <span>Scoped On-Chain Payment Mandates for Autonomous AI Agents on QDay Aevum</span>
          </div>
          <div className="flex items-center gap-4 font-mono text-[11px]">
            <a
              href={EXPLORER_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-400 hover:text-white transition"
            >
              Explorer
            </a>
            <a
              href="https://fi.qday.info/en/dapps/faucet"
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-400 hover:text-white transition"
            >
              Faucet
            </a>
            <Link href="/proof" className="text-slate-400 hover:text-white transition">
              /proof
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
