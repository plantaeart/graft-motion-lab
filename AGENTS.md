# Motion Lab

Code-driven, vibrant motion graphics with [PixiJS](https://pixijs.com) (2D) and [three.js](https://threejs.org) (3D layer). Each animation is a folder `animations/<name>/` of the user's home (below); it exports to vertical, horizontal or square video at 30, 60 or 120 fps through headless Chromium + ffmpeg.

## Environment

Toolchain: nix flake + direnv (`direnv allow`; `just doctor` verifies); the Docker image (`Dockerfile`) provides the same tools. JS deps: `just install` (bun, `bun.lock`). In an agent shell, run `just doctor` first: if it passes, run tool commands as usual; if it fails, prefix them with `direnv exec .` (e.g. `direnv exec . just check`). Dependencies go in `package.json` (via `bun add`), never installed ad hoc.

## The home: where the user's work goes

This Graft's own folder is **replaced on every update**: anything written in it is lost. The user's work lives in a **home**, a folder holding `brands/`, `animations/`, `outputs/` and `briefs/`. Never write inside the Graft (`grafts/graft-motion-lab/` in a chat); the CLI refuses a home there.

**Choose the home before anything else in a chat, and keep it for the whole chat:**

1. A folder the user linked that you can write to (`afe-context/<name>/`, not read only): the folder itself when it already holds a home or is empty, else `<folder>/motion`.
2. The Dev chat's project (`workspace/`) only when the user picked it for this work, or it already holds a home.
3. Otherwise the chat's own `outputs/motion/`. Tell the user once, in plain words, that these creations are **private to this chat and deleted with it**, and offer to move them to a folder they link (`just move`).

**Always pass it**, as an absolute path: `just home="$(realpath <chat folder>/outputs/motion)" render ...` (or `MOTION_HOME`, or `--home <folder>` last on a render). It is created by the first command that writes. Scenes import the library as in the examples (`../../motionlab/fx`, `pixi.js`, `three`); nothing is installed or linked in the home. Without a home only the tracked examples render.

**End every finished render with the chat block**, so the user sees it in your reply. Paths are as this chat names them (`outputs/motion/outputs/...`, `workspace/...`, `afe-context/<name>/...`), at most 12, finished files only:

````
```afe:graft-motion-lab/creations-show
{"paths": ["outputs/motion/outputs/acme/Intro_square_30fps.mp4"]}
```
````

`just move <from-home> <to-home> [brand]` moves a brand (its folder, its renders, the animations they used) or everything. It copies, checks, then deletes; when it lists conflicts nothing was moved: show them to the user. Each output folder holds `motion-renders.json`, how each file was made, written by the CLI: never edit it.

## Commands (justfile)

`just` lists all recipes. Most used: `just context`, `just move <from> <to> [brand]`, `just new <name>`, `just preview <file> <Scene> [fmt]`, `just draft <file> <Scene> [fmt]`, `just still ...`, `just render <file> <Scene> <fmt> <fps>`, `just both`, `just matrix`, `just final <file> <Scene> <fmt> <fps>` (video + sound), `just sfx|audio|mux|loudness|spectrogram`, `just probe|contact|frame <video>`, `just check` (tsc + oxlint + vitest), `just verify [--e2e]` (adds vite build, optional real draft render), `just test-ui` (component tests of the Creations module; needs an AFE checkout).

## Layout

- `motionlab/` reusable helper library only (TypeScript): `formats`, `theme`, `timing`, `render` (pure planning), `brand` (pure brand.json parsing), `audio`, `sound` (pure/Node-side), `fx`, `brand-assets`, `scene`, `three`, `player` (browser entry), `exporter`, `home` (which folder a command works in), `home-imports`, `record-file`, `move`, `cli` (Bun). Nothing specific to one animation belongs here. Only `fx`, `brand-assets`, `scene`, `three` and `player` import Pixi/three (browser side); the rest is pure and unit-tested.
- `core/` pure code shared by the CLI and the Creations module: reading folders, the render record and its fingerprint, brands and renders of a home, messages. `ui/components/` + `ui/locales/` the module itself (page, Toolbox tool, chat block), declared in `afe.yaml`; every visible text is a key in both locale files.
- `player.html` + `vite.config.ts`: the page the preview and the exporter load.
- `animations/<name>/` (in the home, or the examples here): `scene.ts` (exported `MotionScene` classes), optional `logic.ts` (pure math/timing, no Pixi), optional `sound.ts` (`TRACKS`, pure-TS synthesis), `<name>.test.ts`. Only `animations/hello_vibrant/` (2D), `animations/cube_orbit/` (2D + 3D + sound) and `animations/brand_showcase/` (brand scene) are tracked in git: the examples. Never reference another one from shared code, tests, docs or skills. `just new <name>` scaffolds one in the home.
- `tests/` vitest for the reusable library and skills (animation tests live in their folder). Add a test with any new pure logic.
- `outputs/` renders (of the home; the ones here are of the examples, gitignored). `briefs/` agreed animation briefs (of the home). `legacy/` old Manim/Python sources kept locally for porting (gitignored, delete when done).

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
- `afe-commit`: one-line commit message plus the commit/push/PR commands (copied from system-prompt-switch; only when the user asks).

All agent capabilities (skills and their scripts) live in `.agents/skills`; there is no top-level `scripts/`.

## Workflow

Every feature, bug fix or refactor request starts with **analysis + grilling + plan**: gather context (`just context`), grill the open decisions with the `grilling` skill (rounds, a recommended answer per question), then present an analysis and a step-by-step plan and **STOP** until the user validates it. Only then implement (tests first), verify, and report. Trivial one-line changes the user asks for explicitly are exempt.

## Brand media

Brand content (logo reveals, social loops, GIFs, covers) is rendered from `brands/<slug>/` of the home: `brand.json` (declared colour roles, copy, asset paths) plus `assets/` (logos svg/png, fonts, audio). Only `brands/example/` is in the Graft.

- `just brand <slug> <file> [Scene]` renders the whole kit (mp4 per format, GIF, WebP, stills, sound) to `outputs/<slug>/`; `just brand-check <slug>` validates a brand.
- Single renders: add `--brand <slug>` to any render, plus `--gif`, `--webp`, `--still --at <s>`, `--max-width`, `--max-bytes`.
- With `--brand`, `this.palette` holds the brand colours and `this.brand` the name, copy, logos and fonts. Scenes still live in `animations/<name>/`.
- A brand without a logo: use the `afe-logo-creator` skill, export the chosen SVGs into `brands/<slug>/assets/`.
- Agent workflow and the catalogue of asset kinds: `brand-media` skill.

## Rules

- Never write inside the Graft; every command gets the home.
- A scene is a pure function of time: `update(t)` only, never clocks, tickers or randomness. Time in seconds, never frames. Layout via `fx.orient`/`this.safe`, never one-orientation coordinates (units: short side = 8, y down).
- Create display objects once in `build()`, mutate them in `update(t)`. Always look at a mid-animation frame, not only the first and last.
- Tweakable values are constants at the top of each scene.
- No Python/Manim anywhere: there is no fallback renderer.
- Draft before final. Run `just check` before finishing.
