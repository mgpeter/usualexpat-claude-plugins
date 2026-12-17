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
| `/ue-specs:spec-status` | Reads or changes a spec's status through the one validating script: `survey`, `get`, `set`, `sync`, `check`, `migrate` and `index`. See [Status](#status). |

Three agents come with it and the commands use them when present:

- `ue-specs:context-fetcher` pulls just the relevant sections of the product and spec docs.
- `ue-specs:test-runner` runs the tests for a task and reports failures without fixing them.
- `ue-specs:batch-runner` drafts or implements one spec inside a batch, without a human.

## Batch

`/ue-specs:batch` with no argument shows a status table of every spec (declared status, drift
against the ticks, tasks done, blocked, parked, open assumptions) and proposes what to run
next. It also accepts `status`, `review` and `resume`.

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

With a commit per task, each parent task is committed as soon as its tests pass and the spec's
status is synced after every tick, so an aborted batch loses at most the task in flight. To run
a batch as a Workflow script instead, follow
[`skills/batch/references/batch-workflow.md`](skills/batch/references/batch-workflow.md): it
declares `meta.plan` for the [`ue-workflows`](../ue-workflows) view, keeps the per-task commits
and ends each spec with a gate agent.

## Status

Each spec's status is one of seven values, held in the YAML frontmatter of its `spec.md`:

```markdown
---
status: in-progress
status_note: "QA pass on the docking HUD still to run"
status_updated: 2026-12-11
approved: 2026-12-11
started: 2026-12-11
---
```

`planning` → `ready` → `in-progress` → `testing` → `done` is the lifecycle; `on-hold` (paused
by the owner, with a note) and `superseded` (replaced or dropped) are side states. tasks.md has
no status line: its ticks are the truth for task progress, and `⚠️` blocked and `⏸` parked
stay task markers.

Only `skills/spec-status/scripts/spec-status.sh` writes the status. It refuses values outside
the enum and moves the ticks contradict, stamps the dates, and keeps detail in `status_note`.
Who moves what:

| Move | Made by |
|---|---|
| none → `planning` | `create-spec` after writing spec.md; `batch-runner` drafts |
| `planning` → `ready` | `create-spec` after the owner approves and tasks.md is written; the batch, for drafts it executes |
| `ready` → `in-progress` | `execute-tasks` and `batch-runner` at the first task |
| `in-progress` → `testing` | `sync`, run after every ticked parent task |
| `testing` → `done` | the batch after verifying and finding the commits; `execute-tasks` after the full suite, the commit and your confirmation |
| back to `in-progress` | `sync` when an unticked task appears; the batch when verification fails |
| `on-hold`, `superseded`, repairs | you, with `/ue-specs:spec-status set <spec> ...` |

Workflow scripts and custom agents set a status the same way:
`spec-status.sh set <spec> done --note "..."`. `check` reports drift between status and
ticks and exits non-zero, which suits CI.

### Migrating an existing project

Specs written before 2.0.0 carry a free-text `> Status:` line in spec.md and tasks.md.
`/ue-specs:spec-status migrate` prints, for each spec, the old lines, the new status, the note
it keeps and anything it could not map, without writing. Then:

1. `migrate --write` converts them (running it again changes nothing).
2. `sync --all` moves statuses that disagree with the ticks.
3. `check` should report nothing. Turn its "possible dependency" hints into `depends_on` by hand.

To keep a spec table in a README current, add `<!-- spec-index:start -->` and
`<!-- spec-index:end -->` once, then run `index --write README.md`; the batch runs
`index --check` when it finds the markers.

Optional: `docs/standards/best-practices.md` and `docs/standards/code-style.md` in a repo are
read by `execute-tasks` when they exist.
