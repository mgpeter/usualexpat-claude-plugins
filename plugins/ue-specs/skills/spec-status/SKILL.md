---
name: spec-status
description: "Read or change the status of a spec in docs/specs/ through the one validating script: survey, get, set, sync, check, migrate legacy `> Status:` lines, and regenerate a README spec table. Use it instead of editing a spec's frontmatter or status line by hand."
argument-hint: "[survey | get <spec> | set <spec> <status> [--note ...] | sync <spec> | check | migrate [--write] | index]"
---

# Spec status

A spec's status lives in the YAML frontmatter of its `spec.md`, and `spec-status.sh` is the only
thing that writes it. Run the subcommand the user asked for and show its output. With no
argument, run the survey.

Paths below: `BASE` is this skill's base directory (shown when the skill loads).

```bash
bash "$BASE/scripts/spec-status.sh" <subcommand> ...
```

Never edit `status`, `status_note` or the date keys by hand, and never write a `> Status:` line.
If the script refuses a move, report its message; use `--force --note "<why>"` only when the
owner asks for a manual repair.

## The enum

| Value | Meaning | Ticks it implies |
|---|---|---|
| `planning` | Being drafted, or awaiting the owner's review | none expected |
| `ready` | Approved, with tasks written | nothing ticked |
| `in-progress` | At least one task started | some ticked, not every parent |
| `testing` | Every parent task ticked; verification, the batch gate or the commit still to come | every parent ticked |
| `done` | Implemented, verified and committed | every parent ticked |
| `on-hold` | The owner paused it on purpose | any |
| `superseded` | Replaced by another spec or dropped; terminal | any |

There is no spec-level `blocked` or `parked`: those are task markers (`⚠️`, `⏸`) in tasks.md,
and the survey counts them. A dropped spec is `superseded` with a note and no `--by`.

`set` also accepts case and separator variants (`Done`, `IN PROGRESS`, `in_progress`) and these
aliases: `inprogress`, `wip`, `started` → `in-progress`; `complete`, `completed`, `implemented`,
`shipped` → `done`; `draft`, `drafting` → `planning`; `qa`, `verifying` → `testing`; `hold`,
`onhold`, `paused` → `on-hold`; `replaced` → `superseded`. Anything else, such as
`Implemented (2026-12-10)`, fails with exit 2: put the detail in `--note`.

## Frontmatter

```markdown
---
status: in-progress
status_note: "QA pass on the docking HUD still to run"
status_updated: 2026-12-11
approved: 2026-12-11
started: 2026-12-11
depends_on: [2026-11-27-contract-board-and-shipyards]
---
# Spec Requirements Document
```

- `status_note`: what the ticks cannot say (why it is on hold, what QA remains, who approved),
  never progress. Cleared on every status change unless `--note` or `--keep-note` is given.
- `status_updated`: stamped on every change. `approved` on entering `ready`, `started` the first
  time it enters `in-progress`, `completed` on entering `done` (removed if reopened),
  `held_from` while `on-hold`, `superseded_by` from `--by`.
- `depends_on`: written by people, create-spec and batch drafts; a flow list of spec folder
  names. The survey shows the ones not yet `done`.

## Legal transitions

| From | To | Who moves it | Guard |
|---|---|---|---|
| (none) | `planning` | create-spec; batch-runner draft mode | spec.md exists |
| `planning` | `ready` | create-spec after the owner approves; the batch before executing a draft | tasks.md has a parent task |
| `ready` | `planning` | owner (reopened for revision) | nothing ticked |
| `ready` | `in-progress` | execute-tasks, batch-runner, `sync` | tasks.md exists |
| `in-progress` | `testing` | `sync` after each tick | every parent ticked |
| `testing` | `done` | batch orchestrator after verification; execute-tasks' finish step; owner | every parent ticked, spec folder committed |
| `testing` | `in-progress` | `sync`; batch orchestrator when verification fails | an unticked parent, or `--note` |
| `done` | `in-progress` | `sync` after follow-up tasks are added | an unticked parent |
| `planning`, `ready`, `in-progress`, `testing` | `on-hold` | owner | `--note` |
| `on-hold` | its `held_from` | owner: `set <spec> resume` | none |
| any but `superseded` | `superseded` | owner | `--by <folder>` or `--note` |

Anything else exits 2 and lists the legal targets. `--force --note "<why>"` allows any move.

## Subcommands

`<spec>` is a folder path, a folder name under the specs dir, or a unique part of one. `[dir]`
defaults to `docs/specs` (or `$SPEC_STATUS_DIR`).

| Subcommand | Does | Exit |
|---|---|---|
| `survey [dir]` (or no subcommand) | One tab-separated row per spec: `spec status drift progress tasks subtasks blocked parked open_asm high_asm waiting_on last_change` | 0; 1 no specs folder |
| `get <spec> [key]` | The status, or one frontmatter key | 0; 3 no status |
| `set <spec> <status> [--note "..."] [--keep-note] [--by <folder>] [--force]` | Normalise, check the move and its guard, write, stamp dates, print `old -> new` | 0; 2 invalid or illegal |
| `set <spec> resume` | Leave `on-hold` for `held_from` | as above |
| `sync <spec>` or `sync --all [dir]` | Follow the ticks: `ready` with a tick → `in-progress`, every parent ticked → `testing`, an unticked parent under `testing` or `done` → `in-progress`. Never writes `done`; leaves `planning`, `on-hold` and `superseded` alone | 0 |
| `check [dir]` | Read-only: legacy or missing status, invalid value, drift against the ticks, leftover `> Status:` lines, no tasks.md, `depends_on` naming a missing folder | 0 clean; 1 findings |
| `migrate [dir] [--write]` | Convert legacy `> Status:` lines in spec.md and tasks.md to frontmatter. Dry run by default; prints each spec's old lines, new status, note, conflicts, dependency hints and drift | 0; 1 something unmapped |
| `index [dir] [--write FILE \| --check FILE]` | Markdown table of specs (title, status with note, tasks done/total). `--write` replaces the lines between `<!-- spec-index:start -->` and `<!-- spec-index:end -->` in FILE; `--check` exits 1 when that block is stale | 0; 1 stale or no markers |

## Migrating an existing project

1. `migrate` (dry run): read every mapping, the head conflicts and the "possible dependency"
   hints. Fix any unmapped spec by hand with `set <spec> <status> --force --note "..."`.
2. `migrate --write`, then `sync --all` to move statuses that disagree with the ticks.
3. `check` should report nothing. Turn the dependency hints into `depends_on` by hand.
4. Running `migrate` again changes nothing.

## For external callers

Workflow scripts, custom agents and other plugins call the same script and nothing else
(`$UE_SPECS_ROOT` is the installed ue-specs plugin folder):

```bash
bash "$UE_SPECS_ROOT/skills/spec-status/scripts/spec-status.sh" set <spec> done --note "signed off"
```

Inside a ue-specs command the path is `${CLAUDE_PLUGIN_ROOT}/skills/spec-status/scripts/spec-status.sh`;
from another skill of this plugin it is `$BASE/../spec-status/scripts/spec-status.sh`; batch
runners get the absolute path in their brief. An agent without the path can run
`/ue-specs:spec-status set <spec> <status>`. The script needs only bash 3.2, awk, sed and
optionally git.
