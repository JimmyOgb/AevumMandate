"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ConnectedWalletState } from "@/lib/wallet";

interface NavbarProps {
  wallet?: ConnectedWalletState | null;
  onConnect?: () => void;
  onSwitchNetwork?: () => void;
  currentBlock?: string | null;
  finalizedBlock?: string | null;
  vaultBalance?: string;
}

const NAV_LINKS = [
  { href: "/", label: "Overview" },
  { href: "/app", label: "Terminal" },
  { href: "/proof", label: "Proof" },
];

export function Navbar({
  wallet = null,
  onConnect,
  onSwitchNetwork,
  currentBlock = null,
  finalizedBlock = null,
  vaultBalance,
}: NavbarProps) {
  const pathname = usePathname();

  return (
    <header className="border-b border-slate-800 bg-slate-950/90 backdrop-blur sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2.5 min-w-0 shrink-0">
          <div className="w-9 h-9 shrink-0 rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-600 flex items-center justify-center shadow-lg shadow-emerald-500/20 border border-emerald-400/30">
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
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-sm sm:text-base text-white tracking-tight">
                AevumMandate
              </span>
              <span className="hidden md:inline-block text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                44005
              </span>
            </div>
            <p className="text-[11px] text-slate-400 hidden xl:block truncate max-w-xs">
              Scoped On-Chain Payment Mandates for AI Agents
            </p>
          </div>
        </Link>

        {/* 3-Route Navigation */}
        <nav className="flex items-center gap-1 bg-slate-900/90 border border-slate-800 rounded-xl p-1">
          {NAV_LINKS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                  active
                    ? "bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/20"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right Telemetry / Wallet */}
        <div className="flex items-center gap-2 shrink-0">
          {currentBlock && (
            <div className="hidden lg:flex items-center gap-2 bg-slate-900/80 border border-slate-800 rounded-lg px-2.5 py-1.5 font-mono text-[11px]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-slate-400">#{currentBlock}</span>
              {finalizedBlock && (
                <span className="text-emerald-400">/ {finalizedBlock}</span>
              )}
            </div>
          )}

          {onConnect ? (
            <>
              {wallet && !wallet.isCorrectNetwork && onSwitchNetwork && (
                <button
                  onClick={onSwitchNetwork}
                  className="text-xs font-semibold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-lg px-2.5 py-1.5 transition whitespace-nowrap"
                >
                  Switch 44005
                </button>
              )}
              {wallet ? (
                <div className="hidden sm:flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs">
                  <span className="font-mono text-slate-300">
                    {wallet.address.slice(0, 6)}...{wallet.address.slice(-4)}
                  </span>
                  {vaultBalance && (
                    <span className="text-emerald-400 font-mono font-bold">
                      {vaultBalance} tUSD8
                    </span>
                  )}
                </div>
              ) : (
                <button
                  onClick={onConnect}
                  className="hidden sm:inline-flex text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg px-3 py-1.5 transition whitespace-nowrap"
                >
                  Connect Wallet
                </button>
              )}
            </>
          ) : (
            <Link
              href="/app"
              className="hidden sm:inline-flex text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg px-3 py-1.5 transition whitespace-nowrap"
            >
              Launch Terminal
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
