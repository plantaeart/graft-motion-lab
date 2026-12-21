---
name: motion-render
description: Use when rendering, previewing or exporting scenes to mp4/png in vertical, horizontal or square at 30, 60 or 120 fps, or when a render fails.
---

# Rendering

Run everything inside the nix/direnv shell (`just doctor` verifies it). Outputs land in `outputs/` as `<Scene>_<format>_<fps>fps.mp4`.

How it works: a Vite dev server serves `player.html`; headless Chromium (Playwright, software WebGL) loads the scene, the exporter sets `t = i / fps`, grabs each frame as PNG and pipes it to ffmpeg (H.264, yuv420p, crf 16). No realtime recording, so there are no dropped frames at any fps.

## Workflow: preview, draft, still, final

0. `just preview animations/x/scene.ts Scene vertical` - live looping preview in your browser (Vite hot reload); prints the URL.
1. `just draft animations/x/scene.ts Scene vertical` - half resolution, max 30fps, fast iteration.
2. `just still animations/x/scene.ts Scene vertical` - last frame as png for layout checks.
3. `just render animations/x/scene.ts Scene vertical 60` - final quality.
4. `just both animations/x/scene.ts Scene 60` - horizontal and vertical together.
5. `just matrix animations/x/scene.ts Scene` - both orientations at 30, 60 and 120fps (slow).

Leave `Scene` empty to render every scene in the file. `just dry ...` prints the plan and ffmpeg command without running.

With sound: `just final animations/x/scene.ts Scene vertical 60` renders the video, synthesizes `animations/x/sound.ts` and writes `outputs/<name>_sound.mp4` (the silent video is kept). See `motion-sound`.

## Choosing fps

- 30: social default, cheapest. 60: smooth UI motion and loops. 120: slow-motion or high-refresh showcase, 4x the frames of 30fps; confirm with `draft` first and size the job with `timing.frameCount(duration, fps)`.

Formats: `horizontal` 1920x1080, `vertical` 1080x1920, `square` 1080x1080, `feed45` 1080x1350, `link` 1200x630, `banner` 2560x1440 (`just formats`). Palettes: `just palette <file> <Scene> aurora`.

## Brand media

Add `--brand <slug>` to any recipe to render with a brand's colours, logos and fonts; `just render ... --gif --webp` also writes a GIF and a WebP, `just still ... --at 1.2` picks the frame, and `just brand <slug> <file> [Scene]` renders the whole kit into `outputs/<slug>/`. See `brand-media`.

## Troubleshooting

- `Executable doesn't exist` / chromium missing: not in the nix shell (`direnv allow`), or set `MOTIONLAB_CHROMIUM=/path/to/chromium`. `just doctor` prints the browser version.
- `scene failed to load: ...`: the stack from the page; usually a typo in the scene file or a missing export (`has no export 'X'`).
- Slow render: software WebGL renders at CPU speed; 3D scenes cost more. Use `--draft`, or fewer fps while iterating.
- Odd fonts: the flake pins Inter via `FONTCONFIG_FILE`; do not install fonts globally.
- Blank/black output: check the page with `just preview` (console errors show in the browser devtools).
- Check the result with `just probe outputs/<file>.mp4` (see `motion-review`).
