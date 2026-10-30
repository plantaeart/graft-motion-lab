---
name: motion-render
description: Use when rendering, previewing or exporting scenes to mp4/png in vertical, horizontal or square at 30, 60 or 120 fps, or when a render fails.
---

# Rendering

Run everything inside the nix/direnv shell (`just doctor` verifies it). Outputs land in `out/` as `<Scene>_<format>_<fps>fps.mp4`.

## Workflow: draft, still, final

1. `just draft animations/x/scene.py Scene vertical` - half resolution, max 30fps, fast iteration.
2. `just still animations/x/scene.py Scene vertical` - last frame as png for layout checks.
3. `just render animations/x/scene.py Scene vertical 60` - final quality.
4. `just both animations/x/scene.py Scene 60` - horizontal and vertical together.
5. `just matrix animations/x/scene.py Scene` - both orientations at 30, 60 and 120fps (slow).

Leave `Scene` empty to render every scene in the file. `just dry ...` prints the exact commands without running them.

With sound: `just final animations/x/scene.py Scene vertical 60` renders the video, synthesizes `animations/x/sound.py` and writes `out/<name>_sound.mp4` (the silent video is kept). See `motion-sound`.

## Choosing fps

- 30: social default, cheapest.
- 60: smooth UI motion and loops.
- 120: slow-motion or high-refresh showcase. It produces 4x the frames of 30fps, so confirm with `draft` first and use `motionlab.timing.estimate_frames(duration, fps)` to size the job.

Formats: `horizontal` 1920x1080, `vertical` 1080x1920, `square` 1080x1080 (`just formats`). Palettes: `just palette <file> <Scene> aurora`.

## Troubleshooting

- `ModuleNotFoundError: manim`: not in the nix shell. Run `direnv allow` or `nix develop`.
- LaTeX error from `Tex`/`MathTex`: use `Text`, or switch to `use flake .#latex`.
- Odd fonts: the flake pins Inter via `FONTCONFIG_FILE`; do not install fonts globally.
- Stale visuals after changing code: `just clean`.
- Check the result with `just probe out/<file>.mp4` (see `motion-review`).
