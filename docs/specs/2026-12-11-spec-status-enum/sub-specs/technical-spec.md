# Technical Specification

This is the technical specification for the spec detailed in @docs/specs/2026-12-11-spec-status-enum/spec.md

## Technical Requirements

### 1. The enum

Seven values. Five form the lifecycle the owner proposed; two are owner-only side states.

| Value | Meaning | Ticks it implies |
|---|---|---|
| `planning` | Being drafted, or awaiting the owner's review | none expected |
| `ready` | Approved, with tasks written | no parent or sub-task ticked |
| `in-progress` | At least one task started | some ticked, not every parent |
| `testing` | Every parent task ticked; QA, verification, the batch gate or the commit still to come | every parent ticked |
| `done` | Implemented, verified and committed | every parent ticked |
| `on-hold` | The owner paused it on purpose (waiting on another spec, a decision, an outside party) | any |
| `superseded` | Replaced by another spec or dropped; terminal | any |

No spec-level `blocked` or `parked`. Those are facts about tasks (`⚠️`, `⏸` in tasks.md), they come and go within one run, and a spec-level copy would hide where in the lifecycle the spec is. The survey keeps counting them per spec. `on-hold` covers the case the task markers cannot: a human decision to stop a spec as a whole. The name avoids `parked`, which already means a task waiting on an assumption.

A dropped spec is `superseded` with a note and no `superseded_by`.

### 2. Format

spec.md starts with YAML frontmatter, which is the single source of truth. The blockquote header keeps `> Spec:` and `> Created:` and loses `> Status:`. GitHub and most Markdown viewers render frontmatter as a table at the top, so humans still see the status.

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

> Spec: Station hulls and safe approach
> Created: 2026-12-11
```

| Key | Written by | Rule |
|---|---|---|
| `status` | the script only | one of the seven values, lowercase |
| `status_note` | the script, from `--note` | what the ticks cannot say: why it is on hold, what QA remains, who approved. Not progress ("tasks 1 to 3 done"): the survey derives that. Cleared on every status change unless `--note` or `--keep-note` is given, so a note cannot outlive its status |
| `status_updated` | the script | `date +%F` on every change |
| `approved` | the script, on entering `ready` | kept afterwards |
| `started` | the script, on entering `in-progress` the first time | kept afterwards |
| `completed` | the script, on entering `done` | removed if the spec is reopened |
| `held_from` | the script, on entering `on-hold` | the status to return to; removed on leaving `on-hold` |
| `superseded_by` | the script, from `--by` | a spec folder name |
| `depends_on` | humans, create-spec, batch-runner drafts | YAML flow list of spec folder names; the survey shows unfinished ones |

Format rules the script keeps when it writes:

- Flat `key: value` lines only, between a `---` first line and the next `---`. Unknown keys are kept in place.
- Empty keys are omitted, never written blank.
- `status_note` is always double-quoted, with `"` and `\` escaped. Other values are bare.
- Line endings are preserved (CRLF files stay CRLF). Writes go to a temp file in the same folder, then `mv`.

tasks.md has no status line. Its header is `# Spec Tasks`, then the task list. Ticks stay the truth for task progress; spec.md's frontmatter is the truth for the spec.

### 3. Legal transitions and who owns them

| From | To | Owner | Guard the script checks |
|---|---|---|---|
| (none) | `planning` | create-spec step 6; batch-runner draft mode | spec.md exists |
| `planning` | `ready` | create-spec step 12, after the owner approves; batch orchestrator before executing a draft when `drafts=execute` | tasks.md has at least one parent task |
| `ready` | `planning` | owner (spec reopened for revision) | nothing ticked |
| `ready` | `in-progress` | execute-tasks at the start of its first task; batch-runner at the start of execute mode; `sync` once anything is ticked | tasks.md exists |
| `in-progress` | `testing` | `sync`, called after each tick by execute-tasks and the batch-runner | every parent task ticked |
| `testing` | `done` | batch orchestrator after its verification passes and the runner's commits exist; execute-tasks' finish step after the full suite passes, the work is committed and the user confirms; owner | every parent task ticked, `git status` clean for the spec folder |
| `testing` | `in-progress` | `sync` when an unticked parent appears; batch orchestrator when its verification fails | an unticked parent, or `--note` with the failure |
| `done` | `in-progress` | `sync` after batch review appends "Follow-ups from batch review" tasks (reopen) | an unticked parent |
| `planning`, `ready`, `in-progress`, `testing` | `on-hold` | owner | `--note` required |
| `on-hold` | the `held_from` value | owner, `set <spec> resume` | none |
| any but `superseded` | `superseded` | owner | `--by <folder>` or `--note` required |

Anything else fails with exit 2 and the legal targets from the current status. `--force --note "<why>"` permits any value from any status, for manual repair; the note is required so the reason is on record.

### 4. `spec-status.sh`

Moves from `skills/batch/scripts/spec-status.sh` to a new skill, `skills/spec-status/scripts/spec-status.sh`, since status is no longer a batch concern. The old path is deleted.

`skills/spec-status/SKILL.md` makes it user-invocable as `/ue-specs:spec-status [subcommand ...]`, documents the enum and the transition table above, and is where external callers are pointed. Skills reach the script through their base directory (`$BASE/../spec-status/scripts/spec-status.sh`); the batch orchestrator passes its absolute path to runners in the brief; commands use `${CLAUDE_PLUGIN_ROOT}/skills/spec-status/scripts/spec-status.sh` if Claude Code substitutes that variable in command files (check in task 3), otherwise they invoke the `ue-specs:spec-status` skill.

`<spec>` below is a folder path, a folder name under the specs dir, or a unique partial name. `[dir]` defaults to `docs/specs`.

| Subcommand | Does | Exit |
|---|---|---|
| `survey [dir]` (also the bare form `spec-status.sh [dir]`, as today) | One tab-separated row per spec, columns below | 0; 1 if no specs folder |
| `get <spec> [key]` | Prints the status, or one frontmatter key | 0; 3 if the spec has no frontmatter status |
| `set <spec> <value> [--note "..."] [--keep-note] [--by <folder>] [--force]` | Normalises the value, checks the transition and its guard, writes the frontmatter, stamps dates, prints `old -> new` | 0; 2 invalid value or illegal move |
| `set <spec> resume` | Leaves `on-hold` for `held_from` | as above |
| `sync <spec> \| --all [dir]` | Moves status forward or back to match the ticks: `ready` + a tick → `in-progress`; `in-progress` + every parent ticked → `testing`; `testing`/`done` + an unticked parent → `in-progress`. Never writes `done`, `planning`, `on-hold` or `superseded`, and leaves `planning`, `on-hold` and `superseded` specs alone. Prints each change | 0 |
| `check [dir]` | Read-only. Reports, per spec: no frontmatter status (legacy, "run migrate"), value outside the enum, drift between status and ticks (the `sync` rules, plus `planning` with ticks), a leftover `> Status:` line in spec.md or tasks.md, `ready` or later without tasks.md, `depends_on` naming a missing folder | 0 clean; 1 any finding |
| `migrate [dir] [--write]` | Legacy conversion (section 6). Dry run by default | 0; 1 if anything was unmapped |
| `index [dir] [--write FILE \| --check FILE]` | Spec table from frontmatter (section 7) | 0; 1 on `--check` drift |

Value normalisation for `set`: trim, lowercase, spaces and underscores to hyphens, then these aliases: `inprogress`, `wip`, `started` → `in-progress`; `complete`, `completed`, `implemented`, `shipped` → `done`; `draft`, `drafting` → `planning`; `qa`, `verifying` → `testing`; `hold`, `onhold`, `paused` → `on-hold`; `replaced` → `superseded`. Anything else, including free text with extra words such as `Implemented (2026-12-10)`, fails with:

```
spec-status: 'Implemented (2026-12-10)' is not a status.
Valid: planning, ready, in-progress, testing, done, on-hold, superseded.
Put detail in --note.
```

Survey columns become:

```
spec  status  drift  progress  tasks  subtasks  blocked  parked  open_asm  high_asm  waiting_on  last_change
```

- `status`: the frontmatter value, or `legacy` when the spec still has only a `> Status:` line, or `invalid`.
- `drift`: `-`, or a short reason (`ticks say in-progress`, `legacy line in tasks.md`).
- `progress`: replaces today's `state` and is computed from ticks as today, with values renamed to `no-tasks`, `none`, `some`, `all` so they cannot be confused with status values.
- `waiting_on`: `depends_on` entries whose status is not `done`, comma-separated, or `-`.

Portability: macOS `/bin/bash` 3.2 (no associative arrays, no `${var,,}`, no `mapfile`), BSD and GNU `awk`, `sed` and `date`, no `sed -i`, no jq, yq or Python. Git is optional, as today.

### 5. Touchpoints

| File | Change | Transitions it makes |
|---|---|---|
| `commands/create-spec.md` | Step 6 template drops `> Status: Planning`; after writing spec.md, run `set <spec> planning`. Step 12 template has no status line; after tasks.md is written (which follows the owner's approval in step 11), run `set <spec> ready`. Add both to the final checklist. Optional `depends_on` when the spec builds on another | none → `planning` → `ready` |
| `commands/execute-tasks.md` | New first step: read `get <spec>`; `planning` → stop and ask the owner to approve it first; `on-hold` or `superseded` → stop and say so; `ready` → `set in-progress`. Step 7: after ticking, run `sync <spec>`. New final step: when the status is `testing`, run the full suite, offer to commit, and once committed and confirmed by the user run `set <spec> done` | `ready` → `in-progress` → `testing` → `done` |
| `skills/batch/SKILL.md` | Script path. Survey table gains Status and Drift columns. Proposal order: specs in `testing` (verify and close) first, then follow-ups, `in-progress`, `ready` (oldest first, `waiting_on` empty), roadmap drafts. `planning` specs and anything drifted go under "needs the human". Step 6 runs `check` on the queue and reports drift before starting. Brief gains `Status script: <absolute path>`. Before executing a spec drafted in this batch with `drafts=execute`: `set ready --note "approved through batch <id> wizard"`. Verification: passed and commits exist → `set done`; `git=none` → leave `testing` with note "uncommitted, batch <id>"; failed → `set in-progress --note "<failure>"`. Step 9: after appending follow-ups, `sync` the spec. Step 10: the closing survey shows drift | `planning` → `ready`; `testing` → `done` or `in-progress`; reopen via `sync` |
| `agents/batch-runner.md` | Draft mode: `set planning --note "drafted by batch <id>, awaiting review"` after writing spec.md. Execute mode: `set in-progress` at the start (from `ready`), `sync` after each parent task. Never sets `done`, never edits frontmatter or a `> Status:` line by hand. Report gains `- **Status:** <before> -> <after>` | none → `planning`; `ready` → `in-progress` → `testing` |
| `skills/spec-status/SKILL.md` (new) and `scripts/spec-status.sh` (moved) | Section 4 | all, for owners and external callers |
| `plugins/ue-specs/README.md` | Status section: the enum, the lifecycle, who moves what, `/ue-specs:spec-status`, how to migrate an existing project | |
| `plugins/ue-specs/.claude-plugin/plugin.json` | 1.1.0 → 2.0.0: spec and tasks file formats change, and older spec-watcher builds will not read the new status | |
| `.github/workflows/ci.yml` | New step running the script tests on ubuntu-latest, and a macos-latest job running them under `/bin/bash` 3.2 | |

Nothing else in this repo parses spec statuses: plan-product's `Status: Accepted` belongs to decisions.md, the batch file's `Status` belongs to the run, and ue-herdr's statuses are agent states.

### 6. Migration

`migrate` reads spec.md's `> Status:` line, and tasks.md's if present, and writes frontmatter. It never touches a spec that already has a frontmatter `status` beyond removing leftover `> Status:` lines.

Parsing a legacy value: the head is the text before the first `(` or `;`, lowercased and trimmed; the parenthesis is split on `;` into items.

| Head | Status |
|---|---|
| planning, planned, draft, proposed | `planning` |
| ready, ready for implementation, approved | `ready` |
| in progress, in-progress, wip, started | `in-progress` |
| testing, qa, verifying, in review | `testing` |
| implemented, complete, completed, done, shipped | `done` |
| on hold, paused, parked | `on-hold` |
| superseded, replaced, obsolete, cancelled, dropped | `superseded` |
| anything else | unmapped: reported, file left alone, exit 1 at the end |

Items: a bare date fills the status's own date key (`completed` for `done`, `approved` for `ready`, `started` for `in-progress`); `reviewed <date>`, `approved <date>` and `approved by the owner <date>` fill `approved`; `implemented <date>` fills `completed`; every other item goes into `status_note`, joined with `; `. Items with `after `, `before ` or `queued` are also reported as "possible dependency: set depends_on by hand".

When both files have a line, spec.md's head decides the status, tasks.md's items fill empty date keys and are appended to the note unless already there, and a head conflict is reported. Both `> Status:` lines are removed. `status_updated` is set to the migration date. After mapping, the `check` drift rules run and their findings are reported, but not fixed: `sync --all` does that as a separate, visible step.

Output, dry run and `--write` alike:

```
2026-11-27-cargo-mass-and-properties
  spec.md   Ready for implementation (reviewed 2026-11-27)
  tasks.md  Ready for Implementation (queued after repositioning guidance and station hulls)
  ->        status: ready  approved: 2026-11-27
            note: "queued after repositioning guidance and station hulls"
  hint      possible dependency: set depends_on by hand
19 specs: 19 mapped, 0 unmapped, 0 already migrated. Dry run: nothing written (use --write).
```

Test cases (the brief's examples plus the remaining shapes in solar-system-operator):

| # | File | Legacy | Expected |
|---|---|---|---|
| 1 | spec | `Ready for implementation (reviewed 2026-11-27)` | `ready`, approved 2026-11-27, no note |
| 2 | spec | `Implemented (2026-12-10)` | `done`, completed 2026-12-10 |
| 3 | spec | `Implemented (2026-12-03; reviewed 2026-11-29)` | `done`, completed 2026-12-03, approved 2026-11-29 |
| 4 | spec | `Implemented` | `done`, no dates, no note |
| 5 | spec | `In progress (approved 2026-12-11; tasks 1 to 3 done, ...)` | `in-progress`, approved 2026-12-11, note "tasks 1 to 3 done, ..." |
| 6 | tasks | `Complete (QA fixes of 2026-12-10 applied and verified)` | line removed, note gains "QA fixes of 2026-12-10 applied and verified" |
| 7 | tasks | `Ready for Implementation (after the contract board spec)` | line removed, note gains "after the contract board spec", dependency hint |
| 8 | tasks | `Complete (2026-12-10; the owner signed off the final build)` | completed 2026-12-10 if empty, note gains "the owner signed off the final build" |
| 9 | spec | `Ready for implementation (approved 2026-12-11)` + tasks `Ready for implementation (approved by the owner 2026-12-11; runs after repositioning guidance, before cargo mass)` | `ready`, approved 2026-12-11, note "runs after repositioning guidance, before cargo mass", dependency hint |
| 10 | spec | `Planning`, `planning`, `PLANNING` | `planning` |
| 11 | spec | `Ready` + tasks `Complete` | `ready`, head conflict reported, drift reported if ticks say otherwise |
| 12 | spec | `Banana (2026-12-01)` | unmapped, file unchanged, exit 1 |
| 13 | spec | frontmatter `status: done`, no blockquote status | unchanged, counted as already migrated |
| 14 | spec | frontmatter `status: done` and a leftover `> Status: Implemented` | blockquote line removed, frontmatter unchanged |
| 15 | spec | CRLF file, `Implemented (2026-12-10)` | as row 2, CRLF kept |

### 7. Index tables

`index [dir]` prints a Markdown table, one row per spec in folder order:

```markdown
| Spec | Status | Tasks |
|---|---|---|
| [Station hulls and safe approach](specs/2026-12-11-station-hulls-and-safe-approach/spec.md) | ready (runs after repositioning guidance, before cargo mass) | 0/4 |
```

The title comes from `> Spec:` (fallback: the folder name), the status cell is the value plus the note in brackets when there is one, links are relative to the target file. `--write FILE` replaces the lines between `<!-- spec-index:start -->` and `<!-- spec-index:end -->` in FILE, and fails if the markers are missing. `--check FILE` exits 1 when that block differs from what `--write` would produce. A project opts in by adding the two markers once; the batch skill runs `--check` in its closing survey when it finds them in `docs/README.md` or `README.md`.

### 8. spec-watcher (`~/repos/usualexpat/spec-watcher`, separate repo and release)

Stays on `net10.0`.

- `Models.cs`: `SpecStatus` becomes `Unknown, Planning, Ready, InProgress, Testing, Done, OnHold, Superseded` (`Complete` renamed `Done`). `StatusRaw` holds `status_note` for frontmatter specs.
- `SpecParser.cs`: read the frontmatter `status` first; fall back to the blockquote line through `NormaliseStatus`, extended with the migration head table from section 6. The "Unknown with every box ticked reads as Complete" inference applies to legacy specs only.
- `DriftAnalyzer.cs`: Overstated is `Testing` or `Done` with an unticked box; Understated is `Planning` or `Ready` with a tick, or `InProgress` with every box ticked; Idle unchanged.
- `SpecEditor.cs`: for a frontmatter spec, the status editor offers the seven values instead of free text, writes `status` and `status_updated` and clears `status_note`, with the same format rules as section 2. Legacy specs keep today's behaviour. The editor does not enforce transitions: the person at the keyboard is the owner, which is the `--force` case.
- `WatchSettings.cs`: `--fail-on` accepts the seven values and `unknown`; `complete` stays an alias for `done`.
- `BoardJson.cs` and `MarkdownBoard.cs`: status emitted as the kebab-case value. The JSON values change (`Complete` → `done`), so the release notes call it out; bump the major version if the JSON shape is documented as stable, the minor otherwise.
- Tests: parser (frontmatter, fallback, CRLF), drift rules, editor writes, `--fail-on` tokens, JSON values.

### 9. Tests

- `tests/ue-specs/spec-status.test.sh` at the repo root, so the plugin zip does not ship it. Plain bash with a small assert helper and fixture folders built in `mktemp -d`; no bats or other dependency.
- Setter: each of the seven values; case and separator variants (`Done`, `IN PROGRESS`, `in_progress`, `On Hold`); each alias; invalid values (`Implemented (2026-12-10)`, `finished`, empty) with exit 2 and the message; every legal transition and a sample of illegal ones; each guard (`ready` without tasks.md, `testing` with an unticked parent, `on-hold` without a note); `--force` without a note fails; date stamping; note clearing and `--keep-note`; `resume`; unknown keys preserved; CRLF preserved; no frontmatter at all creates it above the `# ` heading.
- `sync`: each rule, and that it never writes `done` and leaves `planning`, `on-hold` and `superseded` alone.
- `check`: each finding type, exit codes.
- `migrate`: the 15 rows in section 6, dry run writes nothing, a second `--write` run reports everything as already migrated.
- `index`: printed table, `--write` between markers, `--check` passing and failing, missing markers.
- `survey`: new columns on a fixture with legacy, migrated and drifted specs.
- One end-to-end fixture copied from solar-system-operator's docs/specs (spec.md, tasks.md headers and tick lines only), migrated with `--write`, then `check` after `sync --all` reports no findings.

### 10. Delivery order

Proposed parent tasks for tasks.md, written once this plan is approved:

1. Script core: frontmatter read and write, enum and normalisation, `get`, `set` with guards, `sync`, `check`, survey columns (tests first)
2. `migrate` and `index` (tests from section 6 and 7, solar-system-operator fixture)
3. Wire the touchpoints: move the script into `skills/spec-status`, its SKILL.md, create-spec, execute-tasks, batch SKILL, batch-runner, README, version bump, CI steps; migrate this repo's own spec folder
4. spec-watcher changes, in that repo, with its own commits and release
