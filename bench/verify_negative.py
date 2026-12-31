#!/usr/bin/env python3
"""Verify every negative compiler fixture fails closed under Blood 0.0.25."""
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BLOOD = os.environ.get("BLOOD_BIN", str(Path.home() / ".blood" / "toolchains" / "0.0.25" / "blood"))
ENV = {**os.environ, "BLOOD_OFFLINE": "1", "BLOOD_TOOLCHAIN_AUTO": "0"}

CASES = [
    ("linear_not_consumed", "package", "linear"),
    ("use_after_move", "package", "move"),
    ("core_fs_denied", "package", "Fs"),
    ("core_net_denied", "package", "Net"),
]

# Ensure single-file fixtures also have package.blood manifests
for name in ("linear_not_consumed", "use_after_move"):
    pkg = ROOT / "negative" / name / "package.blood"
    if not pkg.exists():
        pkg.write_text(f'Package {{\n    name: "{name}"\n    version: "0.1.0"\n    caps: []\n    toolchain: "0.0.25"\n}}\n')

passed = 0
for name, _kind, hint in CASES:
    d = ROOT / "negative" / name
    proc = subprocess.run([BLOOD, "check"], cwd=d, env=ENV, capture_output=True, text=True)
    combined = (proc.stdout + "\n" + proc.stderr).strip()
    ok = proc.returncode != 0 and (hint.lower() in combined.lower() or "cap" in combined.lower() or "error" in combined.lower())
    status = "PASS" if ok else "FAIL"
    print(f"{status} {name}: exit={proc.returncode} {combined.splitlines()[0] if combined else ''}")
    if ok:
        passed += 1

print(f"{passed}/{len(CASES)} negative fixtures rejected as expected")
sys.exit(0 if passed == len(CASES) else 1)
