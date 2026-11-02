#!/usr/bin/env bash
# Deterministic quality gate: lint, then unit tests, then (with --e2e) a real draft render.
# Prints PASS/FAIL per step and the first lines of the first failure. Exit 1 on any failure.
# Usage: verify.sh [--e2e]   (run it inside the toolchain: `direnv exec . just verify`)
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../../../.."

run=${MOTIONLAB_RUN-uv run} # nix shell sets it empty
fail=0
step() {
  local name="$1"; shift
  local log; log=$(mktemp)
  if "$@" >"$log" 2>&1; then echo "PASS $name"; else
    echo "FAIL $name"; head -n 20 "$log"; fail=1
  fi
  rm -f "$log"
}

# shellcheck disable=SC2086 # $run is intentionally word-split
step lint $run ruff check .
step unit $run python -m pytest -q -x --tb=short
if [ "${1:-}" = "--e2e" ]; then
  step e2e $run python -m motionlab render animations/hello_vibrant/scene.py HelloVibrant --format vertical --draft --still
fi
exit $fail
