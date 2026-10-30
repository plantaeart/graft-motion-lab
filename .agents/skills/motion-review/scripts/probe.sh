#!/usr/bin/env bash
# Print key facts about a rendered video: resolution, orientation, fps, duration, frames, codec.
# Usage: probe.sh VIDEO
set -euo pipefail

f="${1:?usage: probe.sh VIDEO}"
[ -f "$f" ] || { echo "error: $f not found" >&2; exit 2; }

raw=$(ffprobe -v error -select_streams v:0 \
  -show_entries stream=width,height,r_frame_rate,codec_name,pix_fmt,nb_frames,duration \
  -of default=noprint_wrappers=1 "$f")

get() { echo "$raw" | sed -n "s/^$1=//p" | head -1; }

width=$(get width); height=$(get height)
rate=$(get r_frame_rate)
fps=$(awk -F/ '{ if ($2 == 0 || $2 == "") print $1; else printf "%.2f", $1 / $2 }' <<<"$rate")

if [ "$width" -gt "$height" ]; then orientation=horizontal
elif [ "$width" -lt "$height" ]; then orientation=vertical
else orientation=square; fi

echo "file:        $f"
echo "resolution:  ${width}x${height}"
echo "orientation: $orientation"
echo "fps:         $fps"
echo "duration:    $(get duration)s"
echo "frames:      $(get nb_frames)"
echo "codec:       $(get codec_name) ($(get pix_fmt))"

audio=$(ffprobe -v error -select_streams a:0 \
  -show_entries stream=codec_name,sample_rate,channels -of csv=p=0 "$f")
if [ -z "$audio" ]; then
  echo "audio:       none"
else
  IFS=, read -r acodec arate achannels <<<"$audio"
  echo "audio:       $acodec ${arate}Hz ${achannels}ch"
fi
