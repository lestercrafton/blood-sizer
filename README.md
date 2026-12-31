# blood-sizer

Zero-capability Blood `0.0.25` WebAssembly and native CLI engine for deterministic, overflow-safe integer GPU throughput, VRAM, and marketplace offer sizing.

- **`core/`:** `caps: []`, zero `unsafe`, zero `ffi`, zero `std.crypto`, zero ambient I/O.
- **`cli/`:** `caps: [.Stdio]` only. Compiled `wasm32-wasip1` releases import only `wasi_snapshot_preview1.fd_read`, `wasi_snapshot_preview1.fd_write`, and `wasi_snapshot_preview1.proc_exit`.
- **Pre-alpha notice:** Targets Blood `0.0.25` (pre-alpha). Do not treat Blood or its ownership checker as a production-certified assurance boundary.

## Why It Exists

Born out of a real December 30, 2026 GPU-rental sizing incident on `aplaceforagents.com` (where an LLM estimator returned `18` GPUs and `$12,096` for a job needing about `2` GPUs), `blood-sizer` moves all integer ceiling math, VRAM fitting, deadline checks, and offer selection out of model guesswork into a deterministic WASI sandbox.

## 3-Generation Improvement & Benchmark Progression

Measured on `linux-x64`, Node `v22.23.5`, `2,000` calls × `3` trials (median trial, `100` warmup). Full methodology and raw JSON snapshots live in [`bench/PUBLIC_BENCHMARKS.md`](bench/PUBLIC_BENCHMARKS.md).

| Metric | `v0.1.0` (Baseline, `0.0.21`) | `v0.2.0` (Pass 1, `0.0.25`) | `v0.3.0` (Pass 2, `0.0.25`) |
| --- | ---: | ---: | ---: |
| 120-vector conformance | `76 / 120` (`63.3%`) | **`120 / 120` (`100%`)** | **`120 / 120` (`100%`)** |
| Discrete-ceiling trap (`73h / 24h`, `120 GB`) | `4` GPUs (`9.12M`, +21.6%) | **`5` GPUs (`7.50M`)** | **`5` GPUs (`7.50M`)** |
| Unit / Negative compiler tests | `5/5` / none | `16/16` / `4/4` | **`22/22` / `4/4`** |
| `.wasm` size (`wasm32-wasip1 --release`) | `105.90 KiB` | `162.34 KiB` | **`147.48 KiB`** |
| Isolated WASI (8 offers) | `4,013.5 calls/s` | `3,771.0 calls/s` | **`4,285.6 calls/s`** |
| Isolated WASI (64 offers) | `4,031.5 calls/s` | `2,834.0 calls/s` | **`3,749.9 calls/s` (`+32.3%` vs v0.2.0)** |
| Isolated WASI p50 (8 / 64 offers) | `0.060` / `0.070 ms` | `0.077` / `0.154 ms` | **`0.069` / `0.101 ms`** |
| Batched JSONL WASI (8 offers, 1k lines) | N/A (1 line only) | `42,680.8 lines/s` | **`132,393.6 lines/s` (`3.10x` vs v0.2.0)** |
| Batched JSONL WASI (64 offers, 1k lines) | N/A (1 line only) | `7,861.4 lines/s` | **`23,222.2 lines/s` (`2.95x` vs v0.2.0)** |
| Native CLI (8 / 64 offers, 1k lines) | N/A (1 line only) | `40,310.4` / `9,625.0 lines/s` | **`75,421.6` / `17,625.4 lines/s` (`1.87x` / `1.83x`)** |
| Peak process RSS | `58.62 MB` | `92.46 MB` | **`73.18 MB` (`-20.9%` vs v0.2.0)** |

### What Changed in Each Pass
- **Pass 1 (`v0.2.0`):** Compile-time linear `ValidatedWorkload`, true batch-completion cost ranking `(total_cost_millicents, hourly_cost_millicents, gpus, -vram_gb)` (eliminating the `+21.6%` discrete-ceiling overpayment trap), `incomplete_batch_spec` guard, `fleet_gpus` / `utilization_bps` / `wall_hours` telemetry, strict RFC 8259 / 7493 JSON validation (`\uXXXX` duplicate keys, unknown fields, lone UTF-16 surrogates), `ping` op, and multi-line JSONL streaming (`MAX_OFFERS = 256`).
- **Pass 2 (`v0.3.0`):** Single-pass `std.json.Cursor` parser with `u32` seen-key bitmasks (`key_eq` zero-copy fast path, `key_str` only when key bytes contain `\`), SIMD backslash/non-ASCII fast-skip guards, zero-allocation inline `OfferFold` streaming (no `Vec<str>` or `Vec<OfferSpec>`), direct `Bytes` JSON serializer (`output.push_u64`), and right-sized `4096`B stdin buffer.

## Build, Test & Reproduce

```sh
blood check
blood test
python3 bench/verify_negative.py
blood build cli.main --release --target wasm32-wasip1 -o dist/blood-sizer.wasm
blood build cli.main --release -o dist/blood-sizer-native
node bench/run_bench.mjs --label v0.3.0 --wasm dist/blood-sizer.wasm --native dist/blood-sizer-native
```

## License

Dual-licensed under `MIT OR Apache-2.0`.
