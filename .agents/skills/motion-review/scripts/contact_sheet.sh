#!/usr/bin/env bash
# Tile frames sampled every N seconds into a single png, to review a whole animation at a glance.
# Usage: contact_sheet.sh VIDEO [EVERY_SECONDS=0.5] [COLUMNS=6] [OUT=<video>_contact.png]
set -euo pipefail

f="${1:?usage: contact_sheet.sh VIDEO [EVERY_SECONDS] [COLUMNS] [OUT]}"
every="${2:-0.5}"
cols="${3:-6}"
out="${4:-${f%.*}_contact.png}"
[ -f "$f" ] || { echo "error: $f not found" >&2; exit 2; }

duration=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f")
count=$(awk -v d="$duration" -v e="$every" 'BEGIN { n = int(d / e); if (n < 1) n = 1; print n }')
rows=$(( (count + cols - 1) / cols ))

ffmpeg -v error -y -i "$f" \
  -vf "fps=1/${every},scale=320:-2,tile=${cols}x${rows}" -frames:v 1 "$out"
echo "$out"
