---
name: motion-scene-authoring
description: Use when creating or editing a PixiJS / three.js animation in animations/<name>/. Covers the project conventions that keep animations deterministic, responsive to vertical and horizontal output, and independent of fps.
---

# Scene authoring

## Start

- `just home="<absolute path>" new <name>` scaffolds `animations/<name>/scene.ts` in the home ("The home" in `AGENTS.md`; never in the Graft). Read, in the Graft, `animations/hello_vibrant/` (2D) and `animations/cube_orbit/` (2D + three.js 3D + sound) as references. Everything specific to one animation lives in its folder (`scene.ts`, `logic.ts`, `sound.ts`, `<name>.test.ts`); `motionlab/` only holds reusable helpers. Import with relative paths as if the home were the Graft (`../../motionlab/fx`, `pixi.js`, `three`): they are answered with the Graft's library, with nothing to copy or install.
- A scene is `export class Name extends MotionScene` with `duration`, `build()` (create display objects once, add them to `this.world`) and `update(t)` (pose everything for time `t`). The exporter finds scenes by the regex `^export class (\w+)`, so export only scene classes from `scene.ts`.

## Rules

1. **A scene is a pure function of time.** `update(t)` must give the same picture for the same `t`: no `requestAnimationFrame`, `Date.now`, `Math.random`, no Pixi tickers or tweens. The exporter calls `update(i / fps)`; the preview calls it with a wall clock. Need randomness? Seed it (`makeRng` in `motionlab/audio.ts`).
2. **Seconds, never frames.** fps is a render option; a scene must look identical at 30, 60 and 120. Use `timing.progress(t, start, duration)`, `timing.lagged(i, n, lag)` for staggers, `timing.beat(bpm, n)` for music, and the easings (`easeOutCubic`, `easeOutBack`, `easeInOutCubic`).
3. **Responsive layout.** Units: origin at the centre, short side = 8 units (horizontal 14.22x8, vertical 8x14.22), x right, **y down** (so "up" is negative y). Use `fx.orient(this.spec, horizontal, vertical)`, `this.safe` and `fx.fit(obj, maxWidth)`. In vertical keep key content out of the top 12% and bottom 18%.
4. **Parameters at the top.** Text, counts, durations, speeds in UPPER_CASE constants under a `// --- Easy-to-tweak parameters` comment.
5. **Colors from the palette.** `this.palette.colors`, `.text`, `.bgTop`, `.bgBottom`. Never hex in scenes; other colours come from a brand (`brand-media`).
6. **Create once, mutate in `update`.** Do not allocate display objects per frame. Show/hide with `visible` and `alpha`. Circles and arcs: use `fx.drawGlowCircle` / `fx.glowDot` (they draw at 100x and scale down; a Pixi circle in unit-sized local coordinates is a visible polygon).
7. **Text:** `fx.gradientText(text, colors, fontSize)` (fontSize 100 = 1 unit em). Fonts come from the Nix shell (Inter).
8. **Masks:** a Pixi mask object must NOT be in the display list or it draws; the mask then lives in pixel space. Prefer alpha/scale reveals.
9. **3D:** `new ThreeLayer(spec, cameraDistance)` (`motionlab/three.ts`) renders a three.js scene to a texture sized to the frame, with 1 three unit = 1 scene unit at the origin. Add `layer.sprite` to `this.world` (draw order = add order) and call `layer.render()` at the end of `update(t)`. Pose 3D objects from `t` like everything else.
10. **Seamless loops:** state at `t = 0` equals state at `t = duration` (whole numbers of cycles); the video renders `t` in `[0, duration)`.
11. **Pure logic in `logic.ts`** (no Pixi/three import): timings, positions, angles. Test it in `<name>.test.ts` (vitest; `just home="<path>" test` runs the home's tests too). Shared pacing for sound goes here too so picture and sound cannot drift (see `motion-sound`).
12. **Performance:** hundreds of redrawn `Graphics` per frame get slow at 120 fps. Reuse objects, use `ParticleContainer`/sprites for swarms. Always check `just draft` first.

## Done means

`just draft <file> <Scene>` renders, `just still` looks right in `horizontal` and `vertical`, a mid-animation frame was viewed (`just frame`), and `just home="<path>" test` passes. Then follow `motion-review`.
