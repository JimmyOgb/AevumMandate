import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AevumMandate — Scoped On-Chain Payment Mandates for Autonomous AI Agents on QDay Aevum",
  description:
    "Scoped On-Chain Payment Mandates for Autonomous AI Agents on QDay Aevum Testnet (Chain ID 44005). Fund a tUSD8 vault, enforce ERC-8004 payee checks, and settle HTTP 402 requests on-chain.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col overflow-x-hidden">{children}</body>
    </html>
  );
}
