#!/usr/bin/env bash
# Extract a single frame at a timestamp (seconds) as png.
# Usage: frame.sh VIDEO [AT_SECONDS=1.0] [OUT=<video>_<at>s.png]
set -euo pipefail

f="${1:?usage: frame.sh VIDEO [AT_SECONDS] [OUT]}"
at="${2:-1.0}"
out="${3:-${f%.*}_${at}s.png}"
[ -f "$f" ] || { echo "error: $f not found" >&2; exit 2; }

ffmpeg -v error -y -ss "$at" -i "$f" -frames:v 1 "$out"
echo "$out"
