# blood-sizer

Zero-capability Blood `0.0.25` WebAssembly and native CLI engine for deterministic, overflow-safe integer GPU throughput, VRAM, and marketplace offer sizing.

- **`core/`:** `caps: []`, zero `unsafe`, zero `ffi`, zero `std.crypto`, zero ambient I/O.
- **`cli/`:** `caps: [.Stdio]` only. Compiled `wasm32-wasip1` releases import only `wasi_snapshot_preview1.fd_read`, `wasi_snapshot_preview1.fd_write`, and `wasi_snapshot_preview1.proc_exit`.
- **Pre-alpha notice:** Targets Blood `0.0.25` (pre-alpha). Do not treat Blood or its ownership checker as a production-certified assurance boundary.

## Why It Exists

Born out of a real December 30, 2026 GPU-rental sizing incident on `aplaceforagents.com` (where an LLM estimator returned `18` GPUs and `$12,096` for a job needing about `2` GPUs), `blood-sizer` moves all integer ceiling math, VRAM fitting, deadline checks, and offer selection out of model guesswork into a deterministic WASI sandbox.

## Improvement & Benchmark Summary (`v0.1.0` -> `v0.2.0`)

Measured on `linux-x64`, Node `v22.23.5`, `2,000` calls × `3` trials (median trial, `100` warmup). Full methodology and raw JSON live in [`bench/PUBLIC_BENCHMARKS.md`](bench/PUBLIC_BENCHMARKS.md).

| Metric | `v0.1.0` (Baseline, Blood `0.0.21`) | `v0.2.0` (Pass 1, Blood `0.0.25`) |
| --- | ---: | ---: |
| 120-vector conformance | `76 / 120` (`63.3%`) | **`120 / 120` (`100%`)** |
| Discrete-ceiling overpayment trap | Picks 4 GPUs (`9.12M` millicents, +21.6%) | **Picks 5 GPUs (`7.50M` millicents)** |
| Incomplete-batch guard | Silently mis-sizes | **Rejects (`incomplete_batch_spec`)** |
| Strict RFC 8259 / 7493 JSON | `16 / 20` | **`20 / 20`** |
| Multi-line JSONL streaming | `0 / 10` (`1` line emitted) | **`10 / 10` (`1,000 / 1,000` lines)** |
| Linear type-state & negative fixtures | None | **`4 / 4` rejected by compiler** |
| `.wasm` size (`wasm32-wasip1 --release`) | `105.90 KiB` | `162.34 KiB` |
| Isolated WASI (8 offers / 64 offers) | `4,013.5` / `4,031.5 calls/s` | `3,771.0` / `2,834.0 calls/s` |
| Batched JSONL WASI (8 / 64 offers, 1k lines) | N/A (1 line only) | `42,680.8` / `7,861.4 lines/s` |
| Native CLI (8 / 64 offers, 1k lines) | N/A (1 line only) | `40,310.4` / `9,625.0 lines/s` |

*(Pass 1 `v0.2.0` intentionally prioritizes correctness, linear type-state, true completion cost optimization, and strict RFC 8259 / 7493 JSON validation; the extra `Cursor` pre-pass and `Vec<str>` duplicate-key tracking trade throughput that Pass 2 will eliminate.)*

## Build, Test & Reproduce

```sh
blood check
blood test
python3 bench/verify_negative.py
blood build cli.main --release --target wasm32-wasip1 -o dist/blood-sizer.wasm
blood build cli.main --release -o dist/blood-sizer-native
node bench/run_bench.mjs --label v0.2.0 --wasm dist/blood-sizer.wasm --native dist/blood-sizer-native
```

## License

Dual-licensed under `MIT OR Apache-2.0`.
