# Security Policy

## Scope & Pre-Alpha Boundary

`blood-sizer` targets Blood `0.0.25`, which is pre-alpha software. Do not treat Blood or its ownership checker as a production-certified assurance boundary.

- `core/` declares `caps: []` with zero `unsafe`, zero `ffi`, zero `std.crypto`, and zero ambient I/O.
- `cli/` declares `caps: [.Stdio]` only. Compiled `wasm32-wasip1` releases import only `wasi_snapshot_preview1.fd_read`, `wasi_snapshot_preview1.fd_write`, and `wasi_snapshot_preview1.proc_exit`.
- All arithmetic uses checked bounds (`MAX_ITEMS = 10,000,000`, `MAX_SEC_PER_ITEM = 86,400`, `MAX_HOURS = 50,000`, `MAX_VRAM_GB = 100,000`, `MAX_GPUS = 5,000`, `MAX_PRICE = 1,000,000,000`, `MAX_OFFERS = 256`) so intermediate `u64` products stay well below `u64::MAX`.

## Reporting a Vulnerability

Please open a private security advisory on GitHub Security Advisories for `lestercrafton/blood-sizer` with reproduction JSON input and expected vs observed output.
