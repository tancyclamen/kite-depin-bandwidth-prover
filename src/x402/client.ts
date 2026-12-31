import crypto from "crypto";
import { X402PaymentRequirement, X402Receipt } from "../types";

/**
 * Client-side handler for the x402 payment flow used by relayers to pay for
 * bandwidth proof-of-transit requests.
 *
 * The handler parses a `WWW-Authenticate` challenge returned with an HTTP 402
 * response, builds a locally signed receipt that satisfies the challenge, and
 * exposes a payee-side verification helper.
 *
 * Receipts are authenticated with an HMAC-SHA256 keyed by `privateKey`; this is
 * a shared-secret scheme suitable for trusted relayer/payee pairs, not for
 * open on-chain settlement.
 *
 * Typical flow:
 * 1. Receive an HTTP 402 response and pass its `WWW-Authenticate` header to
 *    {@link parseChallenge}.
 * 2. Build a receipt for the parsed requirement with {@link generateReceipt}.
 * 3. The payee validates the receipt with {@link verifyReceipt} and, when full
 *    cryptographic assurance is required, recomputes the HMAC signature.
 */
export class X402PaymentHandler {
  private readonly privateKey: string;
  public readonly accountAddress: string;

  /**
   * @param privateKey Secret used as the HMAC key when signing receipts.
   * @param accountAddress Payer address recorded as `receipt.payer` and bound
   *   into the signed digest.
   */
  constructor(privateKey: string, accountAddress: string) {
    this.privateKey = privateKey;
    this.accountAddress = accountAddress;
  }

  /**
   * Parse a `WWW-Authenticate` header from an HTTP 402 Payment Required
   * response into a structured payment requirement.
   *
   * The header is expected as a comma-separated list of `key=value` pairs, for
   * example:
   * `x402 payee=0xabc, amount=1000, token=0xdef, nonce=n1, expiry=1700000000000`.
   * Surrounding quotes on values are stripped. `scheme`, `chainId` and
   * `network` default to `x402`, `2368` and `kite-testnet` respectively and are
   * not overridable from the header.
   *
   * Recognized keys are `payee`, `amount`, `token`, `nonce` and `expiry`;
   * unknown keys and empty values are ignored. `amount` is parsed as a `BigInt`
   * and `expiry` as a base-10 integer millisecond epoch timestamp.
   *
   * @param headerValue Raw `WWW-Authenticate` header value.
   * @returns The parsed requirement, including `payee`, `amount`, `nonce` and
   *   `expiry` (plus `tokenAddress` when a `token` field is present).
   * @throws Error if the header is empty, if `amount` is not a valid integer
   *   (parsed as `BigInt`), if `expiry` is not a finite integer, or if any of
   *   the required fields (`payee`, `amount`, `nonce`, `expiry`) is missing.
   */
  public parseChallenge(headerValue: string): X402PaymentRequirement {
    if (typeof headerValue !== "string" || headerValue.trim().length === 0) {
      throw new Error("Invalid x402 challenge: empty WWW-Authenticate header");
    }

    const parts = headerValue.split(",").map((s) => s.trim()).filter((s) => s.length > 0);
    const result: Partial<X402PaymentRequirement> = {
      scheme: "x402",
      chainId: 2368,
      network: "kite-testnet",
    };

    for (const part of parts) {
      const [rawKey, rawVal] = part.split("=");
      if (rawKey === undefined || rawVal === undefined) continue;
      const key = rawKey.trim();
      const val = rawVal.trim().replace(/^"|"$/g, "");
      if (val.length === 0) continue;

      if (key === "payee") result.payee = val;
      if (key === "amount") {
        try {
          result.amount = BigInt(val);
        } catch {
          throw new Error(`Invalid x402 challenge: malformed amount '${val}'`);
        }
      }
      if (key === "token") result.tokenAddress = val;
      if (key === "nonce") result.nonce = val;
      if (key === "expiry") {
        const parsed = parseInt(val, 10);
        if (!Number.isFinite(parsed)) {
          throw new Error(`Invalid x402 challenge: malformed expiry '${val}'`);
        }
        result.expiry = parsed;
      }
    }

    if (!result.payee || result.amount === undefined || !result.nonce || result.expiry === undefined) {
      throw new Error("Invalid x402 challenge: missing required fields (payee, amount, nonce, expiry)");
    }

    return result as X402PaymentRequirement;
  }

  /**
   * Generate a signed cryptographic receipt satisfying the x402 challenge.
   *
   * A random `receiptId` and the current timestamp are bound together with the
   * payer, payee, amount and nonce into a digest, which is signed with
   * HMAC-SHA256 using the configured `privateKey`.
   *
   * The signed digest payload has the form
   * `receiptId:payer:payee:amount:nonce:timestamp`, and the returned `signature`
   * is the hex-encoded HMAC of that payload.
   *
   * @param req Payment requirement previously produced by {@link parseChallenge}.
   * @returns A receipt containing the payer address, payee, amount, timestamp
   *   and hex-encoded signature.
   */
  public generateReceipt(req: X402PaymentRequirement): X402Receipt {
    const receiptId = `rcpt_${crypto.randomBytes(12).toString("hex")}`;
    const timestamp = Date.now();
    const digestPayload = `${receiptId}:${this.accountAddress}:${req.payee}:${req.amount}:${req.nonce}:${timestamp}`;
    const signature = crypto.createHmac("sha256", this.privateKey).update(digestPayload).digest("hex");

    return {
      receiptId,
      payer: this.accountAddress,
      payee: req.payee,
      amount: req.amount,
      signature,
      timestamp,
    };
  }

  /**
   * Verify receipt authenticity on the payee side.
   *
   * Checks that the receipt matches the requirement's payee (case-insensitive),
   * that both amounts are `bigint` and the receipt covers at least the required
   * amount, that the requirement has not expired, and that a non-empty
   * signature is present.
   *
   * Note: this helper does not recompute the HMAC signature; callers that need
   * full cryptographic verification must validate `receipt.signature` against
   * the shared secret themselves. It also does not check that the receipt's
   * `receiptId` or `timestamp` are fresh, so replay protection is the caller's
   * responsibility.
   *
   * @param receipt Receipt produced by {@link generateReceipt}.
   * @param req Payment requirement the receipt is being checked against.
   * @returns `true` when all checks pass, otherwise `false`.
   */
  public verifyReceipt(receipt: X402Receipt, req: X402PaymentRequirement): boolean {
    if (!receipt || !req) return false;
    if (!this.payeeMatches(receipt, req)) return false;
    if (!this.amountCoversRequirement(receipt, req)) return false;
    if (!this.isWithinExpiry(req)) return false;
    return Boolean(receipt.signature && receipt.signature.length > 0);
  }

  /**
   * Case-insensitive check that the receipt's payee matches the requirement's.
   */
  private payeeMatches(receipt: X402Receipt, req: X402PaymentRequirement): boolean {
    if (typeof receipt.payee !==
