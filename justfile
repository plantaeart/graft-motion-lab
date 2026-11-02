set shell := ["bash", "-euo", "pipefail", "-c"]

# Python tools run through uv. The nix shell sets MOTIONLAB_RUN="" (tools already on PATH).
run := env("MOTIONLAB_RUN", "uv run")

# Show all recipes
default:
    @just --list --unsorted

# --- Setup & info -------------------------------------------------------------------------

# Check the toolchain is available (nix shell, or `direnv exec . just doctor` from an agent shell)
doctor:
    {{run}} python -c "import manim; print('manim', manim.__version__)"
    ffmpeg -version | sed -n 1p
    just --version
    {{run}} python -m motionlab formats

# Show formats, fps choices and palettes
formats:
    {{run}} python -m motionlab formats

# List scenes (optionally of one file)
list file="":
    {{run}} python -m motionlab list {{file}}

# Scaffold animations/<name>/scene.py from the template
new name:
    {{run}} python -m motionlab new {{name}}

# --- Render -------------------------------------------------------------------------------
# `scene` empty = every scene in the file. fmt: horizontal|vertical|square|all. fps: 30,60,120.

# Render to out/ (e.g. just render animations/hello_vibrant/scene.py HelloVibrant vertical 60)
render file scene="" fmt="horizontal" fps="60":
    {{run}} python -m motionlab render {{file}} {{scene}} --format {{fmt}} --fps {{fps}}

# Fast preview: half resolution, max 30fps
draft file scene="" fmt="horizontal":
    {{run}} python -m motionlab render {{file}} {{scene}} --format {{fmt}} --fps 30 --draft

# Last frame as png, for quick look-and-feel checks
still file scene="" fmt="horizontal":
    {{run}} python -m motionlab render {{file}} {{scene}} --format {{fmt}} --still

# Render with a given palette (neon|sunset|aurora|electric|calm)
palette file scene palette fmt="horizontal" fps="60":
    {{run}} python -m motionlab render {{file}} {{scene}} --format {{fmt}} --fps {{fps}} --palette {{palette}}

# Both orientations at one fps
both file scene="" fps="60":
    {{run}} python -m motionlab render {{file}} {{scene}} --format all --fps {{fps}}

# Full matrix: both orientations x 30/60/120 fps (slow!)
matrix file scene="":
    {{run}} python -m motionlab render {{file}} {{scene}} --format all --fps 30,60,120

# Print the commands a render would run, without running them
dry file scene="" fmt="horizontal" fps="60":
    {{run}} python -m motionlab render {{file}} {{scene}} --format {{fmt}} --fps {{fps}} --dry-run

# Render video AND sound (sound.py next to the scene) -> out/<name>_sound.mp4
final file scene="" fmt="horizontal" fps="60":
    {{run}} python -m motionlab render {{file}} {{scene}} --format {{fmt}} --fps {{fps}} --sound

# --- Sound (numpy + scipy synthesis, muxed with ffmpeg) -----------------------------------

# List sound effects
sfx:
    {{run}} python -m motionlab sfx

# Render a sounds track to out/<Scene>.wav and print duration / peak / rms
audio sounds scene:
    {{run}} python -m motionlab audio {{sounds}} {{scene}}

# Add an audio file to an existing video (loudness-normalised to -14 LUFS)
mux video audio:
    {{run}} python -m motionlab mux {{video}} {{audio}}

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

# Deterministic gate: lint + tests (add --e2e for a real draft render)
verify *args:
    bash .agents/skills/motion-verify/scripts/verify.sh {{args}}

# --- Quality ------------------------------------------------------------------------------

# Run the test suite
test *args:
    {{run}} python -m pytest -q {{args}}

# Validate every agent skill (frontmatter, scripts, references)
skills-check:
    {{run}} python -m pytest -q tests/test_skills.py

# Lint
lint:
    {{run}} ruff check .

# Format
fmt:
    {{run}} ruff format .

# Lint + tests
check: lint test

# Update skills fetched from skills.sh (they were added once with `npx skills add`)
skills-update:
    npx -y skills update

# Remove renders and caches
clean:
    rm -rf media out .pytest_cache .ruff_cache

# Chat UI for this repo (Agent-For-Everyone)
ui:
    afe
