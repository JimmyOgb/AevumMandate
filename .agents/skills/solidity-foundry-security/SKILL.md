---
name: solidity-foundry-security
description: Production-grade Solidity smart contract development and Foundry security testing tailored for QDay Aevum Testnet (Shanghai EVM).
---

# Solidity & Foundry Security for QDay Aevum

## Critical Network Constraints: QDay Aevum (Chain ID: 44005)
1. **Shanghai EVM**:
   - MUST compile with `evm_version = "shanghai"`.
   - CANNOT use Cancun opcodes: `MCOPY`, `TSTORE`, `TLOAD`, `BLOBHASH`, `BLOBBASEFEE`.
   - Never use OpenZeppelin transient storage contracts (e.g., `*Transient`).
   - Contracts compiled for Cancun will deploy but instantly revert with `invalid opcode` when calling any function using Cancun instructions.

2. **OpenZeppelin Contracts v5.x Compatibility**:
   - Use standard OpenZeppelin contracts (SafeERC20, ReentrancyGuard, Ownable, Pausable, ECDSA, MessageHashUtils).
   - Ensure remappings point to `@openzeppelin/contracts/=lib/openzeppelin-contracts/contracts/`.

3. **tUSD8 Interaction Standards**:
   - Address on Aevum Testnet: `0x456569838f1d43009A91ebA4263147Afd7233483`
   - Decimals: `6` (USDC equivalent)
   - Features: EIP-2612 (`permit`), EIP-3009 (`receiveWithAuthorization`, `transferWithAuthorization`).
   - EIP-712 Domain: `{ name: "tUSD8", version: "2", chainId: 44005, verifyingContract: 0x4565... }`.

4. **Security Testing Rules**:
   - Always run fuzz testing with bounded inputs.
   - Test for reentrancy, integer overflow/underflow boundary cases, and unauthorized caller reverts.
   - Use `vm.prank` and `vm.expectRevert` for strict access control verification.
   - Run fork tests against `https://rpc-test.qday.info` to verify real tUSD8 interactions.
