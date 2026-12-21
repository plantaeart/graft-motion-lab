---
name: get-context
description: Snapshot of this repo before any work - what it is, the dev environment and tool versions, installed agent skills and every justfile recipe. Use at the start of a session or when unsure which command or skill to use.
---

# Get context

```bash
just context     # same as: sh .agents/skills/get-context/scripts/get-context.sh
```

Prints markdown: the repo's name and README summary, the environment (nix shell loaded?, versions of git, just, node), every skill in `.agents/skills/` with its description, and the justfile recipes. The script is read-only.

- Use the recipes listed; do not guess script paths when a recipe exists.
- "nix shell: not loaded" is fine when the tools are installed another way; otherwise run `direnv allow`.
- Extend the script when this repo gets state worth a snapshot (suites, jobs, pinned versions).
