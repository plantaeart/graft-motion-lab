set shell := ["bash", "-euo", "pipefail", "-c"]

# Toolchain: bun + ffmpeg + Playwright Chromium (nix flake + direnv, or the Docker image).
cli := "bun run motionlab/cli.ts"

# Show all recipes
default:
    @just --list --unsorted

# --- Setup & info -------------------------------------------------------------------------

# Check the toolchain is available (nix shell, or `direnv exec . just doctor` from an agent shell)
doctor:
    bun --version
    ffmpeg -version | sed -n 1p
    just --version
    {{cli}} doctor
    {{cli}} formats

# Install JS dependencies (bun.lock is the source of truth)
install:
    bun install --frozen-lockfile

# Show formats, fps choices and palettes
formats:
    {{cli}} formats

# List scenes (optionally of one file)
list file="":
    {{cli}} list {{file}}

# Scaffold animations/<name>/scene.ts from the template
new name:
    {{cli}} new {{name}}

# Live preview in the browser (Vite): prints the player URL
preview file scene fmt="horizontal" *args:
    {{cli}} preview {{file}} {{scene}} --format {{fmt}} {{args}}

# --- Render -------------------------------------------------------------------------------
# `scene` empty = every scene in the file. fmt: horizontal|vertical|square|all. fps: 30,60,120.

# Render to outputs/ (e.g. just render animations/hello_vibrant/scene.ts HelloVibrant vertical 60)
render file scene="" fmt="horizontal" fps="60" *args:
    {{cli}} render {{file}} {{scene}} --format {{fmt}} --fps {{fps}} {{args}}

# Fast preview: half resolution, max 30fps
draft file scene="" fmt="horizontal":
    {{cli}} render {{file}} {{scene}} --format {{fmt}} --fps 30 --draft

# Last frame as png, for quick look-and-feel checks
still file scene="" fmt="horizontal" *args:
    {{cli}} render {{file}} {{scene}} --format {{fmt}} --still {{args}}

# Render with a given palette (neon|sunset|aurora|electric|calm)
palette file scene palette fmt="horizontal" fps="60":
    {{cli}} render {{file}} {{scene}} --format {{fmt}} --fps {{fps}} --palette {{palette}}

# Both orientations at one fps
both file scene="" fps="60":
    {{cli}} render {{file}} {{scene}} --format all --fps {{fps}}

# Full matrix: both orientations x 30/60/120 fps (slow!)
matrix file scene="":
    {{cli}} render {{file}} {{scene}} --format all --fps 30,60,120

# Print the commands a render would run, without running them
dry file scene="" fmt="horizontal" fps="60":
    {{cli}} render {{file}} {{scene}} --format {{fmt}} --fps {{fps}} --dry-run

# Render video AND sound (sound.ts next to the scene) -> outputs/<name>_sound.mp4
final file scene="" fmt="horizontal" fps="60":
    {{cli}} render {{file}} {{scene}} --format {{fmt}} --fps {{fps}} --sound

# --- Brand media -------------------------------------------------------------------------

# Validate brands/<slug>/brand.json and the files it points to
brand-check slug:
    {{cli}} brand-check {{slug}}

# Render a whole brand kit (mp4 + sound, GIF, WebP, stills) to outputs/<slug>/
brand slug file scene="":
    {{cli}} brand {{slug}} {{file}} {{scene}}

# --- Sound (pure TypeScript synthesis, muxed with ffmpeg) ---------------------------------

# List sound effects
sfx:
    {{cli}} sfx

# Render a sounds track to outputs/<Scene>.wav and print duration / peak / rms
audio sounds scene:
    {{cli}} audio {{sounds}} {{scene}}

# Add an audio file to an existing video (loudness-normalised to -14 LUFS)
mux video audio:
    {{cli}} mux {{video}} {{audio}}

# Integrated loudness (LUFS), range and true peak of a wav/mp4
loudness file:
    bash .agents/skills/motion-review/scripts/loudness.sh {{file}}

# Spectrogram png of the audio, to review a sound visually
spectrogram file:
    bash .agents/skills/motion-review/scripts/spectrogram.sh {{file}}

# --- Review (ffmpeg) ----------------------------------------------------------------------

# Print resolution / fps / duration / frame count of a video
probe video:
    bash .agents/skills/motion-review/scripts/probe.sh {{video}}

# Tile frames into one png (every N seconds)
contact video every="0.5":
    bash .agents/skills/motion-review/scripts/contact_sheet.sh {{video}} {{every}}

# Extract one frame at a timestamp (seconds)
frame video at="1.0":
    bash .agents/skills/motion-review/scripts/frame.sh {{video}} {{at}}

# --- Agent -------------------------------------------------------------------------------

# Project map for agents: skills, scenes, sounds, recipes, toolchain status
context:
    bash .agents/skills/app-context/scripts/app-context.sh

# Deterministic gate: typecheck + lint + build + tests (add --e2e for a real draft render)
verify *args:
    bash .agents/skills/motion-verify/scripts/verify.sh {{args}}

# --- Quality ------------------------------------------------------------------------------

# Run the test suite (vitest)
test *args:
    bunx vitest run {{args}}

# Validate every agent skill (frontmatter, scripts, references)
skills-check:
    bunx vitest run tests/skills.test.ts

# Typecheck
typecheck:
    bunx tsc --noEmit

# Lint
lint:
    bunx oxlint

# Typecheck + lint + tests
check: typecheck lint test

# Update skills fetched from skills.sh (they were added once with `npx skills add`)
skills-update:
    npx -y skills update

# Remove renders and caches
clean:
    rm -rf outputs dist node_modules/.vite

# Chat UI for this repo (Agent-For-Everyone)
ui:
    afe

# Check the tools this repo needs (and whether the optional Nix shell is loaded)
setup:
    #!/bin/sh
    if [ -t 1 ] && [ -z "${NO_COLOR:-}" ]; then ok=$(printf '\033[32m'); bad=$(printf '\033[31m'); off=$(printf '\033[0m'); else ok=; bad=; off=; fi
    for t in git just bun ffmpeg node npx afe; do
        if command -v "$t" >/dev/null; then echo "${ok}ok${off}      $t"; else echo "${bad}MISSING${off} $t"; fi
    done
    if [ -n "${IN_NIX_SHELL:-}${DIRENV_DIR:-}" ]; then echo "nix shell: loaded"; else echo "nix shell: not loaded (optional: direnv allow)"; fi

# Add skills from skills.sh, e.g. `just skills-add mattpocock/skills grill-me`
[positional-arguments]
skills-add source +names:
    sh .agents/skills/afe-skills/scripts/skills.sh add "$@"

# Restore the third-party skills recorded in skills-lock.json
skills-install:
    sh .agents/skills/afe-skills/scripts/skills.sh install
