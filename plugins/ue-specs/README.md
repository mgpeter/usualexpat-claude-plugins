# ue-specs

A spec-driven workflow for Claude Code. It keeps product context in `docs/product/` and one
dated folder per feature in `docs/specs/`, then works through a spec's tasks with tests first.

| Command | What it does |
|---|---|
| `/ue-specs:plan-product` | New project: writes `mission.md`, `mission-lite.md`, `tech-stack.md`, `roadmap.md` and `decisions.md` into `docs/product/`. |
| `/ue-specs:analyze-product` | Existing codebase: analyses it, asks what is missing, then runs `plan-product` with what it found. |
| `/ue-specs:create-spec` | Writes `docs/specs/YYYY-MM-DD-<name>/` with `spec.md`, `spec-lite.md`, a technical spec (plus database and API specs when needed) and `tasks.md`. Pass a feature idea, or nothing to take the next roadmap item. |
| `/ue-specs:execute-tasks` | Implements the next task of a spec and its sub-tasks, test first, and ticks them off in `tasks.md`. |

Two agents come with it and the commands use them when present:

- `ue-specs:context-fetcher` pulls just the relevant sections of the product and spec docs.
- `ue-specs:test-runner` runs the tests for a task and reports failures without fixing them.

Optional: `docs/standards/best-practices.md` and `docs/standards/code-style.md` in a repo are
read by `execute-tasks` when they exist.
