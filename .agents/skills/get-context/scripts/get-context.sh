#!/bin/sh
# Read-only snapshot of this repo for agents (`just context`).
cd "$(dirname "$0")/../../../.." || exit 1
echo "# Repo context"
echo
echo "## App"
echo "- name: $(sed -n 's/^# *//p' README.md 2>/dev/null | head -n 1 | grep . || basename "$PWD")"
echo "- root: $PWD"
echo
echo "## Environment"
if [ -n "${IN_NIX_SHELL:-}${DIRENV_DIR:-}" ]; then echo "- nix shell: loaded"; else echo "- nix shell: not loaded (optional: direnv allow)"; fi
for t in git just node npx; do
	if command -v "$t" >/dev/null 2>&1; then echo "- $t: $("$t" --version 2>&1 | head -n 1)"; else echo "- $t: MISSING"; fi
done
echo
echo "## Agent skills"
for f in .agents/skills/*/SKILL.md; do
	[ -f "$f" ] || continue
	name=$(basename "$(dirname "$f")")
	desc=$(awk '/^---/{n++; next} n==1 && /^description:/{sub(/^description:[ ]*/, ""); print; exit}' "$f")
	echo "- $name: $desc"
done
[ -f skills-lock.json ] && echo "- third-party skills are recorded in skills-lock.json"
echo
echo "## Justfile recipes"
if command -v just >/dev/null 2>&1 && just --summary >/dev/null 2>&1; then just --list --unsorted; else echo "- just missing or no valid justfile"; fi
