---
name: motion-verify
description: Use before declaring any change done. Runs the deterministic gate (typecheck, oxlint, vite build, vitest, optional real draft render) and reports PASS/FAIL with the first failure.
---

# Verify

`just verify` = `tsc --noEmit` + `oxlint --deny-warnings` + `vite build` + `vitest`. `just verify --e2e` also renders a real draft of `hello_vibrant` (vertical, checks 540x960) and a `cube_orbit` still (3D path); it needs Chromium and ffmpeg (if `just doctor` fails in your shell, run `direnv exec . just verify --e2e`).

On FAIL: fix the cause shown, rerun. For more detail run `just test` with a file (`just test tests/audio.test.ts`). `just check` runs typecheck + lint + tests without the build.

A green gate does not replace looking at a mid-animation frame (`motion-review`).
