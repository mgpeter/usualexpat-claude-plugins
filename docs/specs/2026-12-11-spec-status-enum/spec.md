---
status: done
status_updated: 2026-12-12
approved: 2026-12-11
completed: 2026-12-12
---
# Spec Requirements Document

> Spec: One status enum for ue-specs specs
> Created: 2026-12-11

## Overview

Replace the free-text `> Status:` line in spec.md and tasks.md with a status enum held in spec.md's YAML frontmatter, written only through one validating script that every ue-specs command, skill and agent calls. Legacy statuses migrate with a normaliser, and the status survey, the batch and spec-watcher read the enum and flag specs whose status disagrees with their ticked tasks.

## User Stories

### Status stays true without hand edits

As a project owner running specs through `/ue-specs:batch` or `/ue-specs:execute-tasks`, I want each spec's status to move by itself as its tasks are started, finished, verified and committed, so that I never find a spec marked `Ready` with three of five tasks done.

The commands and agents call `spec-status.sh` at each lifecycle point (draft written, tasks approved, first task started, last task ticked, verified and committed). The script refuses values outside the enum and moves that contradict the ticks, so an agent cannot write `Implemented (2026-12-10)` or `Ready for Implementation (after X)` any more.

### One sanctioned way for other callers

As the author of a project Workflow script or a custom agent, I want a single command to set a spec's status, so that my orchestration writes the same values as the plugin.

The caller runs `spec-status.sh set <spec> done --note "..."` or asks an agent to run `/ue-specs:spec-status`. Bad values fail with an error that lists the valid ones; case and spelling variants (`Done`, `in progress`, `In-Progress`) are normalised.

### Migrate an existing project

As the owner of a repo with dozens of legacy specs, I want to convert every status in one command and see what changed, so that the switch costs minutes and loses no information.

`spec-status.sh migrate docs/specs` prints, per spec, the old line, the new status and the note it keeps, and lists anything it could not map. `--write` applies it. Running it again changes nothing.

## Spec Scope

1. **Status enum and frontmatter** - spec.md carries `status`, `status_note`, `status_updated` and lifecycle dates in YAML frontmatter, with `planning`, `ready`, `in-progress`, `testing`, `done`, `on-hold` and `superseded` as the only values, and tasks.md drops its status line.
2. **Status script** - `spec-status.sh` gains `get`, `set`, `sync`, `check`, `migrate` and `index` subcommands that validate, normalise, enforce legal transitions and stamp dates; the survey shows declared status next to tick progress and a drift flag.
3. **Every touchpoint calls the script** - create-spec, execute-tasks, the batch skill (survey, run, verify, review, resume) and the batch-runner agent set status only through the script, at the transitions the technical spec assigns them.
4. **Migration and index tables** - `migrate` maps legacy free-text statuses to the enum plus a note and dates, dry-run by default, and `index` regenerates or checks a marked spec table in a README.
5. **spec-watcher reads the enum** - spec-watcher parses the frontmatter first (blockquote as fallback), shows and edits the seven values, and updates its drift rules, gate tokens and JSON output.

## Out of Scope

- The batch file's own `Status:` (`running`, `paused`, `awaiting-review`, `done`) and batch item states: they describe a run, not a spec
- Task-level markers in tasks.md (`⚠️` blocked, `⏸` parked, `(assumed: A<n>)`): they stay as they are and the survey keeps counting them
- Inferring `depends_on` from prose such as "after the NPC traffic spec": the migrator keeps that text as a note and reports it for a human to turn into folder names
- Migrating solar-system-operator or any other project's specs: this spec ships the migrator, and running it there is a separate change in that repo
- Changes to plan-product, analyze-product, roadmap.md or decisions.md

## Expected Deliverable

1. Running `spec-status.sh migrate --write` on a copy of solar-system-operator's docs/specs converts all 19 specs to frontmatter, removes the tasks.md status lines, maps every legacy value in the test table, and a second run reports no changes.
2. A batch run on a sample repo moves a spec `ready` → `in-progress` → `testing` → `done` with no hand edits, and `spec-status.sh check` reports no drift afterwards; a hand-written invalid status makes `check` exit non-zero.
3. The setter and normaliser test suite (valid, invalid, case variants, legal and illegal transitions, every legacy example from the brief) passes in CI, and spec-watcher shows the new values and drift for a migrated folder.

## Spec Documentation

- Technical Specification: @docs/specs/2026-12-11-spec-status-enum/sub-specs/technical-spec.md
- Tasks: @docs/specs/2026-12-11-spec-status-enum/tasks.md
