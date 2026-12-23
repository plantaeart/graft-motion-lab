---
name: app-context
description: Use FIRST in any session or before any task in this repo. Prints the project map (agent skills, animations, briefs, palettes, just recipes, toolchain status, recent changes) so nothing is guessed.
---

# App context

Run `just context` (or `bash .agents/skills/app-context/scripts/app-context.sh` outside the nix shell). Give it the home (`just home="<absolute path>" context`) to see the user's brands, animations and briefs too. Read the output before planning. `AGENTS.md` has the conventions; this has the current state.

**Choose the home first** ("The home" in `AGENTS.md`): the folder outside the Graft where all the user's work goes, passed to every command.

Then pick the matching skill: vague idea -> `motion-brief`; writing a scene -> `motion-scene-authoring`; sound -> `motion-sound`; rendering -> `motion-render`; checking a render -> `motion-review`; before handing over -> `motion-verify`.

## Where commands run

The toolchain (bun, ffmpeg, Chromium, just) comes from the nix flake via direnv, or from the Docker image. Run `just doctor` first: if it passes, run tool commands as usual; if it fails (agent shell without the direnv hook), prefix them with `direnv exec .`, e.g. `direnv exec . just check`. First checkout: `just install` (bun deps). File tools, git and reading outputs need no prefix.
