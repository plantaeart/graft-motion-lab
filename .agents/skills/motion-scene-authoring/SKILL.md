---
name: motion-scene-authoring
description: Use when creating or editing a Manim animation in animations/<name>/. Covers the project conventions that keep animations easy to update, responsive to vertical and horizontal output, and independent of fps.
---

# Scene authoring

## Start

- `just new <name>` scaffolds `animations/<name>/scene.py` from the template. Read `animations/hello_vibrant/scene.py` as the reference. Everything specific to one animation lives in its folder (`scene.py`, `logic.py`, `sound.py`, `test_<name>.py`); `motionlab/` only holds reusable helpers. Import folder modules absolutely: `from animations.<name> import logic`.
- Every scene starts with `from manim import *` and `from motionlab.base import MotionScene` and subclasses `MotionScene`. The base import applies format, fps and palette from the environment, so it must come before any Scene is created.

## Rules

1. **Seconds, never frames.** Express timing with `run_time`, `self.wait(s)` and `motionlab.timing.beat(bpm, n)`. fps is a render option (`just render ... 120`); a scene must look identical at 30, 60 and 120.
2. **Responsive layout.** The short side of the frame is always 8 units (horizontal 14.22x8, vertical 8x14.22). Use `fx.orient(horizontal_value, vertical_value)`, `self.safe` / `fx.safe_frame()` and `fx.fit(mobject, max_width=...)`. Never hardcode positions that only work in one orientation. In vertical, keep key content out of the top 12% and bottom 18% (platform UI).
3. **Parameters at the top.** Put text, counts, durations, speeds and amplitudes in UPPER_CASE constants under a `# Easy-to-tweak parameters` comment so later edits are one-line changes.
4. **Colors from the palette.** Use `self.palette.colors`, `.text`, `.bg_top`, `.bg_bottom`. Add new palettes to `motionlab/theme.py` rather than hardcoding hex in scenes.
5. **Text, not Tex.** Use `fx.gradient_text(...)` or `Text`. `MathTex`/`Tex` need LaTeX: switch the shell with `use flake .#latex` in `.envrc`.
6. **Continuous motion** with `ValueTracker` plus `always_redraw` or `add_updater`; bind loop variables as default arguments (`def f(m, i=i)`). **Choreography** with `LaggedStart`, `Succession`, `AnimationGroup`.
7. **Seamless loops:** make the last frame equal the first and use whole numbers of cycles in `ValueTracker` sweeps.
8. **Scenes that are a pure function of time, and anything whose shapes appear or disappear** (full-screen washes, transitions, particle-like content): use `self.run_timeline(seconds, build)` where `build(t)` returns a `VGroup` for time `t`. It gives an exact frame count (`round(seconds * fps)`), so loops have no extra frame, and it redraws correctly when the set of shapes changes. Do NOT use `always_redraw` or a plain updater for that: manim only redraws the objects that existed when the animation began, so shapes that first appear later can stay invisible or be covered by stale ones. Put the timing and geometry in a pure `logic.py` in the animation folder (no manim import) and test it in `test_<name>.py`. Always check a mid-animation frame (`just frame`/`just contact`), never only the first and last.
9. **Performance:** `always_redraw` on hundreds of mobjects gets slow at 120fps. Group, reuse, or move math into numpy. Always check with `just draft` first.
10. One scene class per idea; share helpers by adding them to `motionlab/fx.py` (with a test if they are pure logic).
11. **Sound:** if the scene will have sound, keep pacing values (loop length, beats, event times) in the animation's pure `logic.py` (no manim import) that both `scene.py` and `sound.py` import, so picture and sound cannot drift. See `motion-sound`.

## Done means

`just draft <file> <Scene>` renders, `just still` looks right in both `horizontal` and `vertical`, and `just check` passes. Then follow `motion-review`.
