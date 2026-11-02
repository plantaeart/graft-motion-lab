---
name: motion-verify
description: Use before declaring any change done. Runs the deterministic gate (ruff lint, pytest unit tests, optional real draft render) and reports PASS/FAIL with the first failure.
---

# Verify

`just verify` = lint + unit tests. `just verify --e2e` also renders a real draft still of `animations/hello_vibrant/scene.py` (needs manim: if `just doctor` fails in your shell, run `direnv exec . just verify --e2e`).

This project has no type checker and no build step: Python is linted with ruff and tested with pytest (which includes ffmpeg script tests and `tests/test_render_integration.py`).

On FAIL: fix the cause shown, rerun. For more detail run `just test -x --tb=short` or `just test -v tests/<file>`. A green gate does not replace looking at a mid-animation frame (`motion-review`).
