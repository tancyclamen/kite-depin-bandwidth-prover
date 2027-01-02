/**
 * Core Type Definitions for kite-depin-bandwidth-prover
 * Compatible with KiteAI x402 Protocol Specifications (eip155:2368)
 *
 * These types model the payment-requirement / receipt handshake used when a
 * bandwidth prover settles a proof-of-transit execution on Kite, plus the
 * local configuration and execution bookkeeping kept by the relayer.
 */

/**
 * Payment requirement issued to a payer before a proof-of-transit job is run.
 *
 * A prover returns this to the client (typically as an HTTP 402 challenge);
 * the client must satisfy it and produce a matching {@link X402Receipt}.
 */
export interface X402PaymentRequirement {
  /** Payment scheme identifier; always `"x402"` for this protocol. */
  scheme: "x402";
  /** Human-readable Kite network name; must agree with {@link chainId}. */
  network: "kite-testnet" | "kite-mainnet";
  /** EIP-155 chain id. `2368` for Kite Testnet. */
  chainId: number; // 2368 for Kite Testnet
  /** Address that receives the settlement payment. */
  payee: string;
  /** Amount due, in the smallest unit of {@link tokenAddress} (wei for ERC-20). */
  amount: bigint;
  /** ERC-20 token contract used for settlement. */
  tokenAddress: string;
  /** Single-use nonce preventing replay of the requirement. */
  nonce: string;
  /** Unix expiry timestamp in seconds; requirements past this point are rejected. */
  expiry: number;
}

/**
 * Signed proof that a payer satisfied an {@link X402PaymentRequirement}.
 *
 * Receipts are attached to an {@link ExecutionRecord} once verified on-chain.
 */
export interface X402Receipt {
  /** Unique identifier for this receipt, used for deduplication. */
  receiptId: string;
  /** Address that funded the payment. */
  payer: string;
  /** Address that received the payment; should match the requirement's payee. */
  payee: string;
  /** Settled amount, in the smallest unit of the settlement token. */
  amount: bigint;
  /** Payer signature over the receipt payload. */
  signature: string;
  /** Unix timestamp in seconds when the receipt was created. */
  timestamp: number;
  /** Block in which the settlement was observed, if already mined. */
  blockNumber?: number;
}

/**
 * Local configuration for a prover agent.
 */
export interface AgentConfig {
  /** Stable identifier for this agent within the prover network. */
  agentId: string;
  /** On-chain account address the agent signs and settles with. */
  accountAddress: string;
  /** JSON-RPC endpoint used to read chain state and submit settlements. */
  rpcEndpoint: string;
  /** Minimum accumulated amount (smallest token unit) before batching a settlement. */
  settlementThreshold: bigint;
  /** Per-operation timeout in milliseconds. */
  timeoutMs: number;
}

/**
 * Bookkeeping entry for a single proof-of-transit execution.
 *
 * Status transitions: `PENDING` -> `VERIFIED` (receipt attached) or `FAILED`.
 */
export interface ExecutionRecord {
  /** Unique execution identifier. */
  id: string;
  /** Current lifecycle state of the execution. */
  status: "PENDING" | "VERIFIED" | "FAILED";
  /** Unix timestamp in seconds when the execution was recorded. */
  timestamp: number;
  /** Digest of the execution payload, used to bind the record to its inputs. */
  payloadDigest: string;
  /** Settlement receipt, present once the execution has been verified. */
  receipt?: X402Receipt;
}
