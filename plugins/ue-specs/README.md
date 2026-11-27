# ue-specs

A spec-driven workflow for Claude Code. It keeps product context in `docs/product/` and one
dated folder per feature in `docs/specs/`, then works through a spec's tasks with tests first.

| Command | What it does |
|---|---|
| `/ue-specs:plan-product` | New project: writes `mission.md`, `mission-lite.md`, `tech-stack.md`, `roadmap.md` and `decisions.md` into `docs/product/`. |
| `/ue-specs:analyze-product` | Existing codebase: analyses it, asks what is missing, then runs `plan-product` with what it found. |
| `/ue-specs:create-spec` | Writes `docs/specs/YYYY-MM-DD-<name>/` with `spec.md`, `spec-lite.md`, a technical spec (plus database and API specs when needed) and `tasks.md`. Pass a feature idea, or nothing to take the next roadmap item. |
| `/ue-specs:execute-tasks` | Implements the next task of a spec and its sub-tasks, test first, and ticks them off in `tasks.md`. |
| `/ue-specs:batch` | Runs many specs in one unattended batch. Takes spec names, a document, prose, or nothing (then it reports each spec's status and proposes the next batch). A short wizard sets the options; agents then draft and implement without asking, test every task, and log each question they had to answer themselves for review at the end. |

Three agents come with it and the commands use them when present:

- `ue-specs:context-fetcher` pulls just the relevant sections of the product and spec docs.
- `ue-specs:test-runner` runs the tests for a task and reports failures without fixing them.
- `ue-specs:batch-runner` drafts or implements one spec inside a batch, without a human.

## Batch

`/ue-specs:batch` with no argument shows a status table of every spec (tasks done, blocked,
parked, open assumptions) and proposes what to run next. It also accepts `status`, `review`
and `resume`.

The wizard asks four things: the queue, how far testing goes (auto per spec, full with UI/e2e,
or unit-first), what to do with high-risk questions (assume, park the task, or stop), and git
(batch branch with a commit per task, a worktree per spec, one commit per spec, or none).

What it writes:

- `docs/batches/YYYY-MM-DD-<name>.md`: options, test baseline, the queue with each spec's
  result, a log and the review outcome. It is the batch's state, so `resume` works from a new
  session.
- `docs/specs/<spec>/assumptions.md`: each question an agent answered itself, with its risk,
  what it assumed, why, what it touched and how to undo it. Tasks that rely on one are marked
  `(assumed: A<n>)` in `tasks.md`.

At review you keep, switch or defer each assumption. A switched one becomes a rework task under
"Follow-ups from batch review" in that spec's `tasks.md`, which the next batch picks up first.
The batch never pushes, merges or opens a pull request.

Optional: `docs/standards/best-practices.md` and `docs/standards/code-style.md` in a repo are
read by `execute-tasks` when they exist.
