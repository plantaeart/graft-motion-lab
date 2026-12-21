#!/usr/bin/env bash
# Deterministic quality gate: typecheck, lint, build, unit tests, then (with --e2e) a real draft render.
# Prints PASS/FAIL per step and the first lines of the first failure. Exit 1 on any failure.
# Usage: verify.sh [--e2e]   (run it inside the toolchain: `direnv exec . just verify`)
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../../../.."

fail=0
step() {
  local name="$1"; shift
  local log; log=$(mktemp)
  if "$@" >"$log" 2>&1; then echo "PASS $name"; else
    echo "FAIL $name"; head -n 20 "$log"; fail=1
  fi
  rm -f "$log"
}

e2e() {
  local out=outputs/HelloVibrant_vertical_30fps_draft
  bun run cli render animations/hello_vibrant/scene.ts HelloVibrant --format vertical --draft &&
    [[ "$(bash .agents/skills/motion-review/scripts/probe.sh "$out.mp4")" == *"resolution:  540x960"* ]] &&
    bun run cli render animations/cube_orbit/scene.ts CubeOrbit --format horizontal --draft --still &&
    bun run cli render animations/brand_showcase/scene.ts BrandShowcase --format square --draft --still --brand example &&
    bun run cli render animations/brand_showcase/scene.ts BrandShowcase --format square --fps 30 --brand example --gif --max-bytes 2000000 &&
    [[ -s outputs/example/BrandShowcase_square_30fps.gif ]]
}

step typecheck bunx tsc --noEmit
step lint bunx oxlint --deny-warnings
step build bunx vite build --logLevel error
step unit bunx vitest run
if [ "${1:-}" = "--e2e" ]; then step e2e e2e; fi
exit $fail
