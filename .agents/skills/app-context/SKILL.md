---
name: app-context
description: Use FIRST in any session or before any task in this repo. Prints the project map (agent skills, animations, briefs, palettes, just recipes, toolchain status, recent changes) so nothing is guessed.
---

# App context

Run `just context` (or `bash .agents/skills/app-context/scripts/app-context.sh` outside the nix shell). Read the output before planning. `AGENTS.md` has the conventions; this has the current state.

Then pick the matching skill: vague idea -> `motion-brief`; writing a scene -> `motion-scene-authoring`; sound -> `motion-sound`; rendering -> `motion-render`; checking a render -> `motion-review`; before handing over -> `motion-verify`.

## Where commands run

The toolchain (manim, ruff, pytest) comes from the nix flake via direnv. Agent shells do not run the direnv hook: run tool commands as `direnv exec . <cmd>`, e.g. `direnv exec . just check`, `direnv exec . just draft animations/x/scene.py X vertical`. File tools, git and reading outputs need no prefix.
