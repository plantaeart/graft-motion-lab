#!/usr/bin/env bash
# Render a spectrogram png of the audio so a sound can be reviewed visually (time on x,
# frequency on y, log scale). Open the png with an image viewer or the Read tool.
# Usage: spectrogram.sh FILE [OUT=<file>_spectrogram.png]
set -euo pipefail

f="${1:?usage: spectrogram.sh FILE [OUT]}"
out="${2:-${f%.*}_spectrogram.png}"
[ -f "$f" ] || { echo "error: $f not found" >&2; exit 2; }

ffmpeg -v error -y -i "$f" -lavfi "showspectrumpic=s=1200x500:legend=0:scale=log:fscale=log" \
  -frames:v 1 "$out"
echo "$out"
