---
name: web3-viem-aevum
description: Web3 integration using viem and wagmi configured specifically for QDay Aevum Testnet (Chain ID 44005).
---

# Web3 Integration with Viem & Wagmi on QDay Aevum

## Chain Definition
```typescript
import { defineChain } from "viem";

export const aevumTestnet = defineChain({
  id: 44005,
  name: "QDay Aevum Testnet",
  nativeCurrency: { name: "Test QDAY", symbol: "tQDAY", decimals: 18 },
  rpcUrls: {
    default: { http: ["https://rpc-test.qday.info"] },
  },
  blockExplorers: {
    default: { name: "Aevum Explorer", url: "https://explorer-test.qday.info" },
  },
  contracts: {
    multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" },
  },
  testnet: true,
});
```

## Critical RPC Rules
1. **No WebSocket Support**:
   - `https://rpc-test.qday.info` only supports HTTPS.
   - Do NOT use `webSocket()` transport; use HTTP polling with `http()`.

2. **1,000-Block Log Limit (`eth_getLogs`)**:
   - `eth_getLogs` returns an error if querying a range > 1,000 blocks.
   - Always chunk log queries in spans of 1,000 blocks (`fromBlock` to `toBlock = min(fromBlock + 999n, latest)`).

3. **Transaction Format**:
   - Legacy transactions (`type: "legacy"` / type 0) are the most reliable on Aevum Testnet.

4. **Two-State Finality Tracking**:
   - Aevum RPC supports `finalized` block tag (`cast block finalized`).
   - UI should track two states:
     - **Seen**: Included in `latest` block (instant confirmation).
     - **Final**: Included in `finalized` block (irreversible settlement).
