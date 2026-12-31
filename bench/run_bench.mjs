#!/usr/bin/env node
// Reproducible conformance & performance benchmark for blood-sizer WASM and native CLI.
// Usage:
//   node bench/run_bench.mjs --label v0.1.0 --wasm <path> [--native <path>] [--out <json>] [--calls 2000] [--warmup 100] [--trials 3]

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { performance } from "node:perf_hooks";

const HERE = path.dirname(new URL(import.meta.url).pathname);
const CORPUS_PATH = path.join(HERE, "corpus.json");

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--")) {
      const k = argv[i].slice(2);
      const v = argv[i + 1];
      if (v !== undefined && !v.startsWith("--")) {
        out[k] = v;
        i++;
      } else {
        out[k] = true;
      }
    }
  }
  return out;
}

const textEnc = new TextEncoder();
const textDec = new TextDecoder();

function runWasiRaw(module, inputBytes, maxOut = 1024 * 1024) {
  let memory = null;
  let readPos = 0;
  const outChunks = [];
  let outLen = 0;
  let exitCode = 0;
  const view = () => new DataView(memory.buffer);
  const u8 = () => new Uint8Array(memory.buffer);

  const wasi = {
    fd_read(fd, iovsPtr, iovsLen, nreadPtr) {
      if (fd !== 0) return 8;
      let total = 0;
      const dv = view();
      const buf = u8();
      for (let i = 0; i < iovsLen && readPos < inputBytes.length; i++) {
        const ptr = dv.getUint32(iovsPtr + i * 8, true);
        const len = dv.getUint32(iovsPtr + i * 8 + 4, true);
        const n = Math.min(len, inputBytes.length - readPos);
        buf.set(inputBytes.subarray(readPos, readPos + n), ptr);
        readPos += n;
        total += n;
      }
      dv.setUint32(nreadPtr, total, true);
      return 0;
    },
    fd_write(fd, iovsPtr, iovsLen, nwrittenPtr) {
      if (fd !== 1 && fd !== 2) return 8;
      let total = 0;
      const dv = view();
      const buf = u8();
      for (let i = 0; i < iovsLen; i++) {
        const ptr = dv.getUint32(iovsPtr + i * 8, true);
        const len = dv.getUint32(iovsPtr + i * 8 + 4, true);
        if (fd === 1 && len > 0) {
          if (outLen + len > maxOut) return 28;
          outChunks.push(buf.slice(ptr, ptr + len));
          outLen += len;
        }
        total += len;
      }
      dv.setUint32(nwrittenPtr, total, true);
      return 0;
    },
    proc_exit(code) {
      exitCode = code | 0;
      throw { __wasi_exit: true };
    },
  };

  const inst = new WebAssembly.Instance(module, { wasi_snapshot_preview1: wasi });
  memory = inst.exports.memory;
  try {
    inst.exports._start();
  } catch (e) {
    if (!e?.__wasi_exit) throw e;
  }
  const merged = new Uint8Array(outLen);
  let off = 0;
  for (const ch of outChunks) {
    merged.set(ch, off);
    off += ch.length;
  }
  return { exitCode, stdout: textDec.decode(merged) };
}

function matches(actual, expected) {
  if (!actual || typeof actual !== "object") return false;
  for (const [k, v] of Object.entries(expected)) {
    if (actual[k] !== v) return false;
  }
  return true;
}

function makeOffers(count) {
  const offers = [];
  for (let i = 0; i < count; i++) {
    const vram = [24, 48, 80, 141, 192, 288][i % 6];
    const gpus = 2 + (i % 8);
    const price = 35000 + ((i * 17321) % 350000);
    offers.push({ gpus, vram_gb: vram, price_millicents: price });
  }
  return offers;
}

function median(arr) {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

function benchIsolated(mod, payloadBytes, calls, warmup, trials) {
  for (let i = 0; i < warmup; i++) runWasiRaw(mod, payloadBytes);
  const trialStats = [];
  for (let t = 0; t < trials; t++) {
    const lats = new Array(calls);
    const t0 = performance.now();
    for (let i = 0; i < calls; i++) {
      const s = performance.now();
      runWasiRaw(mod, payloadBytes);
      lats[i] = performance.now() - s;
    }
    const totalMs = performance.now() - t0;
    lats.sort((a, b) => a - b);
    const pct = (p) => Number(lats[Math.min(lats.length - 1, Math.floor(lats.length * p))].toFixed(4));
    trialStats.push({
      total_ms: Number(totalMs.toFixed(2)),
      calls_per_sec: Number(((calls / totalMs) * 1000).toFixed(1)),
      p50_ms: pct(0.5),
      p95_ms: pct(0.95),
      p99_ms: pct(0.99),
      min_ms: pct(0),
      max_ms: pct(1),
    });
  }
  trialStats.sort((a, b) => a.calls_per_sec - b.calls_per_sec);
  return trialStats[Math.floor(trialStats.length / 2)];
}

function benchJsonlStream(mod, lineBytes, count, trials) {
  const sep = textEnc.encode("\n");
  const totalBytes = (lineBytes.length + 1) * count;
  const buf = new Uint8Array(totalBytes);
  for (let i = 0; i < count; i++) {
    const base = i * (lineBytes.length + 1);
    buf.set(lineBytes, base);
    buf.set(sep, base + lineBytes.length);
  }
  // warmup
  runWasiRaw(mod, buf, Math.max(1024 * 1024, count * 1024));
  const cps = [];
  const tms = [];
  for (let t = 0; t < trials; t++) {
    const t0 = performance.now();
    const res = runWasiRaw(mod, buf, Math.max(1024 * 1024, count * 1024));
    const dt = performance.now() - t0;
    const lines = res.stdout.trim().split("\n").filter(Boolean).length;
    tms.push(dt);
    cps.push((lines / dt) * 1000);
  }
  return {
    lines_requested: count,
    lines_emitted: runWasiRaw(mod, buf, Math.max(1024 * 1024, count * 1024)).stdout.trim().split("\n").filter(Boolean).length,
    total_ms: Number(median(tms).toFixed(2)),
    lines_per_sec: Number(median(cps).toFixed(1)),
  };
}

function benchNative(nativePath, lineStr, count, trials) {
  const input = (lineStr + "\n").repeat(count);
  spawnSync(nativePath, [], { input, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const tms = [];
  const cps = [];
  let emitted = 0;
  for (let t = 0; t < trials; t++) {
    const t0 = performance.now();
    const r = spawnSync(nativePath, [], { input, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    const dt = performance.now() - t0;
    emitted = (r.stdout || "").trim().split("\n").filter(Boolean).length;
    tms.push(dt);
    cps.push((emitted / dt) * 1000);
  }
  return {
    lines_requested: count,
    lines_emitted: emitted,
    total_ms: Number(median(tms).toFixed(2)),
    lines_per_sec: Number(median(cps).toFixed(1)),
  };
}

const args = parseArgs(process.argv.slice(2));
const label = args.label || "unknown";
const wasmPath = args.wasm;
if (!wasmPath) {
  console.error("error: --wasm <path> required");
  process.exit(2);
}
const calls = Number(args.calls || 2000);
const warmup = Number(args.warmup || 100);
const trials = Number(args.trials || 3);

const wasmBytes = fs.readFileSync(wasmPath);
const wasmSha256 = crypto.createHash("sha256").update(wasmBytes).digest("hex");
const mod = new WebAssembly.Module(wasmBytes);
const imports = WebAssembly.Module.imports(mod).map((i) => `${i.module}.${i.name}`);

const corpus = JSON.parse(fs.readFileSync(CORPUS_PATH, "utf8"));
const byCategory = {};
const failures = [];
let totalPass = 0;

for (const v of corpus.vectors) {
  if (!byCategory[v.category]) byCategory[v.category] = { pass: 0, total: 0 };
  byCategory[v.category].total++;
  const res = runWasiRaw(mod, textEnc.encode(v.raw), 2 * 1024 * 1024);
  let ok = false;
  if (v.jsonl) {
    const lines = res.stdout.trim().split("\n").filter(Boolean);
    if (lines.length === v.expect.lines.length) {
      ok = v.expect.lines.every((exp, i) => {
        try {
          return matches(JSON.parse(lines[i]), exp);
        } catch {
          return false;
        }
      });
    }
  } else {
    try {
      const firstLine = res.stdout.trim().split("\n")[0] || "";
      ok = matches(JSON.parse(firstLine), v.expect);
    } catch {
      ok = false;
    }
  }
  if (ok) {
    byCategory[v.category].pass++;
    totalPass++;
  } else {
    failures.push({ id: v.id, category: v.category, name: v.name, got: res.stdout.trim().slice(0, 180) });
  }
}

const p8Str = JSON.stringify({ op: "size_workload", items: 500, sec_per_item: 2400, available_hours: 72, needed_vram_gb: 120, offers: makeOffers(8) });
const p32Str = JSON.stringify({ op: "size_workload", items: 500, sec_per_item: 2400, available_hours: 72, needed_vram_gb: 120, offers: makeOffers(32) });
const p64Str = JSON.stringify({ op: "size_workload", items: 500, sec_per_item: 2400, available_hours: 72, needed_vram_gb: 120, offers: makeOffers(64) });

const isolated = {
  offers_8: benchIsolated(mod, textEnc.encode(p8Str), calls, warmup, trials),
  offers_32: benchIsolated(mod, textEnc.encode(p32Str), calls, warmup, trials),
  offers_64: benchIsolated(mod, textEnc.encode(p64Str), calls, warmup, trials),
};

const jsonlStream = {
  offers_8_1000lines: benchJsonlStream(mod, textEnc.encode(p8Str), 1000, trials),
  offers_64_1000lines: benchJsonlStream(mod, textEnc.encode(p64Str), 1000, trials),
};

const native = args.native
  ? {
      offers_8_1000lines: benchNative(args.native, p8Str, 1000, trials),
      offers_64_1000lines: benchNative(args.native, p64Str, 1000, trials),
    }
  : null;

const rssMb = Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(2));
const report = {
  label,
  wasm_bytes: wasmBytes.length,
  wasm_kib: Number((wasmBytes.length / 1024).toFixed(2)),
  wasm_sha256: wasmSha256,
  wasi_imports: imports,
  conformance: {
    passed: totalPass,
    total: corpus.vectors.length,
    by_category: byCategory,
    failure_count: failures.length,
    sample_failures: failures.slice(0, 12),
  },
  calls_per_trial: calls,
  warmup,
  trials,
  isolated_wasi: isolated,
  batched_jsonl_wasi: jsonlStream,
  native_cli: native,
  rss_mb: rssMb,
  node_version: process.version,
  platform: `${process.platform}-${process.arch}`,
  timestamp: new Date().toISOString(),
};

if (args.out) {
  fs.mkdirSync(path.dirname(args.out), { recursive: true });
  fs.writeFileSync(args.out, JSON.stringify(report, null, 2) + "\n");
}
console.log(JSON.stringify(report, null, 2));
