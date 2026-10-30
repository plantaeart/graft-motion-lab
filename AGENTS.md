# Manim Motion Lab

Code-driven, vibrant motion graphics with [Manim](https://www.manim.community/). Each animation is a folder `animations/<name>/`; it renders to vertical, horizontal or square video at 30, 60 or 120 fps.

## Environment

Two toolchains, same recipes. **nix**: flake + direnv (`direnv allow`; `just doctor` verifies). **uv + distrobox** (no nix): tools live in the `manim` distrobox; run every tool command (`just`, `uv`, `ruff`, `pytest`) as `.agents/skills/app-context/scripts/dev.sh <cmd>` (a no-op inside the box or the nix shell). The harness shell is on the host, so a bare `just check` there fails with `ruff`/`manim` not found. `uv sync` builds `.venv`. Never `pip install` anything: dependencies go in `pyproject.toml` (and `flake.nix`).

## Commands (justfile)

`just` lists all recipes. Most used: `just context`, `just new <name>`, `just draft <file> <Scene> [fmt]`, `just still ...`, `just render <file> <Scene> <fmt> <fps>`, `just both`, `just matrix`, `just final <file> <Scene> <fmt> <fps>` (video + sound), `just sfx|audio|mux|loudness|spectrogram`, `just probe|contact|frame <video>`, `just check` (ruff + pytest), `just verify [--e2e]`.

## Layout

- `motionlab/` reusable helper library only (`formats`, `theme`, `fx`, `timing`, `base`, `cli`, `audio`, `sound`). Nothing specific to one animation belongs here. Only `base` and `fx` import manim; the rest is pure and unit-tested.
- `animations/<name>/` one folder per animation: `scene.py` (Scene classes), optional `logic.py` (pure math/timing, no manim import), optional `sound.py` (`TRACKS` dict, code-synthesized with numpy + scipy), `test_<name>.py`. Import siblings absolutely (`from animations.<name> import logic`). Only `animations/hello_vibrant/` is tracked in git (the reference example); every other animation is gitignored, so never reference one from shared code, tests, docs or skills. `just new <name>` scaffolds one.
- `tests/` pytest for the reusable library and scripts (animation tests live in their folder). Add a test with any new pure logic or script.
- `out/` final renders, `media/` manim cache (both gitignored).
- `briefs/` agreed animation briefs (gitignored).

## Skills (`.agents/skills`, read by Oh My Pi)

- `grill-me`, `grilling`: fetched once from skills.sh (mattpocock/skills).
- `motion-brief`: vague request -> grilling session -> `briefs/<slug>.md`. Use first for open-ended asks.
- `motion-scene-authoring`: conventions for writing scenes.
- `motion-design`: color, easing, pacing, composition.
- `motion-render`: render workflow, fps guidance, troubleshooting.
- `motion-review`: probe, frames, contact sheets, loudness, spectrogram, checklist.
- `motion-sound`: deterministic sound by code, synced to the scene, muxed onto the video (`just final`).
- `app-context`: run first (`just context`): skills, scenes, sounds, recipes, toolchain status.
- `motion-verify`: deterministic gate before handing over (`just verify [--e2e]`).

All agent capabilities (skills and their scripts) live in `.agents/skills`; there is no top-level `scripts/`.

## Rules

- Time in seconds, never frames. Layout via `fx.orient`/`fx.safe_frame`, never one-orientation coordinates.
- Shapes that appear or disappear mid-animation: use `self.run_timeline(seconds, build)`, not `always_redraw` (manim leaves late-appearing shapes invisible). Always look at a mid-animation frame, not only the first and last.
- Tweakable values are constants at the top of each scene.
- Draft before final. Run `just check` before finishing.
