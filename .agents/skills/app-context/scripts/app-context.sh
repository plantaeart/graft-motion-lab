#!/usr/bin/env bash
# Print the project map an agent needs before working: skills, animations, briefs, recipes, env.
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

echo; echo "## animations (scene classes; * = has sound.ts)"
for f in animations/*/scene.ts; do
  d=$(dirname "$f"); [ -f "$d/sound.ts" ] && s='*' || s=''
  echo "$d$s: $(grep -oP '^export class \K\w+' "$f" | paste -sd' ')"
done
echo; echo "## brands"
for f in brands/*/brand.json; do [ -f "$f" ] || continue; echo "$(basename "$(dirname "$f")")"; done
echo; echo "## briefs";  ls briefs | grep -v '^\.gitkeep$' || echo "(none)"
echo; echo "## palettes"; grep -oP '^  \K\w+(?=: p\()' motionlab/theme.ts | paste -sd' ' || true
echo; echo "## recipes"; just --list --unsorted 2>/dev/null || grep -oP '^[a-z][\w-]*(?=.*:$)' justfile | paste -sd' '
echo; echo "## recent changes"; find . -path ./.git -prune -o -path ./media -prune -o -path ./outputs -prune -o -path ./.direnv -prune -o \
  -type f -mtime -3 -path ./node_modules -prune -o -path ./legacy -prune -o -print | sort | sed -n '1,20p'
