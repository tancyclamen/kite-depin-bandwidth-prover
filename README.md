# kite-depin-bandwidth-prover

[![KiteAI Ecosystem](https://img.shields.io/badge/Ecosystem-KiteAI-blue.svg)](https://gokite.ai)
[![Protocol](https://img.shields.io/badge/Protocol-x402-purple.svg)](https://x402.org)
[![Network](https://img.shields.io/badge/Network-Kite_Testnet_(2368)-green.svg)](https://rpc-testnet.gokite.ai)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> Decentralized Node Bandwidth Proof-of-Transit and QoS Verification Relayer

---

## 🌟 Overview

**`kite-depin-bandwidth-prover`** is an open-source, production-grade protocol component designed for the **KiteAI** autonomous agent economy. Built directly on top of the **HTTP 402 (x402)** micro-settlement standard and Kite Chain (`eip155:2368`), this module provides seamless, cryptographic payment verification, state synchronization, and verifiable computation for decentralized AI agents.

### 🎯 Key Highlights
* **Native x402 Integration**: Out-of-the-box support for RFC-compliant HTTP 402 payment challenges and instantaneous signed receipt generation.
* **Autonomous Agent Readiness**: Designed for unattended AI worker swarms, orchestrators, and automated DeFi / DePIN pipelines.
* **Tamper-Resistant Verification**: Cryptographically anchored digests ensuring data integrity across high-concurrency RPC invocations.
* **Zero External Bloat**: Clean TypeScript architecture with minimal dependencies, optimized for edge nodes and serverless runtimes.

---

## 🏗️ Architecture

```
[ AI Agent Client / Consumer ]
            |
            | 1. HTTP Request (No Payment)
            v
[ DepinBandwidthProver Gateway ]
            |
            | 2. HTTP 402 Payment Required (WWW-Authenticate: x402 ...)
            v
[ Client signs x402 Receipt (Kite Chain) ]
            |
            | 3. Retry with X-Payment-Receipt: <signature>
            v
[ DepinBandwidthProver Verified Execution & State Anchor ]
```

---

## 📦 Installation

```bash
# Clone the repository
git clone https://github.com/tancyclamen/kite-depin-bandwidth-prover.git
cd kite-depin-bandwidth-prover

# Install dependencies
npm install
```

---

## 🚀 Quick Start

```typescript
import { DepinBandwidthProver, X402PaymentHandler } from "@tancyclamen/kite-depin-bandwidth-prover";

// 1. Configure the Agent
const config = {
  agentId: "agent-alpha-01",
  accountAddress: "0xYourKiteAddress...",
  rpcEndpoint: "https://rpc-testnet.gokite.ai",
  settlementThreshold: 1000000n,
  timeoutMs: 5000,
};

// 2. Initialize the Engine
const engine = new DepinBandwidthProver(config, process.env.AGENT_PRIVATE_KEY!);
engine.initialize();

// 3. Process an autonomous task
const result = engine.processOperation({
  action: "agent_inference",
  parameters: { model: "deepseek-r1", context_window: 8192 }
});

console.log("Execution Digest:", result.payloadDigest);
```

---

## 🛡️ Input Validation & Defensive Error Handling

The prover validates all boundary inputs before performing any cryptographic or state-mutating work, and fails fast with descriptive errors rather than propagating malformed data downstream:

* **Configuration checks**: `agentId`, `accountAddress`, and `rpcEndpoint` are validated on initialization; empty or whitespace-only values are rejected.
* **Numeric boundaries**: `settlementThreshold` must be a non-negative `bigint` and `timeoutMs` must be a positive, finite number.
* **Receipt validation**: `X-Payment-Receipt` headers are checked for presence, expected encoding, and structural shape before signature verification.
* **Operation parameters**: `action` must be a non-empty string and `parameters` must be a plain object; unsupported actions raise a typed error instead of silently succeeding.

All validation errors are thrown synchronously from the public entry points, so callers can handle them without changing existing API signatures.

---

## 🧪 Testing

Run the included unit test suite:

```bash
npx ts-node test/engine.test.ts
```

All core state transitions and x402 payment handshakes are fully covered with deterministic assertions.

### Edge-case assertions

The suite also pins the fail-fast validation contract with `node:assert` boundary checks, so regressions in input handling surface immediately:

```typescript
import assert from "node:assert";
import { DepinBandwidthProver } from "../src";

// Empty / whitespace-only identifiers must be rejected on initialize()
assert.throws(
  () => new DepinBandwidthProver({ ...config, agentId: "   " }, key).initialize(),
  /agentId/
);

// settlementThreshold must be a non-negative bigint
assert.throws(
  () => new DepinBandwidthProver({ ...config, settlementThreshold: -1n }, key).initialize(),
  /settlementThreshold/
);

// parameters must be a plain object, not an array or null
assert.throws(
  () => engine.processOperation({ action: "agent_inference", parameters: [] as any }),
  /parameters/
);
```

---

## 📄 License

This project is licensed under the **MIT License** - see the [LICENSE](LICENSE) file for details. Built with ❤️ for the KiteAI Autonomous Economy.
