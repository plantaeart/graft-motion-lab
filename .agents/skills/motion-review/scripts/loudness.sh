#!/usr/bin/env bash
# Measure integrated loudness, loudness range and true peak (EBU R128) of a wav/mp4.
# Usage: loudness.sh FILE
# Target for social platforms: integrated about -14 LUFS, true peak at or below -1 dBTP.
set -euo pipefail

f="${1:?usage: loudness.sh FILE}"
[ -f "$f" ] || { echo "error: $f not found" >&2; exit 2; }

report=$(ffmpeg -hide_banner -nostats -i "$f" -vn -af ebur128=peak=true -f null - 2>&1)
summary=${report##*Summary:}

pick() { echo "$summary" | awk -v key="$1" '$1 == key { print $2, $3; exit }'; }

echo "integrated: $(pick 'I:')"
echo "lra:        $(pick 'LRA:')"
echo "true_peak:  $(pick 'Peak:')"
