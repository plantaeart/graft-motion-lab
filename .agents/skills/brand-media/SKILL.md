---
name: brand-media
description: Use when the user wants brand content for social media or a website - a logo reveal, an animated post, a looping GIF, a cover or banner, or a whole brand kit - or wants to set up a brand (colours, logos, fonts) in brands/<slug>/.
---

# Brand media

Brand content runs through the same pipeline as every other animation: a scene in `animations/<name>/` reads `this.brand` and `this.palette`, and `--brand <slug>` renders it with the brand's colours, logos and fonts. Brand data lives in `brands/<slug>/` (see `references/brand-json.md`); the kinds of asset users ask for are in `references/kinds.md`.

## Process

1. **Brand first.** `ls brands/`. No brand yet: create `brands/<slug>/brand.json` from what the user gives you. Never invent a colour: when the brand lacks a role (background, text, another accent), ask whether you may create a variant, then write the approved value into `brand.json`. `just brand-check <slug>` validates it.
2. **Logo.** No logo: use the `afe-logo-creator` skill (variants, gallery, the user ticks), export the chosen SVGs into `brands/<slug>/assets/` and list them under `logos`. Never draw a logo inside a scene.
3. **Brief.** Invoke `motion-brief` and add two questions: which kind of asset (suggest from `references/kinds.md`, one line each, with the format it needs) and the degree of imagination: faithful (logo and colours, minimal motion), creative (shapes and transitions around the logo), wild (the brand is a starting point). Write both into the brief.
4. **Scene.** Follow `motion-scene-authoring`. Read `this.brand` (name, copy, fonts, logos) and `this.palette`; `brandLogo(this.logos.primary, width)` returns a centred sprite. Throw when `this.brand` is missing, so the scene cannot render without a brand. `animations/brand_showcase/scene.ts` is a working example.
5. **Look.** `just still <file> <Scene> <fmt> --brand <slug>` in every format the brief names, plus a mid-animation frame with `--at <seconds>`. Open the images.
6. **Kit.** `just brand <slug> <file> [Scene]` writes `outputs/<slug>/`: mp4 (+ sound), GIF, WebP and a still per format. Single assets: `just render <file> <Scene> <fmt> <fps> --brand <slug> --gif --webp`, `just still <file> <Scene> <fmt> --brand <slug> --at 1.2`.
7. **Review.** `motion-review` on the mp4 and the GIF.

## Rules

- No brand colour, name or logo path hardcoded in a scene: read `this.palette` and `this.brand`.
- Brand folders are never committed: they hold client logos and fonts.
- Keep the logo and text inside `this.safe` in every format; in `banner` that is the platform's central band.
- GIF and WebP are silent. Only the mp4 carries sound: `sound.ts` next to the scene, otherwise the `audio` file of the brand.
- A looping asset must loop seamlessly (state at `t = 0` equals state at `t = duration`); a reveal ends on a hold, and `stillAt` in `brand.json` picks the frame the kit exports.
