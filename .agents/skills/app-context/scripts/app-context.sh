#!/usr/bin/env bash
# Print the project map an agent needs before working: skills, animations, briefs, recipes, env.
# Pure shell (works outside the nix shell). Usage: app-context.sh
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../../../.."

echo "## environment"
for t in uv ffmpeg just; do
  printf '%-8s %s\n' "$t" "$(command -v "$t" || echo MISSING)"
done
${MOTIONLAB_RUN-uv run --no-sync} python -c "import manim" 2>/dev/null && echo "manim    ok" || echo "manim    MISSING on this shell: prefix tool commands with .agents/skills/app-context/scripts/dev.sh (runs in the distrobox)"
[ -d .git ] && echo "git      repo" || echo "git      not a repository"

echo; echo "## agent skills (.agents/skills)"
for f in .agents/skills/*/SKILL.md; do
  printf '%-24s %s\n' "$(basename "$(dirname "$f")")" "$(sed -n 's/^description: //p' "$f" | head -1 | cut -c1-90)"
done

echo; echo "## animations (scene classes; * = has sound.py)"
for f in animations/*/scene.py; do
  d=$(dirname "$f"); [ -f "$d/sound.py" ] && s='*' || s=''
  echo "$d$s: $(grep -oP '^class \K\w+(?=\()' "$f" | paste -sd' ')"
done
echo; echo "## briefs";  ls briefs | grep -v '^\.gitkeep$' || echo "(none)"
echo; echo "## palettes"; grep -oP '^    "\K\w+(?=": Palette)' motionlab/theme.py | paste -sd' ' || true
echo; echo "## recipes"; just --list --unsorted 2>/dev/null || grep -oP '^[a-z][\w-]*(?=.*:$)' justfile | paste -sd' '
echo; echo "## recent changes"; find . -path ./.git -prune -o -path ./media -prune -o -path ./out -prune -o -path ./.direnv -prune -o \
  -type f -mtime -3 -not -name '*.pyc' -print | sort | head -20
