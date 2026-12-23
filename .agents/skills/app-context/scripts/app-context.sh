#!/usr/bin/env bash
# Print the project map an agent needs before working: skills, animations, briefs, recipes, env.
# With MOTION_HOME (`just home="<path>" context`) the user's animations, brands and briefs are listed too.
# Pure shell (works outside the nix shell). Usage: app-context.sh
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../../../.."

echo "## environment"
for t in bun ffmpeg just; do
  printf '%-8s %s\n' "$t" "$(command -v "$t" || echo MISSING)"
done
[ -d node_modules/pixi.js ] && echo "pixi.js  ok" || echo "pixi.js  MISSING: run \`just install\`; if tools are missing prefix commands with \`direnv exec .\` (nix dev shell)"
[ -d .git ] && echo "git      repo" || echo "git      not a repository"

echo; echo "## agent skills (.agents/skills)"
for f in .agents/skills/*/SKILL.md; do
  printf '%-24s %s\n' "$(basename "$(dirname "$f")")" "$(sed -n 's/^description: //p' "$f" | sed -n 1p | cut -c1-90)"
done

home="${MOTION_HOME:-}"
echo; echo "## home (the folder of the user's work)"
echo "${home:-none given: only the examples below can be rendered (see \"The home\" in AGENTS.md)}"

echo; echo "## animations (scene classes; * = has sound.ts)"
for f in animations/*/scene.ts ${home:+"$home"/animations/*/scene.ts}; do
  [ -f "$f" ] || continue
  d=$(dirname "$f"); [ -f "$d/sound.ts" ] && s='*' || s=''
  echo "$d$s: $(grep -oP '^export class \K\w+' "$f" | paste -sd' ')"
done
echo; echo "## brands"
for f in brands/*/brand.json ${home:+"$home"/brands/*/brand.json}; do [ -f "$f" ] || continue; echo "$(basename "$(dirname "$f")")"; done
echo; echo "## briefs"; ls "$home/briefs" 2>/dev/null || echo "(none)"
echo; echo "## palettes"; grep -oP '^  \K\w+(?=: p\()' motionlab/theme.ts | paste -sd' ' || true
echo; echo "## recipes"; just --list --unsorted 2>/dev/null || grep -oP '^[a-z][\w-]*(?=.*:$)' justfile | paste -sd' '
echo; echo "## recent changes"; find . -path ./.git -prune -o -path ./media -prune -o -path ./outputs -prune -o -path ./.direnv -prune -o \
  -type f -mtime -3 -path ./node_modules -prune -o -path ./legacy -prune -o -print | sort | sed -n '1,20p'
