# Contributing

1. Branch from `main`; one change per pull request.
2. Run the project's own checks before pushing (see the README); CI runs the same ones, except `just test-ui` (the Creations components): it renders them with AFE's own building blocks, so it needs an [AFE](https://github.com/plantaeart/agent-for-everyone) checkout with its packages installed, at `../../agent-for-everyone` or in `AFE_DIR`. Run it when you touch `ui/` or `core/`, and `afe check`.
3. Commit message: one line, `type: summary` (`feat`, `fix`, `refactor`, `chore`, `docs`).
4. Fill the pull request template (WHAT / HOW). `main` takes squash or rebase merges once the checks are green and every review thread is resolved.
