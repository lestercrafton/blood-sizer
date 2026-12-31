#!/usr/bin/env node
// Generates the 120-vector deterministic conformance & benchmark corpus (bench/corpus.json).
// Zero external dependencies; completely reproducible.

import fs from "node:fs";
import path from "node:path";

const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), "corpus.json");

const vectors = [];
let nextId = 1;
const add = (category, name, raw, expect, opts = {}) => {
  vectors.push({
    id: nextId++,
    category,
    name,
    raw: typeof raw === "string" ? raw : JSON.stringify(raw),
    expect,
    ...(opts.jsonl ? { jsonl: true } : {}),
  });
};

// =========================================================================
// 1. Batch ceiling arithmetic (25 vectors)
// =========================================================================
const baseBatch = [
  ["film_500_72h", 500, 2400, 72, 16, [{ gpus: 4, vram_gb: 24, price_millicents: 45000 }, { gpus: 8, vram_gb: 80, price_millicents: 160000 }], { ok: true, gpus: 5, gpus_by_time: 5, total_work_hours: 333, has_offer: true, chosen_index: 1, reason_code: "fits_offer" }],
  ["council_audio_3000_168h", 3000, 360, 168, 12, [], { ok: true, gpus: 2, gpus_by_time: 2, total_work_hours: 300, has_offer: false, fallback_model: "RTX 4090", reason_code: "fallback_common_gpu" }],
  ["render_1200_72h", 1200, 180, 72, 16, [{ gpus: 2, vram_gb: 24, price_millicents: 30000 }], { ok: true, gpus: 1, gpus_by_time: 1, total_work_hours: 60, has_offer: true, chosen_index: 0 }],
  ["ocr_250k_24h", 250000, 2, 24, 12, [], { ok: true, gpus: 6, gpus_by_time: 6, total_work_hours: 138, has_offer: false, fallback_model: "RTX 4090" }],
  ["exact_1h_divisor", 1, 3600, 1, 0, [], { ok: true, gpus: 1, gpus_by_time: 1, total_work_hours: 1 }],
  ["exact_1h_plus_1s", 1, 3601, 1, 0, [], { ok: true, gpus: 2, gpus_by_time: 2, total_work_hours: 1 }],
  ["exact_24h_boundary", 24, 3600, 24, 0, [], { ok: true, gpus: 1, gpus_by_time: 1, total_work_hours: 24 }],
  ["just_over_24h_boundary", 24, 3601, 24, 0, [], { ok: true, gpus: 2, gpus_by_time: 2, total_work_hours: 24 }],
  ["single_second_job", 1, 1, 1, 0, [], { ok: true, gpus: 1, gpus_by_time: 1, total_work_hours: 0 }],
  ["exact_5000_gpu_cap", 5000, 3600, 1, 0, [], { ok: true, gpus: 5000, gpus_by_time: 5000, total_work_hours: 5000 }],
  ["over_5000_gpu_cap_5001", 5001, 3600, 1, 0, [], { ok: false, status: "invalid", reason_code: "exceeds_max_gpus" }],
  ["large_10m_items_1s", 10000000, 1, 24, 0, [], { ok: true, gpus: 116, gpus_by_time: 116, total_work_hours: 2777 }],
  ["large_10m_items_2s_48h", 10000000, 2, 48, 0, [], { ok: true, gpus: 116, gpus_by_time: 116, total_work_hours: 5555 }],
  ["max_sec_per_item_86400", 10, 86400, 24, 0, [], { ok: true, gpus: 10, gpus_by_time: 10, total_work_hours: 240 }],
  ["max_hours_50000", 1000, 3600, 50000, 0, [], { ok: true, gpus: 1, gpus_by_time: 1, total_work_hours: 1000 }],
  ["clips_1000_600s_12h", 1000, 600, 12, 16, [], { ok: true, gpus: 14, gpus_by_time: 14, total_work_hours: 166 }],
  ["transcode_50_2400s_10h", 50, 2400, 10, 16, [], { ok: true, gpus: 4, gpus_by_time: 4, total_work_hours: 33 }],
  ["exact_3600_seconds_100_items", 100, 36, 1, 8, [], { ok: true, gpus: 1, gpus_by_time: 1, total_work_hours: 1 }],
  ["3601_seconds_split", 100, 37, 1, 8, [], { ok: true, gpus: 2, gpus_by_time: 2, total_work_hours: 1 }],
  ["batch_48h_weekend", 120, 3600, 48, 12, [], { ok: true, gpus: 3, gpus_by_time: 3, total_work_hours: 120 }],
  ["batch_12h_overnight", 60, 1800, 12, 16, [], { ok: true, gpus: 3, gpus_by_time: 3, total_work_hours: 30 }],
  ["batch_720h_month", 7200, 3600, 720, 24, [], { ok: true, gpus: 10, gpus_by_time: 10, total_work_hours: 7200 }],
  ["batch_1000_items_10s_1h", 1000, 10, 1, 8, [], { ok: true, gpus: 3, gpus_by_time: 3, total_work_hours: 2 }],
  ["batch_360_items_10s_1h_exact", 360, 10, 1, 8, [], { ok: true, gpus: 1, gpus_by_time: 1, total_work_hours: 1 }],
  ["batch_large_product_no_overflow", 10000000, 86400, 50000, 0, [], { ok: true, gpus: 4800, gpus_by_time: 4800, total_work_hours: 240000000 }],
];
for (const [name, items, sec, hrs, vram, offers, exp] of baseBatch) {
  add("batch_ceiling", name, { op: "size_workload", items, sec_per_item: sec, available_hours: hrs, needed_vram_gb: vram, offers }, exp);
}

// =========================================================================
// 2. Model VRAM sizing (20 vectors)
// =========================================================================
const vramCases = [
  ["7b_quant_empty", 8, 0, [], { ok: true, gpus: 1, gpus_by_vram: 1, fallback_model: "RTX 4090" }],
  ["7b_fp16_empty", 16, 0, [], { ok: true, gpus: 1, gpus_by_vram: 1, fallback_model: "RTX 4090" }],
  ["24gb_exact_4090", 24, 0, [], { ok: true, gpus: 1, gpus_by_vram: 1, fallback_model: "RTX 4090" }],
  ["25gb_bumps_to_a100", 25, 0, [], { ok: true, gpus: 1, gpus_by_vram: 1, fallback_model: "A100" }],
  ["26b_fp16_empty", 58, 0, [], { ok: true, gpus: 1, gpus_by_vram: 1, fallback_model: "A100" }],
  ["70b_quant_empty", 63, 0, [], { ok: true, gpus: 1, gpus_by_vram: 1, fallback_model: "A100" }],
  ["70b_exact_80gb", 80, 0, [], { ok: true, gpus: 1, gpus_by_vram: 1, fallback_model: "A100" }],
  ["70b_81gb_two_a100", 81, 0, [], { ok: true, gpus: 2, gpus_by_vram: 2, fallback_model: "A100" }],
  ["70b_fp16_154gb_offers", 154, 24, [{ gpus: 4, vram_gb: 24, price_millicents: 45000 }, { gpus: 8, vram_gb: 80, price_millicents: 160000 }], { ok: true, gpus: 2, gpus_by_vram: 2, has_offer: true, chosen_index: 1 }],
  ["70b_lora_175gb", 175, 0, [], { ok: true, gpus: 3, gpus_by_vram: 3, fallback_model: "A100" }],
  ["405b_quant_365gb", 365, 0, [], { ok: true, gpus: 5, gpus_by_vram: 5, fallback_model: "A100" }],
  ["405b_fp16_891gb", 891, 0, [], { ok: true, gpus: 12, gpus_by_vram: 12, fallback_model: "A100" }],
  ["405b_b200_192gb_offer", 891, 0, [{ gpus: 8, vram_gb: 192, price_millicents: 350000 }], { ok: true, gpus: 5, gpus_by_vram: 5, has_offer: true, chosen_index: 0 }],
  ["405b_b300_288gb_offer", 891, 0, [{ gpus: 8, vram_gb: 288, price_millicents: 420000 }], { ok: true, gpus: 4, gpus_by_vram: 4, has_offer: true, chosen_index: 0 }],
  ["1gb_min_vram", 1, 0, [], { ok: true, gpus: 1, gpus_by_vram: 1, fallback_model: "RTX 4090" }],
  ["2400gb_max_a100_30", 2400, 0, [], { ok: true, gpus: 30, gpus_by_vram: 30, fallback_model: "A100" }],
  ["100k_gb_a100_1250", 100000, 0, [], { ok: true, gpus: 1250, gpus_by_vram: 1250, fallback_model: "A100" }],
  ["vram_h200_141gb_single", 140, 0, [{ gpus: 2, vram_gb: 141, price_millicents: 290000 }], { ok: true, gpus: 1, gpus_by_vram: 1, has_offer: true, chosen_index: 0 }],
  ["vram_mi300x_192gb", 384, 0, [{ gpus: 4, vram_gb: 192, price_millicents: 250000 }], { ok: true, gpus: 2, gpus_by_vram: 2, has_offer: true, chosen_index: 0 }],
  ["vram_combined_with_batch", 160, 10, [{ gpus: 8, vram_gb: 80, price_millicents: 160000 }], { ok: true, gpus: 4, gpus_by_time: 4, gpus_by_vram: 2, has_offer: true, chosen_index: 0 }],
];
for (const [name, vram, hrs, offers, exp] of vramCases) {
  const isCombo = name === "vram_combined_with_batch";
  add("model_vram", name, { op: "size_workload", items: isCombo ? 40 : 0, sec_per_item: isCombo ? 3600 : 0, available_hours: hrs, needed_vram_gb: vram, offers }, exp);
}

// =========================================================================
// 3. Marketplace offer optimization & discrete-ceiling cost traps (25 vectors)
// =========================================================================
// Primary discrete-ceiling overpayment trap (21.6% overpayment in v0.1.0!)
add("offer_optimization", "discrete_ceiling_trap_21_6_pct", {
  op: "size_workload", items: 73, sec_per_item: 3600, available_hours: 24, needed_vram_gb: 120,
  offers: [
    { gpus: 8, vram_gb: 24, price_millicents: 100000 },
    { gpus: 8, vram_gb: 80, price_millicents: 120000 },
  ],
}, { ok: true, gpus: 5, has_offer: true, chosen_index: 0, wall_hours: 15, total_cost_millicents: 7500000, reason_code: "fits_offer" });

// Second discrete-ceiling trap: 10h batch where 4x fast-pack beats 3x slower ceiling
add("offer_optimization", "discrete_ceiling_trap_2", {
  op: "size_workload", items: 10, sec_per_item: 3600, available_hours: 4, needed_vram_gb: 96,
  offers: [
    { gpus: 4, vram_gb: 24, price_millicents: 100000 }, // need 4, ceil(10/4)=3h, total=1,200,000
    { gpus: 4, vram_gb: 48, price_millicents: 130000 }, // need 3, ceil(10/3)=4h, total=1,560,000
  ],
}, { ok: true, gpus: 4, has_offer: true, chosen_index: 0, wall_hours: 3, total_cost_millicents: 1200000 });

// Third discrete-ceiling trap: reverse index order
add("offer_optimization", "discrete_ceiling_trap_reverse", {
  op: "size_workload", items: 73, sec_per_item: 3600, available_hours: 24, needed_vram_gb: 120,
  offers: [
    { gpus: 8, vram_gb: 80, price_millicents: 120000 },
    { gpus: 8, vram_gb: 24, price_millicents: 100000 },
  ],
}, { ok: true, gpus: 5, has_offer: true, chosen_index: 1, wall_hours: 15, total_cost_millicents: 7500000 });

// Tie-break: equal total cost -> lower hourly cost
add("offer_optimization", "tiebreak_equal_total_prefer_lower_hourly", {
  op: "size_workload", items: 12, sec_per_item: 3600, available_hours: 12, needed_vram_gb: 80,
  offers: [
    { gpus: 4, vram_gb: 24, price_millicents: 100000 }, // need 4, ceil(12/4)=3h, hourly=400k, total=1.2M
    { gpus: 4, vram_gb: 80, price_millicents: 100000 }, // need 1, ceil(12/1)=12h, hourly=100k, total=1.2M
  ],
}, { ok: true, gpus: 1, has_offer: true, chosen_index: 1, total_cost_millicents: 1200000 });

// Tie-break: equal total cost & equal hourly -> fewest GPUs
add("offer_optimization", "tiebreak_prefer_fewest_gpus", {
  op: "size_workload", items: 0, sec_per_item: 0, available_hours: 10, needed_vram_gb: 80,
  offers: [
    { gpus: 8, vram_gb: 40, price_millicents: 50000 }, // need 2, hourly=100k, total=1M
    { gpus: 4, vram_gb: 80, price_millicents: 100000 }, // need 1, hourly=100k, total=1M
  ],
}, { ok: true, gpus: 1, has_offer: true, chosen_index: 1, total_cost_millicents: 1000000 });

// Tie-break: equal total, hourly, and GPUs -> highest VRAM per GPU
add("offer_optimization", "tiebreak_prefer_highest_vram", {
  op: "size_workload", items: 0, sec_per_item: 0, available_hours: 10, needed_vram_gb: 80,
  offers: [
    { gpus: 4, vram_gb: 80, price_millicents: 100000 },
    { gpus: 4, vram_gb: 141, price_millicents: 100000 },
  ],
}, { ok: true, gpus: 1, has_offer: true, chosen_index: 1, per_gpu_vram_gb: 141 });

// Zero VRAM in offer defaults to 24 GB
add("offer_optimization", "default_zero_vram_to_24gb", {
  op: "size_workload", items: 0, sec_per_item: 0, available_hours: 4, needed_vram_gb: 48,
  offers: [{ gpus: 2, vram_gb: 0, price_millicents: 50000 }],
}, { ok: true, gpus: 2, has_offer: true, chosen_index: 0, per_gpu_vram_gb: 24 });

// Skip invalid offers (0 gpus, >5000 gpus, >1e9 price)
add("offer_optimization", "skip_invalid_offers", {
  op: "size_workload", items: 0, sec_per_item: 0, available_hours: 1, needed_vram_gb: 24,
  offers: [
    { gpus: 0, vram_gb: 80, price_millicents: 1000 },
    { gpus: 5001, vram_gb: 80, price_millicents: 1000 },
    { gpus: 4, vram_gb: 80, price_millicents: 1000000001 },
    { gpus: 2, vram_gb: 24, price_millicents: 45000 },
  ],
}, { ok: true, gpus: 1, has_offer: true, chosen_index: 3, fleet_gpus: 2 });

// No single offer fits -> fleet_gpus sum of valid offers
add("offer_optimization", "no_single_offer_fits_fleet_sum", {
  op: "size_workload", items: 1200, sec_per_item: 3600, available_hours: 72, needed_vram_gb: 16,
  offers: [
    { gpus: 4, vram_gb: 24, price_millicents: 45000 },
    { gpus: 8, vram_gb: 80, price_millicents: 160000 },
  ],
}, { ok: true, has_offer: false, gpus: 17, reason_code: "no_single_offer_fits", fleet_gpus: 12 });

// Zero-price free/community offer wins
add("offer_optimization", "free_offer_price_zero", {
  op: "size_workload", items: 10, sec_per_item: 3600, available_hours: 10, needed_vram_gb: 24,
  offers: [
    { gpus: 4, vram_gb: 80, price_millicents: 100000 },
    { gpus: 2, vram_gb: 24, price_millicents: 0 },
  ],
}, { ok: true, has_offer: true, chosen_index: 1, total_cost_millicents: 0 });

// Add 15 more deterministic offer selection vectors (total 25)
for (let k = 0; k < 15; k++) {
  const hrs = 6 + (k * 3);
  const items = 20 + k * 7;
  const offers = [
    { gpus: 2 + (k % 6), vram_gb: 24, price_millicents: 40000 + k * 1500 },
    { gpus: 4 + (k % 4), vram_gb: 48, price_millicents: 75000 + k * 2000 },
    { gpus: 8, vram_gb: 80, price_millicents: 140000 + k * 1000 },
    { gpus: 8, vram_gb: 141, price_millicents: 260000 - k * 3000 },
  ];
  const vram = 24 + (k % 5) * 40;
  const workSec = items * 1800;
  const byTime = Math.ceil(workSec / (hrs * 3600));
  let best = null;
  let fleet = 0;
  offers.forEach((o, idx) => {
    fleet += o.gpus;
    const byV = Math.ceil(vram / o.vram_gb);
    const need = Math.max(1, byTime, byV);
    if (need > o.gpus) return;
    const wall = Math.ceil(workSec / (need * 3600));
    const hourly = need * o.price_millicents;
    const total = hourly * wall;
    const cand = { idx, need, wall, hourly, total, vram: o.vram_gb };
    if (!best || cand.total < best.total || (cand.total === best.total && (cand.hourly < best.hourly || (cand.hourly === best.hourly && (cand.need < best.need || (cand.need === best.need && cand.vram > best.vram)))))) {
      best = cand;
    }
  });
  add("offer_optimization", `synthetic_mix_${k + 1}`, { op: "size_workload", items, sec_per_item: 1800, available_hours: hrs, needed_vram_gb: vram, offers }, best ? { ok: true, has_offer: true, chosen_index: best.idx, gpus: best.need, total_cost_millicents: best.total, fleet_gpus: fleet } : { ok: true, has_offer: false, fleet_gpus: fleet });
}

// =========================================================================
// 4. Incomplete-batch & boundary validation (20 vectors)
// =========================================================================
const invalidCases = [
  ["empty_workload", { op: "size_workload", items: 0, sec_per_item: 0, available_hours: 0, needed_vram_gb: 0, offers: [] }, "empty_workload"],
  ["missing_hours", { op: "size_workload", items: 10, sec_per_item: 3600, available_hours: 0, needed_vram_gb: 0, offers: [] }, "missing_hours"],
  ["bad_op", { op: "wrong", items: 1, sec_per_item: 60, available_hours: 1, offers: [] }, "bad_op"],
  ["incomplete_items_only_with_vram", { op: "size_workload", items: 500, sec_per_item: 0, available_hours: 24, needed_vram_gb: 24, offers: [] }, "incomplete_batch_spec"],
  ["incomplete_sec_only_with_vram", { op: "size_workload", items: 0, sec_per_item: 3600, available_hours: 24, needed_vram_gb: 24, offers: [] }, "incomplete_batch_spec"],
  ["incomplete_items_only_no_vram", { op: "size_workload", items: 50, sec_per_item: 0, available_hours: 24, needed_vram_gb: 0, offers: [] }, "incomplete_batch_spec"],
  ["incomplete_sec_only_no_vram", { op: "size_workload", items: 0, sec_per_item: 60, available_hours: 24, needed_vram_gb: 0, offers: [] }, "incomplete_batch_spec"],
  ["items_over_max", { op: "size_workload", items: 10000001, sec_per_item: 1, available_hours: 100, offers: [] }, "items_out_of_range"],
  ["sec_over_max", { op: "size_workload", items: 1, sec_per_item: 86401, available_hours: 100, offers: [] }, "sec_per_item_out_of_range"],
  ["hours_over_max", { op: "size_workload", items: 1, sec_per_item: 60, available_hours: 50001, offers: [] }, "hours_out_of_range"],
  ["vram_over_max", { op: "size_workload", needed_vram_gb: 100001, offers: [] }, "vram_out_of_range"],
  ["batch_exceeds_5000_gpus", { op: "size_workload", items: 500000, sec_per_item: 3600, available_hours: 1, offers: [] }, "exceeds_max_gpus"],
  ["negative_items", '{"op":"size_workload","items":-5,"sec_per_item":10,"available_hours":1,"offers":[]}', null],
  ["negative_vram", '{"op":"size_workload","needed_vram_gb":-24,"offers":[]}', null],
  ["float_items", '{"op":"size_workload","items":1.5,"sec_per_item":10,"available_hours":1,"offers":[]}', null],
  ["too_many_offers_257", { op: "size_workload", needed_vram_gb: 24, offers: Array.from({ length: 257 }, () => ({ gpus: 1, vram_gb: 24, price_millicents: 1000 })) }, "too_many_offers"],
  ["empty_input_string", "", "empty_input"],
  ["whitespace_only", "   \r\n", "empty_input"],
];
for (const [name, payload, reason] of invalidCases) {
  add("validation", name, payload, reason ? { ok: false, status: "invalid", reason_code: reason } : { ok: false, status: "invalid" });
}
// 2 valid ping / offer-count checks inside validation bucket (total 20)
add("validation", "ping_op", { op: "ping" }, { ok: true, status: "ok", reason_code: "pong" });
add("validation", "batch_max_price_exact", { op: "size_workload", needed_vram_gb: 24, offers: [{ gpus: 1, vram_gb: 24, price_millicents: 1000000000 }] }, { ok: true, has_offer: true, chosen_index: 0 });

// =========================================================================
// 5. Strict RFC 8259 / RFC 7493 JSON & CWE-436 smuggling (20 vectors)
// =========================================================================
const strictCases = [
  ["dup_key_plain", '{"op":"size_workload","needed_vram_gb":24,"needed_vram_gb":240,"offers":[]}'],
  ["dup_key_unicode_escape_cwe436", '{"op":"size_workload","needed_vram_gb":24,"\\u006eeeded_vram_gb":240,"offers":[]}'],
  ["dup_op_unicode_escape", '{"op":"size_workload","\\u006fp":"wrong","needed_vram_gb":24,"offers":[]}'],
  ["dup_key_in_offer", '{"op":"size_workload","needed_vram_gb":24,"offers":[{"gpus":4,"vram_gb":24,"price_millicents":1000,"price_millicents":999999}]}'],
  ["dup_key_in_offer_unicode", '{"op":"size_workload","needed_vram_gb":24,"offers":[{"gpus":4,"\\u0067pus":1,"vram_gb":24,"price_millicents":1000}]}'],
  ["unknown_root_field_typo_hours", '{"op":"size_workload","items":10,"sec_per_item":3600,"hours":5,"available_hours":5,"offers":[]}'],
  ["unknown_root_field_extra", '{"op":"size_workload","needed_vram_gb":24,"extra":true,"offers":[]}'],
  ["unknown_offer_field", '{"op":"size_workload","needed_vram_gb":24,"offers":[{"gpus":2,"vram_gb":24,"price_millicents":1000,"region":"us-east"}]}'],
  ["lone_high_surrogate", '{"op":"size_workload\\uD800","needed_vram_gb":24,"offers":[]}'],
  ["lone_low_surrogate", '{"op":"size_workload\\uDC00","needed_vram_gb":24,"offers":[]}'],
  ["unpaired_high_then_non_low", '{"op":"size_workload\\uD800\\u0041","needed_vram_gb":24,"offers":[]}'],
  ["truncated_unicode_escape", '{"op":"size_\\u00","needed_vram_gb":24,"offers":[]}'],
  ["trailing_garbage", '{"op":"size_workload","needed_vram_gb":24,"offers":[]} trailing'],
  ["nan_number", '{"op":"size_workload","needed_vram_gb":NaN,"offers":[]}'],
  ["infinity_number", '{"op":"size_workload","needed_vram_gb":Infinity,"offers":[]}'],
  ["root_array", '[{"op":"size_workload","needed_vram_gb":24,"offers":[]}]'],
  ["root_number", '42'],
  ["malformed_brace", '{"op":"size_workload"'],
  ["oversized_input_70kb", `{"op":"size_workload","needed_vram_gb":24,"offers":[${Array.from({ length: 1400 }, () => '{"gpus":1,"vram_gb":24,"price_millicents":1000}').join(",")}]}`],
  ["deep_nested_extra", '{"op":"size_workload","needed_vram_gb":24,"offers":[],"x":' + "[".repeat(40) + "0" + "]".repeat(40) + "}"],
];
for (const [name, raw] of strictCases) {
  add("strict_json", name, raw, { ok: false, status: "invalid" });
}

// =========================================================================
// 6. Multi-line JSONL batch streaming (10 vectors)
// =========================================================================
const lineOk = '{"op":"size_workload","needed_vram_gb":24,"offers":[]}';
const line80 = '{"op":"size_workload","needed_vram_gb":154,"offers":[]}';
const lineBad = '{bad json';
const lineHuge = `{"op":"size_workload","needed_vram_gb":24,"pad":"${"a".repeat(70000)}"}`;
const jsonlCases = [
  ["two_valid_lines", `${lineOk}\n${line80}\n`, [{ ok: true, gpus: 1 }, { ok: true, gpus: 2 }]],
  ["three_valid_no_trailing_nl", `${lineOk}\n${line80}\n${lineOk}`, [{ ok: true, gpus: 1 }, { ok: true, gpus: 2 }, { ok: true, gpus: 1 }]],
  ["bad_line_then_valid", `${lineBad}\n${line80}\n`, [{ ok: false }, { ok: true, gpus: 2 }]],
  ["valid_then_bad_then_valid", `${lineOk}\n${lineBad}\n${line80}\n`, [{ ok: true, gpus: 1 }, { ok: false }, { ok: true, gpus: 2 }]],
  ["oversized_line_then_valid", `${lineHuge}\n${line80}\n`, [{ ok: false, reason_code: "input_too_large" }, { ok: true, gpus: 2 }]],
  ["crlf_line_endings", `${lineOk}\r\n${line80}\r\n`, [{ ok: true, gpus: 1 }, { ok: true, gpus: 2 }]],
  ["ping_then_size", `{"op":"ping"}\n${lineOk}\n`, [{ ok: true, reason_code: "pong" }, { ok: true, gpus: 1 }]],
  ["five_line_mixed", `${lineOk}\n${lineBad}\n${line80}\n{"op":"wrong"}\n${lineOk}\n`, [{ ok: true, gpus: 1 }, { ok: false }, { ok: true, gpus: 2 }, { ok: false }, { ok: true, gpus: 1 }]],
  ["incomplete_batch_then_valid", `{"op":"size_workload","items":10,"needed_vram_gb":24,"offers":[]}\n${lineOk}\n`, [{ ok: false, reason_code: "incomplete_batch_spec" }, { ok: true, gpus: 1 }]],
  ["dup_key_then_valid", `{"op":"size_workload","needed_vram_gb":24,"\\u006eeeded_vram_gb":240,"offers":[]}\n${line80}\n`, [{ ok: false }, { ok: true, gpus: 2 }]],
];
for (const [name, raw, expectLines] of jsonlCases) {
  add("jsonl_stream", name, raw, { lines: expectLines }, { jsonl: true });
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ version: 1, total_vectors: vectors.length, vectors }, null, 2) + "\n");
const counts = {};
for (const v of vectors) counts[v.category] = (counts[v.category] || 0) + 1;
console.log(`Wrote ${vectors.length} vectors to ${OUT}:`, counts);
