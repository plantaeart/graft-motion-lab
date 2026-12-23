---
name: motion-review
description: Use after rendering to verify an animation meets its brief, with ffmpeg scripts to probe format and fps, extract frames and build contact sheets.
---

# Review a render

Every command below takes the home: `just home="<absolute path>" <recipe> ...` (see "The home" in `AGENTS.md`); paths like `animations/x/scene.ts` and `outputs/...` are relative to it. Sheets, frames and spectrograms are written next to the render; the Creations page shows them under Show drafts.

Scripts live in `.agents/skills/motion-review/scripts/` and are exposed as just recipes.

| Need | Command |
| --- | --- |
| Resolution, orientation, fps, duration, frame count | `just probe outputs/X.mp4` |
| One frame at a time | `just frame outputs/X.mp4 1.5` |
| Whole animation at a glance | `just contact outputs/X.mp4 0.5` |
| Loudness (LUFS), range, true peak | `just loudness outputs/X_sound.mp4` |
| Audio as a picture (spectrogram png) | `just spectrogram outputs/X.wav` |

## Checklist

1. `probe`: resolution and orientation match the brief; fps matches the request; frames = duration x fps.
2. `contact`: open the sheet; the hook is visible in the first frames; pacing is even; the end holds or loops.
3. `frame` at the hero moment and at 0.2s: nothing clipped, text readable, contrast good.
4. Vertical only: nothing important in the top 12% or bottom 18%.
5. Look at a mid-animation frame of a render (not only first/last); compare `horizontal` and `vertical` stills: layout adapted, not just cropped.
6. Sound (if any): `probe` shows `audio: aac 48000Hz 2ch` and the same duration as the video; `loudness` integrated is about -14 LUFS with true peak at or below -1 dBFS; the spectrogram shows events at the expected times and the loop seam without a gap or click.
7. Fix issues by editing scene parameters first (cheap), structure second. Re-render with `just draft`.
8. Run `just check` before handing over.

View png output with the Read tool to inspect it visually.
