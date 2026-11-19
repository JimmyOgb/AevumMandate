"use client";

import React from "react";
import type { ConnectedWalletState } from "@/lib/wallet";

interface NavbarProps {
  wallet: ConnectedWalletState | null;
  onConnect: () => void;
  onSwitchNetwork: () => void;
  currentBlock: string | null;
  finalizedBlock: string | null;
  vaultBalance: string;
}

export function Navbar({
  wallet,
  onConnect,
  onSwitchNetwork,
  currentBlock,
  finalizedBlock,
  vaultBalance,
}: NavbarProps) {
  return (
    <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-600 flex items-center justify-center shadow-lg shadow-emerald-500/20 border border-emerald-400/30">
            <svg
              className="w-5 h-5 text-slate-950"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.5"
                d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
              />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-lg text-white tracking-tight">AevumGuard</span>
              <span className="text-[10px] uppercase font-bold tracking-widest px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                v1.0 Live
              </span>
            </div>
            <p className="text-xs text-slate-400 hidden sm:block">
              On-Chain Spending Firewall for x402 AI Agents
            </p>
          </div>
        </div>

        {/* Live Telemetry Pill */}
        <div className="hidden lg:flex items-center gap-4 bg-slate-900/90 border border-slate-800 rounded-full px-4 py-1.5 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-slate-300 font-medium">QDay Aevum Testnet</span>
            <span className="text-slate-500 font-mono">(44005)</span>
          </div>
          <span className="text-slate-700">|</span>
          <div className="flex items-center gap-3 font-mono text-[11px]">
            <span className="text-slate-400">
              Latest: <span className="text-slate-200">{currentBlock || "..."}</span>
            </span>
            <span className="text-slate-400">
              Final: <span className="text-emerald-400">{finalizedBlock || "..."}</span>
            </span>
          </div>
        </div>

        {/* Actions & Wallet */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Faucet Link */}
          <a
            href="https://fi.qday.info/en/dapps/faucet"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-700/60 rounded-lg px-3 py-2 transition flex items-center gap-1.5"
            title="Get test tQDAY and tUSD8 from QDay Faucet"
          >
            <span>Faucet</span>
            <svg className="w-3 h-3 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
          </a>

          {/* Network Switcher (if on wrong network) */}
          {wallet && !wallet.isCorrectNetwork && (
            <button
              onClick={onSwitchNetwork}
              className="text-xs font-semibold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-lg px-3 py-2 transition animate-pulse"
            >
              Switch to 44005
            </button>
          )}

          {/* Connect / Wallet pill */}
          {wallet ? (
            <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-lg p-1 pr-3">
              <div className="px-2.5 py-1 rounded bg-slate-800 font-mono text-xs text-slate-300">
                {wallet.address.slice(0, 6)}...{wallet.address.slice(-4)}
              </div>
              <div className="text-xs text-slate-300 font-medium">
                Vault: <span className="text-emerald-400 font-bold">{vaultBalance} tUSD8</span>
              </div>
            </div>
          ) : (
            <button
              onClick={onConnect}
              className="text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg px-4 py-2 transition shadow-md shadow-emerald-500/20"
            >
              Connect Wallet
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
