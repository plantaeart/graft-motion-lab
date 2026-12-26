set shell := ["bash", "-euo", "pipefail", "-c"]

set positional-arguments

# Toolchain: bun + ffmpeg + Playwright Chromium (nix flake + direnv, or the Docker image).
cli := "bun run motionlab/cli.ts"

# The user's folder of brands/, animations/ and outputs/: `just home="/path/to/folder" render ...` (or MOTION_HOME, or
# `--home <folder>` last). Every path of a recipe may be relative to it. Without it only the tracked examples work.
home := env("MOTION_HOME", "")
# The skills CLI, pinned: a new release must not run here unread.
skills := "skills@1.12.2"
export MOTION_HOME := if home =~ '^(/|[A-Za-z]:|$)' { home } else { invocation_directory() / home }
export MOTION_CWD := invocation_directory()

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

# List scenes of the home and the examples (optionally of one file)
list *args:
    {{cli}} list "$@"

# Scaffold animations/<name>/scene.ts in the home from the template
new name *args:
    {{cli}} new "$@"

# Live preview in the browser (Vite): prints the player URL
preview file scene fmt="horizontal" *args:
    {{cli}} preview "$1" "$2" --format "$3" "${@:4}"

# Move a brand (its folder, its renders, the animations they used), or everything, from one home to another
move from to *brand:
    {{cli}} move "$@"

# --- Render -------------------------------------------------------------------------------
# `scene` empty = every scene in the file. fmt: horizontal|vertical|square|all. fps: 30,60,120.

# Render to outputs/ of the home (e.g. just home="/my/motion" render animations/intro/scene.ts Intro vertical 60)
render file scene="" fmt="horizontal" fps="60" *args:
    {{cli}} render "$1" "$2" --format "$3" --fps "$4" "${@:5}"

# Fast preview: half resolution, max 30fps
draft file scene="" fmt="horizontal" *args:
    {{cli}} render "$1" "$2" --format "$3" --fps 30 --draft "${@:4}"

# Last frame as png, for quick look-and-feel checks
still file scene="" fmt="horizontal" *args:
    {{cli}} render "$1" "$2" --format "$3" --still "${@:4}"

# Render with a given palette (neon|sunset|aurora|electric|calm)
palette file scene palette fmt="horizontal" fps="60" *args:
    {{cli}} render "$1" "$2" --palette "$3" --format "$4" --fps "$5" "${@:6}"

# Both orientations at one fps
both file scene="" fps="60" *args:
    {{cli}} render "$1" "$2" --format all --fps "$3" "${@:4}"

# Full matrix: both orientations x 30/60/120 fps (slow!)
matrix file scene="" *args:
    {{cli}} render "$1" "$2" --format all --fps 30,60,120 "${@:3}"

# Print the commands a render would run, without running them
dry file scene="" fmt="horizontal" fps="60" *args:
    {{cli}} render "$1" "$2" --format "$3" --fps "$4" --dry-run "${@:5}"

# Render video AND sound (sound.ts next to the scene) -> outputs/<name>_sound.mp4
final file scene="" fmt="horizontal" fps="60" *args:
    {{cli}} render "$1" "$2" --format "$3" --fps "$4" --sound "${@:5}"

# --- Brand media -------------------------------------------------------------------------

# Validate brands/<slug>/brand.json and the files it points to
brand-check slug *args:
    {{cli}} brand-check "$@"

# Render a whole brand kit (mp4 + sound, GIF, WebP, stills) to outputs/<slug>/ of the home
brand slug file scene="" *args:
    {{cli}} brand "$@"

# --- Sound (pure TypeScript synthesis, muxed with ffmpeg) ---------------------------------

# List sound effects
sfx:
    {{cli}} sfx

# Render a sounds track to outputs/<Scene>.wav of the home and print duration / peak / rms
audio sounds scene *args:
    {{cli}} audio "$@"

# Add an audio file to an existing video (loudness-normalised to -14 LUFS)
mux video audio *args:
    {{cli}} mux "$@"

# Integrated loudness (LUFS), range and true peak of a wav/mp4
loudness file:
    f=$({{cli}} path "$1"); bash .agents/skills/motion-review/scripts/loudness.sh "$f"

# Spectrogram png of the audio, to review a sound visually
spectrogram file:
    f=$({{cli}} path "$1"); bash .agents/skills/motion-review/scripts/spectrogram.sh "$f"

# --- Review (ffmpeg) ----------------------------------------------------------------------

# Print resolution / fps / duration / frame count of a video
probe video:
    f=$({{cli}} path "$1"); bash .agents/skills/motion-review/scripts/probe.sh "$f"

# Tile frames into one png (every N seconds)
contact video every="0.5":
    f=$({{cli}} path "$1"); bash .agents/skills/motion-review/scripts/contact_sheet.sh "$f" "$2"

# Extract one frame at a timestamp (seconds)
frame video at="1.0":
    f=$({{cli}} path "$1"); bash .agents/skills/motion-review/scripts/frame.sh "$f" "$2"

# --- Agent -------------------------------------------------------------------------------

# Project map for agents: skills, scenes, sounds, recipes, toolchain status
context:
    bash .agents/skills/app-context/scripts/app-context.sh

# Deterministic gate: typecheck + lint + build + tests (add --e2e for a real draft render)
verify *args:
    bash .agents/skills/motion-verify/scripts/verify.sh "$@"

# --- Quality ------------------------------------------------------------------------------

# Run the test suite (vitest)
test *args:
    bunx vitest run "$@"

# Component tests of the Creations module; they need an AFE checkout next to the Grafts folder (or AFE_DIR)
test-ui *args:
    bunx vitest run --config vitest.cmp.config.ts "$@"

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
    npx -y {{skills}} update

# Remove the renders of the examples and the caches of this folder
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
