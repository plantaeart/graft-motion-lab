#!/usr/bin/env bash
# Run a command where the toolchain lives. Usage: dev.sh just check | dev.sh just draft animations/x/scene.py X
# - already inside the distrobox, or in the nix shell: run directly
# - otherwise: run inside the `manim` distrobox (setup: see README), in the repo root
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../../../.."
[ $# -gt 0 ] || { echo "usage: dev.sh COMMAND [ARGS...]" >&2; exit 2; }
if [ -n "${CONTAINER_ID:-}" ] || [ -n "${IN_NIX_SHELL:-}" ] || ! command -v distrobox >/dev/null; then
  exec "$@"
fi
exec distrobox enter "${MOTIONLAB_BOX:-manim}" -- "$@"
