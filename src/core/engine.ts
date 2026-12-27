import crypto from "crypto";
import { AgentConfig, ExecutionRecord, X402Receipt } from "../types";
import { X402PaymentHandler } from "../x402/client";

/**
 * DepinBandwidthProver
 * Decentralized Node Bandwidth Proof-of-Transit and QoS Verification Relayer
 *
 * Tracks submitted operations in memory and marks them as verified when an
 * x402 payment receipt is supplied alongside the payload.
 */
export class DepinBandwidthProver {
  private readonly config: AgentConfig;
  private readonly records: Map<string, ExecutionRecord> = new Map();
  private readonly paymentHandler: X402PaymentHandler;

  /**
   * Create a new prover instance.
   *
   * @param config - Agent configuration, including the agent id and account address.
   * @param privateKey - Private key used by the x402 payment handler to sign receipts.
   */
  constructor(config: AgentConfig, privateKey: string) {
    this.config = config;
    this.paymentHandler = new X402PaymentHandler(privateKey, config.accountAddress);
  }

  /**
   * Log initialization details for the configured agent on Kite Network.
   */
  public initialize(): void {
    console.log(`[DepinBandwidthProver] Initialized for agent ${this.config.agentId} on Kite Network (chainId: 2368)`);
  }

  /**
   * Record an operation payload and optionally verify it with an x402 receipt.
   *
   * A random operation id is generated, the payload is hashed with SHA-256 to
   * produce a stable digest, and the resulting record is stored in memory. If a
   * receipt is provided the record status is `VERIFIED`, otherwise `PENDING`.
   *
   * @param payload - Arbitrary operation payload to be recorded and hashed.
   * @param receipt - Optional x402 payment receipt proving payment for the operation.
   * @returns The newly created execution record.
   * @throws {TypeError} If `payload` is not a plain object.
   */
  public processOperation(payload: Record<string, unknown>, receipt?: X402Receipt): ExecutionRecord {
    if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
      throw new TypeError("processOperation requires a non-null, non-array payload object");
    }

    const id = `op_${crypto.randomBytes(8).toString("hex")}`;
    const payloadStr = JSON.stringify(payload);
    const digest = crypto.createHash("sha256").update(payloadStr).digest("hex");

    const record: ExecutionRecord = {
      id,
      status: receipt ? "VERIFIED" : "PENDING",
      timestamp: Date.now(),
      payloadDigest: digest,
      receipt,
    };

    this.records.set(id, record);
    return record;
  }

  /**
   * Look up a previously recorded execution by its operation id.
   *
   * @param id - Operation id returned by {@link processOperation}.
   * @returns The matching execution record, or `undefined` if no record exists.
   */
  public getRecord(id: string): ExecutionRecord | undefined {
    return this.records.get(id);
  }

  /**
   * Summarize the in-memory execution records.
   *
   * @returns The total number of stored records and how many are `VERIFIED`.
   */
  public getStats(): { totalRecords: number; verifiedCount: number } {
    let verified = 0;
    for (const rec of this.records.values()) {
      if (rec.status === "VERIFIED") verified++;
    }
    return { totalRecords: this.records.size, verifiedCount: verified };
  }
}
