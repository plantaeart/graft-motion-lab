---
name: motion-brief
description: Use when a request for a new animation is vague or open-ended (no clear format, duration, look or content). Runs a grilling session tailored to motion graphics and writes the agreed brief to briefs/<slug>.md of the home before any scene code.
---

# Motion brief

Turn a fuzzy idea into a precise, renderable brief. Do not write scene code until the brief is confirmed.

## Process

1. Invoke the `grilling` skill (the Skill tool with "grilling") and use the design tree below.
2. Answer yourself anything discoverable: existing animations (`just list`), palettes (`just formats`), prior briefs in `briefs/` of the home. Never ask the user for those.
3. Give a recommended answer for every question so "yes" accepts it.
4. When the frontier is empty and the user confirms, write `briefs/<slug>.md` in the home ("The home" in `AGENTS.md`; never in the Graft) using the template at the bottom.
5. Hand over to `motion-scene-authoring`.

## Design tree (ask in rounds, prerequisites first)

Round 1, delivery (decides everything downstream):
- Where will it be shown? (Reels/TikTok/Shorts = vertical, 30 or 60fps; YouTube/web hero = horizontal; feed post = square)
- Orientation(s) needed, one or both?
- Frame rate: 30 (default for social), 60 (smooth UI/loops), 120 (slow-mo or high-refresh showcase; 4x the render cost of 30).
- Duration in seconds, and does it need to loop seamlessly?

Round 2, content (depends on round 1):
- Exact text, numbers, logos or shapes that must appear.
- Is there audio? BPM and key hit moments to sync to (use `timing.beat`).

Round 3, look and motion (depends on content):
- Palette: neon, sunset, aurora, electric (vibrant), calm (soft pastels), or a custom one added to `motionlab/theme.ts`. Brand content uses `brand-media` instead: it asks for the brand and the degree of imagination.
- Mood and pacing: punchy and snappy, flowing and calm, glitchy, playful.
- Reference animations or a one-line description of the hero moment.

## Brief template

```markdown
# <Title>
- Delivery: <platform>, <orientation(s)>, <fps>, <duration>s, loop: <yes/no>
- Content: <text/shapes/data>
- Audio: <none | bpm + hit times>
- Look: palette <name>, mood <words>
- Hero moment: <one sentence>
- Beats: <timestamp -> what happens>
- Acceptance: <what the reviewer checks>
```
