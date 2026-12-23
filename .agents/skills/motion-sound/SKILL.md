---
name: motion-sound
description: Use when an animation needs sound effects, music-like accents or a soundtrack. Sounds are synthesized deterministically by code (pure TypeScript DSP), synced to the scene's timing, then muxed onto the rendered video.
---

# Sound by code

Everything is deterministic: the same code always produces the same samples, so sounds can be tested and reviewed without listening. Audio is rendered and muxed AFTER the video, so changing a sound never re-renders frames.

## Workflow

Every command below takes the home: `just home="<absolute path>" <recipe> ...` (see "The home" in `AGENTS.md`); paths like `animations/x/scene.ts` and `outputs/...` are relative to it.

1. `just sfx` lists the available effects (energetic: whoosh, riser, hit, pluck, sparkle, click; calm: pad, chime, drone) with one-line descriptions. Read `motionlab/audio.ts` for their parameters.
2. Create `animations/<name>/sound.ts` (next to `scene.ts`). It must `export const TRACKS = { SceneClassName: fn }` where each fn returns an `AudioTrack` object `{ duration, events: [{ sfx, t, gain?, pan?, params?, seed? }], loop?, seed? }` (see `animations/cube_orbit/sound.ts`).
3. `just audio animations/<name>/sound.ts <Scene>` renders `outputs/<Scene>.wav` and prints duration, peak and RMS.
4. Review without listening: `just spectrogram outputs/<Scene>.wav` (view the png) and `just loudness outputs/<Scene>.wav`.
5. `just final animations/<name>/scene.ts <Scene> [fmt] [fps]` renders the video and the sound and writes `outputs/<name>_sound.mp4` (loudness-normalised to -14 LUFS, AAC). To add sound to an existing render without re-rendering: `just mux outputs/<video>.mp4 outputs/<Scene>.wav`.
6. `just probe outputs/<name>_sound.mp4` must show `audio: aac 48000Hz 2ch` and the same duration as the video. Then end the reply with the `afe:graft-motion-lab/creations-show` block (`motion-render`).

## Authoring rules

- **Seconds, never frames.** Event times are seconds, so the sound is independent of fps (30, 60 and 120 share one soundtrack).
- **Sync by construction.** Derive event times from the same constants as the scene. If a scene has pacing parameters other code needs, put them in the animation's `logic.ts` that both `scene.ts` and `sound.ts` import. Never copy numbers between files.
- **Duration must equal the video's.** `AudioTrack.duration` = the scene's total run time; `mux` warns when they differ by more than 0.1 s.
- **Loops:** set `loop=True` so sounds running past the end wrap to the start. Use `drone` for the full duration with `repeat=<loops in the video>`; give repeated noise events the same `seed=` so every cycle is identical.
- **Hook in the first 0.5 s**: put an event at `t=0` or close to it.
- **Mix:** keep 3-6 layers at once; low drone, mid pluck or hit, high sparkle. Use `pan` between -0.5 and 0.5 to widen. Gains are linear (`dbToGain(-6)`); the mix is mastered to -3 dBFS peak automatically.
- **Pitch:** use `semitones(rootHz, steps)` with a scale (minor pentatonic `(0, 3, 5, 7, 10)`, minor 7th `(0, 3, 7, 10)`). Map visual properties (color, size) to pitch for sound that matches the picture.
- Add a new effect as `SFX.name = ({ sr, rng, ...params }) => Float64Array` in `motionlab/audio.ts`: a doc comment, mono output with peak <= 1, noise only from `rng`. `tests/audio.test.ts` checks every registered effect for finiteness and peak.
- Tests: `just test` covers every effect (`tests/audio.test.ts`). Add assertions for timing-critical events in the animation's own `<name>.test.ts`.

## Calm vs energetic

- **Calm:** `pad` chords (3-4 notes per event, `attack`/`release` as long as the visual transition so chords crossfade), `chime` accents with long decay, a quiet `whoosh` at low gain. Use soft chords (maj7, m7, add9), slow pacing and no sharp attacks.
- **Energetic:** `hit`, `pluck`, `riser`, `sparkle`, a steady `drone`, events on every beat.
- Land accents (chimes, hits) on the moment the picture settles, not when the transition starts; start the swell with the transition.
- Events that must wrap around the loop point (a pad that starts near the end) work when `loop=True`.

## Patterns that worked

- Energetic loop: a drone, a pentatonic pluck for every ring passing the camera (pitch follows the ring color), a whoosh per loop and a sparkle per palette cycle.
- Calm washes: a pad chord per color that crossfades through each transition, a breath of air while the color changes and a bell chime when the new color lands.
