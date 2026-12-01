---
name: motion-design
description: Use when choosing colors, easing, pacing, glow and composition so an animation feels vibrant and professional, especially for short vertical social videos.
---

# Vibrant motion design

## Color

- Dark, saturated background (the palettes in `motionlab/theme.ts` already are) with 3-4 neon accents. One accent dominates, others support.
- Keep text pure white or one accent for contrast. Check readability in a `just still` frame.
- Glow builds depth: `fx.drawGlowCircle` / `fx.glowDot` stack translucent wider strokes behind a shape.

## Easing and timing

Shape progress with `timing.progress(t, start, duration)` and an easing from `motionlab/timing.ts`:

| Intent | Use |
| --- | --- |
| Default natural move | `easeInOutCubic` |
| Entrance with punch | `easeOutCubic` |
| Playful overshoot | `easeOutBack` |
| Out and return (pulse) | `Math.sin(Math.PI * k)` |
| Continuous orbit / spin | no easing (linear in `t`) |

- Hook in the first 0.5s: something must already move or appear.
- Stagger groups with `timing.lagged(i, n, 0.08-0.15)`; simultaneous entrances feel flat.
- Entrances 0.4-0.8s, emphasis hits 0.2-0.4s, holds 0.5-1.0s. Snappy beats at 120 BPM land every 0.5s (`timing.beat`).
- Animate the hero, keep everything else calm. Not everything should move at once.

## Composition

- Vertical 9:16: stack elements, large type, center of mass in the middle band, avoid the top 12% and bottom 18%.
- Horizontal 16:9: side by side, use the rule of thirds.
- Text: at most about 6 words per beat; minimum `fontSize` 48 for body, 72-110 for titles (short side is 8 units).
- Close with a deliberate final hold (0.5-1s) or a seamless loop.
