---
name: motion-design
description: Use when choosing colors, easing, pacing, glow and composition so an animation feels vibrant and professional, especially for short vertical social videos.
---

# Vibrant motion design

## Color

- Dark, saturated background (the palettes in `motionlab/theme.py` already are) with 3-4 neon accents. One accent dominates, others support.
- Keep text pure white or one accent for contrast. Check readability in a `just still` frame.
- Glow builds depth: `fx.glow(shape)` stacks translucent wider strokes behind a stroked shape.

## Easing and timing

Pass `rate_func=` using Manim's rate functions:

| Intent | Use |
| --- | --- |
| Default natural move | `smooth` or `ease_in_out_sine` |
| Entrance with punch | `ease_out_cubic`, `ease_out_expo` |
| Playful overshoot | `ease_out_back` |
| Spring / elastic pop | `ease_out_elastic` |
| Out and return (pulse) | `there_and_back` |
| Continuous orbit / spin | `linear` |

- Hook in the first 0.5s: something must already move or appear.
- Stagger groups with `LaggedStart(lag_ratio=0.08-0.15)`; simultaneous entrances feel flat.
- Entrances 0.4-0.8s, emphasis hits 0.2-0.4s, holds 0.5-1.0s. Snappy beats at 120 BPM land every 0.5s (`timing.beat`).
- Animate the hero, keep everything else calm. Not everything should move at once.

## Composition

- Vertical 9:16: stack elements, large type, center of mass in the middle band, avoid the top 12% and bottom 18%.
- Horizontal 16:9: side by side, use the rule of thirds.
- Text: at most about 6 words per beat; minimum `font_size` 48 for body, 72-110 for titles (short side is 8 units).
- Close with a deliberate final hold (0.5-1s) or a seamless loop.
