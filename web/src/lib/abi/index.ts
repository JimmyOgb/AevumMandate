export const AevumGuardVaultAbi = [
  // Functions
  {
    type: "function",
    name: "owner",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "vaultBalance",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "escalationCount",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "verifiedPayees",
    inputs: [{ name: "payee", type: "address" }],
    outputs: [
      { name: "name", type: "string" },
      { name: "domain", type: "string" },
      { name: "active", type: "bool" },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getSession",
    inputs: [{ name: "agentKey", type: "address" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "maxPerTx", type: "uint256" },
          { name: "dailyLimit", type: "uint256" },
          { name: "spentInWindow", type: "uint256" },
          { name: "windowStart", type: "uint64" },
          { name: "expiresAt", type: "uint64" },
          { name: "active", type: "bool" },
          { name: "revoked", type: "bool" },
          { name: "agentId", type: "bytes32" },
        ],
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getRemainingDailyAllowance",
    inputs: [{ name: "agentKey", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getEscalation",
    inputs: [{ name: "escalationId", type: "uint256" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "id", type: "uint256" },
          { name: "agentKey", type: "address" },
          { name: "to", type: "address" },
          { name: "amount", type: "uint256" },
          { name: "requestHash", type: "bytes32" },
          { name: "createdAt", type: "uint64" },
          { name: "status", type: "uint8" },
        ],
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "executePayment",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
      { name: "requestHash", type: "bytes32" },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "requestEscalation",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
      { name: "requestHash", type: "bytes32" },
    ],
    outputs: [{ name: "escalationId", type: "uint256" }],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "approveEscalation",
    inputs: [{ name: "escalationId", type: "uint256" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "rejectEscalation",
    inputs: [{ name: "escalationId", type: "uint256" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "revokeSession",
    inputs: [{ name: "agentKey", type: "address" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "createSession",
    inputs: [
      { name: "agentKey", type: "address" },
      { name: "maxPerTx", type: "uint256" },
      { name: "dailyLimit", type: "uint256" },
      { name: "expiresAt", type: "uint64" },
      { name: "agentId", type: "bytes32" },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "deposit",
    inputs: [{ name: "amount", type: "uint256" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "withdraw",
    inputs: [{ name: "amount", type: "uint256" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "setVerifiedPayee",
    inputs: [
      { name: "payee", type: "address" },
      { name: "name", type: "string" },
      { name: "domain", type: "string" },
      { name: "active", type: "bool" },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },

  // Events
  {
    type: "event",
    name: "PaymentExecuted",
    inputs: [
      { name: "agentKey", type: "address", indexed: true },
      { name: "to", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
      { name: "requestHash", type: "bytes32", indexed: true },
      { name: "payeeName", type: "string", indexed: false },
    ],
  },
  {
    type: "event",
    name: "EscalationRequested",
    inputs: [
      { name: "escalationId", type: "uint256", indexed: true },
      { name: "agentKey", type: "address", indexed: true },
      { name: "to", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
      { name: "requestHash", type: "bytes32", indexed: false },
    ],
  },
  {
    type: "event",
    name: "EscalationApproved",
    inputs: [
      { name: "escalationId", type: "uint256", indexed: true },
      { name: "approver", type: "address", indexed: true },
      { name: "to", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
      { name: "requestHash", type: "bytes32", indexed: false },
    ],
  },
  {
    type: "event",
    name: "EscalationRejected",
    inputs: [
      { name: "escalationId", type: "uint256", indexed: true },
      { name: "rejecter", type: "address", indexed: true },
      { name: "requestHash", type: "bytes32", indexed: true },
    ],
  },
  {
    type: "event",
    name: "SessionRevoked",
    inputs: [{ name: "agentKey", type: "address", indexed: true }],
  },
  {
    type: "event",
    name: "SessionCreated",
    inputs: [
      { name: "agentKey", type: "address", indexed: true },
      { name: "maxPerTx", type: "uint256", indexed: false },
      { name: "dailyLimit", type: "uint256", indexed: false },
      { name: "expiresAt", type: "uint64", indexed: false },
      { name: "agentId", type: "bytes32", indexed: false },
    ],
  },
  {
    type: "event",
    name: "VaultDeposited",
    inputs: [
      { name: "sender", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "VaultWithdrawn",
    inputs: [
      { name: "recipient", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
    ],
  },

  // Custom Errors
  {
    type: "error",
    name: "UnverifiedPayee",
    inputs: [{ name: "payee", type: "address" }],
  },
  {
    type: "error",
    name: "ExceedsPerTxLimit",
    inputs: [
      { name: "requested", type: "uint256" },
      { name: "maxAllowed", type: "uint256" },
    ],
  },
  {
    type: "error",
    name: "DailyCapReached",
    inputs: [
      { name: "spentInWindow", type: "uint256" },
      { name: "requested", type: "uint256" },
      { name: "dailyLimit", type: "uint256" },
    ],
  },
  {
    type: "error",
    name: "SessionExpired",
    inputs: [
      { name: "agentKey", type: "address" },
      { name: "expiresAt", type: "uint64" },
      { name: "currentTimestamp", type: "uint256" },
    ],
  },
  {
    type: "error",
    name: "SessionRevoked",
    inputs: [{ name: "agentKey", type: "address" }],
  },
  {
    type: "error",
    name: "SessionNotFound",
    inputs: [{ name: "agentKey", type: "address" }],
  },
  {
    type: "error",
    name: "RequestAlreadyProcessed",
    inputs: [{ name: "requestHash", type: "bytes32" }],
  },
  {
    type: "error",
    name: "InsufficientVaultBalance",
    inputs: [
      { name: "available", type: "uint256" },
      { name: "required", type: "uint256" },
    ],
  },
  {
    type: "error",
    name: "EscalationNotPending",
    inputs: [{ name: "escalationId", type: "uint256" }],
  },
  {
    type: "error",
    name: "EscalationNotFound",
    inputs: [{ name: "escalationId", type: "uint256" }],
  },
  {
    type: "error",
    name: "ZeroAmount",
    inputs: [],
  },
  {
    type: "error",
    name: "ZeroAddress",
    inputs: [],
  },
] as const;

export const erc20Abi = [
  {
    type: "function",
    name: "balanceOf",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "decimals",
    inputs: [],
    outputs: [{ name: "", type: "uint8" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "approve",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "transfer",
    inputs: [
      { name: "recipient", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
    stateMutability: "nonpayable",
  },
  {
    type: "event",
    name: "Transfer",
    inputs: [
      { name: "from", type: "address", indexed: true },
      { name: "to", type: "address", indexed: true },
      { name: "value", type: "uint256", indexed: false },
    ],
  },
] as const;
