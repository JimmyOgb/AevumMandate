---
name: nextjs-tailwind-approuter
description: Next.js App Router and Tailwind CSS architecture for high-assurance Web3 and treasury defense applications.
---

# Next.js App Router + Tailwind CSS for Web3 Treasury Security

## UI/UX Engineering Guidelines
1. **Zero Fake Data / No Mocks**:
   - Every balance and transaction state rendered in the UI must originate from real on-chain calls to `https://rpc-test.qday.info`.
   - Never render mock amounts, simulated counters, or fake addresses.

2. **Defensive Status Visualization**:
   - Provide explicit visual states for wallet connectivity, network switching (force Chain ID `44005`), transaction submission, `Seen` (mempool / latest block), and `Final` (finalized block).
   - Display explorer links directly to `https://explorer-test.qday.info/tx/[hash]` and `/address/[address]`.

3. **Performance & Hydration**:
   - Isolate wallet client state to dedicated client components (`'use client'`).
   - Use React Query via Wagmi provider for cached on-chain state reads with periodic refetching.
