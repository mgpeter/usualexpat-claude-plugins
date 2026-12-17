---
name: batch
description: "Run many specs from docs/specs/ in one unattended batch: agents assume answers instead of asking, log every assumption for review at the end, and test each task (unit, integration or UI, whatever fits). Pass spec names, a document, prose, or nothing to get each spec's status and a proposed next batch. Also: `status`, `review`, `resume`."
argument-hint: "[specs | document path | prose | status | review | resume]"
---

# Batch

Run a queue of specs with as little human interaction as possible. You are the orchestrator:
you work out what to run, ask the human once through a short wizard, then hand each spec to a
`ue-specs:batch-runner` agent, check its work yourself, and keep a batch file on disk. Questions
the agents would have asked become logged assumptions that the human reviews at the end, or
whenever they interrupt.

Paths below: `BASE` is this skill's base directory (shown when the skill loads).

- Status script: `bash "$BASE/../spec-status/scripts/spec-status.sh" [docs/specs]` prints one
  tab-separated row per spec: status, drift, progress, tasks done/total, blocked, parked, open
  and high-risk assumptions, unfinished dependencies, last change. The same script is the only
  way to change a spec's status (`set <spec> <status>`, `sync <spec>`, `check`); the enum and
  the legal moves are in `$BASE/../spec-status/SKILL.md`. Below, `spec-status.sh` means
  `bash "$BASE/../spec-status/scripts/spec-status.sh"`. Never edit a spec's frontmatter status
  or write a `> Status:` line by hand.
- Create-spec rules: `$BASE/../../commands/create-spec.md`.
- Runner agent definition: `$BASE/../../agents/batch-runner.md`.
- Batch files: `docs/batches/YYYY-MM-DD-<slug>.md` in the project (create the folder if needed).
- Batch workflow guide: `$BASE/references/batch-workflow.md`, for running a batch as a Workflow
  script instead of dispatching runners from this skill.

## 1. Look for an unfinished batch

Find `docs/batches/*.md` whose `Status` is `running`, `paused` or `awaiting-review`. If there is
one and the prompt is not `resume` or `review`, ask (AskUserQuestion) before anything else:
**Resume it** / **Review its assumptions** / **Start a new batch** (sets the old one to `paused`).
A `running` batch found at startup was interrupted: treat it as `paused`.

## 2. Read the prompt

| Prompt | Do |
|---|---|
| empty | Status survey (step 3), then propose the next batch from it. |
| `status` | Status survey only. Stop after the table and the proposal. |
| `review` | Review (step 9) for the latest batch; with no batch, for every spec with open assumptions. |
| `resume` | Resume the latest unfinished batch at step 7, skipping the wizard (its options are in the file). |
| Spec names, paths, partial names, or row numbers from a status table | Those specs, mode `execute`. Match partial names against folder names and `spec-lite.md` titles; an ambiguous match goes in the wizard's first question. |
| A file path that is not a spec, or a long pasted document (PRD, notes, issue list) | Document: split it into features (step 4). |
| Prose | Read it for three things, any of which may be present: specs it names (match them), new work it describes (features to draft), and options it states ("no UI tests", "don't commit", "stop if anything is risky") which pre-fill the wizard. |

Words like "defaults", "just go" or "no questions" mean: skip the wizard, use the recommended
option for everything not stated, and say which options you used.

## 3. Status survey

Run the status script. Also read `docs/product/roadmap.md` if it exists and list its unchecked
items that no spec covers. Show the human one table:

```
#  Spec                      Status       Drift                  Tasks  Blocked  Parked  Open asm (high)  Waiting on  Last change
1  2026-11-02-billing        in-progress  -                      1/3    1        1       2 (1)            -           uncommitted
2  2026-11-03-search         ready        -                      0/4    0        0       0                -           2026-11-03
3  2026-11-04-invoices       ready        ticks say in-progress  1/4    0        0       0                -           2026-11-04
-  roadmap: "Team invites"   no spec
```

Status is the spec's declared status from its frontmatter (`legacy` when it still has only a
`> Status:` line); Drift is the first disagreement between that status and the ticks.

Then propose a next batch, with one line of reasoning per item, in this order:

1. Specs in `testing`: verify and close them (step 7's verification, no runner needed unless
   it fails).
2. Specs with "Follow-ups from batch review" tasks (the human already answered).
3. `in-progress` specs that are not wholly blocked.
4. `ready` specs, oldest first, with nothing in Waiting on, respecting dependencies you can see
   in their technical specs.
5. Roadmap items without a spec, as drafts, in roadmap order.

List separately what needs the human and cannot run: `planning` specs (awaiting the owner's
approval), `on-hold` specs, anything with drift or a `legacy` status (offer
`spec-status.sh migrate` for legacy ones), specs blocked on every remaining task, parked tasks
behind open high-risk assumptions. A batch of 3-6 specs is a sensible default size.

## 4. Build the queue

Each queue item is a spec and a mode: `draft` (write the spec, no code) or `execute`
(implement its unticked tasks). A new feature is two items: its draft, then its execute.

For a document, split it into features that each fit one spec (1-5 parent tasks), and map each:

- Already covered by an unfinished spec → `execute` that spec. If the document asks for more
  than the spec has, also draft a delta spec for the extra.
- Covered by a finished spec → draft a delta spec.
- Not covered → draft a new spec.

Order by dependency first (what another item builds on goes earlier), then as in step 3. Keep
each feature's source text (the document excerpt or prose) to give its runner.

## 5. Wizard

Show the queue as a table (item, spec, mode, why), then ask in one AskUserQuestion call. Skip any
question the prompt already answered. Put the recommended option first.

1. **Queue** (header "Queue"): *Run as proposed (Recommended)* / *Draft new specs only* /
   *Execute existing specs only*. "Other" lets the human edit the list in words.
2. **Tests** (header "Tests"): *Auto per spec (Recommended)*: unit always, integration at
   boundaries, UI/e2e for user-visible flows / *Full*: UI/e2e for every user-visible change, set
   up a UI test tool if missing / *Unit-first*: unit tests, no UI tests, fastest.
3. **High-risk questions** (header "Risky calls"), for security, data, schema, money, public API:
   *Assume and log, review at the end (Recommended)* / *Park those tasks, run the rest* /
   *Stop the batch at the first one*.
4. **Git** (header "Git"): *Batch branch, commit per task (Recommended)* /
   *Worktree and branch per spec*: isolated, allows parallel runs / *Current branch, commit per
   spec* / *Don't commit*.

Ask a second call only for what applies:

- Queue has drafts → **Drafts**: *Draft, then execute in this batch (Recommended)* /
  *Draft, then stop so I can read the specs*.
- **Review**: *At the end (Recommended)* / *After each spec*.
- Worktrees chosen and two or more items touch disjoint parts of the code → **Run**:
  *One spec at a time (Recommended)* / *Up to 3 in parallel*.

Option keys used in the batch file and briefs: `tests=auto|full|unit`,
`high-risk=assume|park|stop`, `git=commit-per-task|worktree-per-spec|commit-per-spec|none`,
`drafts=execute|stop`, `review=end|per-spec`, `run=sequential|parallel`.

Commit and status cadence, whatever runs the specs: with `commit-per-task` (and
`worktree-per-spec`) there is one commit per parent task, made as soon as its tests pass, and
the spec's status is synced after every tick (sub-task or parent). An aborted batch then loses at
most the task in flight, and the specs, the git history and any live view move during the run.

When a batch runs as a Workflow script (the human asks for one, or the queue is long enough
that a script suits it better), write it as `references/batch-workflow.md` describes: declare
`meta.phases` and a `meta.plan` with one entry per spec, pass the spec folders in
`args.specs[].dir`, keep the commit per parent task, and end each spec with a gate agent.

## 6. Prepare

1. Write the batch file (format below) with `Status: running`.
2. Git: `commit-per-task` → create and switch to `batch/<batch id>` from the current HEAD.
   `worktree-per-spec` → one worktree per spec in the queue (a draft and its execute share it),
   `git worktree add ../<repo>-<spec> -b batch/<batch id>/<spec>`. The spec's files, including
   `tasks.md` and `assumptions.md`, then live in that worktree: verify and review there.
   Other options: stay on the current branch. If the working tree is dirty, say so and ask
   whether to commit, stash or carry on before switching anything.
3. Find the test command(s): package.json scripts, Makefile, pyproject/pytest, `*.sln`/`*.csproj`
   (`dotnet test`), go.mod, Cargo.toml, Playwright/Cypress config and similar. None found →
   record that; the runners will set testing up and log it as an assumption.
4. Run the full suite once for a **baseline** and record pass/total and the names of tests that
   already fail. Runners are told those are not theirs; your verification ignores them.
5. Run `spec-status.sh check` and report its findings for the specs in the queue before
   starting. Drift on a queued spec is fixed with `spec-status.sh sync <spec>` (say so in the
   log); a legacy or invalid status stops that item until the human migrates or repairs it.

## 7. Run

For each queue item (sequentially, or up to 3 at once with `run=parallel`, dispatched in one
message), update the batch file to `running`, then dispatch an agent with
`subagent_type: ue-specs:batch-runner`. If that agent type is not available, use a
general-purpose agent and put the contents of the runner agent definition at the top of its
prompt. The brief is exactly:

```
Mode: draft | execute
Spec: <absolute spec folder path, or "new: <kebab-name>" for a draft>
Working directory: <absolute path: repo root or worktree>
Batch: <batch id> (file: <absolute path>)
Options: tests=<..> high-risk=<..> git=<..>
Test command: <commands, or "none found">
Baseline failures: <test names, or none>
Status script: <absolute path to spec-status.sh>
Create-spec rules: <absolute path to create-spec.md>        (draft only)
Feature: <the feature in a few lines, plus its source excerpt> (draft only)
Context: <only what this spec needs from earlier items: a spec it builds on, its follow-ups,
         or "resumed: task N was interrupted, the tree has uncommitted changes from it">
```

When a runner returns, **verify before you record**. Its report is a claim:

- Run the status script for that spec: do the ticks match the report, does its Status match
  the report's `Status: <before> -> <after>` line, and is Drift `-`?
- Run the full suite yourself, or ask the `ue-specs:test-runner` agent to: any failure that is
  not in the baseline means the item is `needs-attention`, whatever the report said.
- Check that the commits it lists exist (`git log`) and that the assumptions it lists are in
  `assumptions.md`.

A mismatch gets one fix-up dispatch to the same spec with the discrepancy in `Context`. If it is
still wrong, mark the item `needs-attention` and move on. Then update the queue row and the log.

Then move the spec's status yourself (runners never set `done`):

- Before dispatching the execute item for a spec drafted in this batch with `drafts=execute`:
  `spec-status.sh set <spec> ready --note "approved through batch <batch id> wizard"`.
- Verification passed, every parent ticked and the runner's commits exist:
  `spec-status.sh set <spec> done`. The script refuses while the spec folder has uncommitted
  changes; with `worktree-per-spec`, run it in that worktree.
- `git=none`: leave it in `testing` with
  `spec-status.sh set <spec> testing --note "uncommitted, batch <batch id>"`.
- Verification failed: `spec-status.sh set <spec> in-progress --note "<the failure, one line>"`.
- Partial or blocked items: `spec-status.sh sync <spec>` so the status follows the ticks.

Record each move (`old -> new`) in the log.

Between items:

- `stopped-on-high-risk` with `high-risk=stop` → set `Status: awaiting-review`, go to step 9.
- `review=per-spec` → run step 9 for that spec's new assumptions, then continue.
- `drafts=stop` → once every draft item is done, set `Status: awaiting-review`, show the drafted
  specs with their assumptions, and ask whether to execute them.
- An item depending on a `blocked` or `needs-attention` item → mark it `skipped`, say why.

Write the batch file before and after every dispatch, so an interruption loses at most the item
in flight.

## 8. When the human interrupts

The human may stop the batch or send a message at any point. Set `Status: paused` first, answer
what they asked, then offer: **Resume** / **Review assumptions so far** / **Stop the batch**
(stop = `Status: done` with the remaining items `skipped`). If their message answers an open
assumption, record it as in step 9 without asking again. On resume, check `git status`: uncommitted
changes from the interrupted item go in that item's `Context`.

## 9. Review assumptions

Collect the `open` entries from `assumptions.md` of the specs in this batch. Show them as a
table, high risk first: id, spec, task, question, what was assumed.

- **High risk**, one question each, up to 4 per AskUserQuestion call: *Keep: <assumed, short>* /
  *Switch: <the "If wrong" alternative, short>* / *Defer*. "Other" takes the human's own answer.
- **Low and medium**, one question for all of them: *Accept all (Recommended)* /
  *Go through them one by one* / *Defer all*.

Apply each answer:

- Kept → change the heading's status to `accepted`.
- Switched or answered → status `overridden`, add `- **Answer:** <the answer>`, and append to
  that spec's `tasks.md`, under `## Follow-ups from batch review` (create it once), a new
  numbered parent task `Rework A<n>: <answer>` with a test sub-task, the change, and
  "Verify all tests pass".
- Deferred → stays `open`; add `- **Deferred:** <date>`.
- Remove the `⏸ Parked: needs answer to A<n>` marker from tasks whose assumption is now resolved.
- After appending follow-up tasks to a spec, run `spec-status.sh sync <spec>`: a `done` or
  `testing` spec with a new unticked task goes back to `in-progress`.

Commit these doc changes unless `git=none`. Record the outcome in the batch file's Review section.

## 10. Wrap up

When the queue is done: run step 9 if `review=end`, then show:

- The queue table with final states.
- Tests: baseline vs now (pass/total), tests added by layer, criteria left without tests.
- Assumptions: accepted / overridden / deferred, and the follow-up tasks created.
- Blocked and needs-attention items with their one-line reasons.
- Branches and worktrees created. Never push, merge or open a PR; offer to.

Set `Status: done`, then run the status survey again, with its Status and Drift columns, and
propose the next batch (follow-ups from this review first). If `docs/README.md` or `README.md`
holds `<!-- spec-index:start -->` and `<!-- spec-index:end -->`, run
`spec-status.sh index --check <that file>` and offer `index --write` when it is out of date.

## Batch file format

```markdown
# Batch 2026-11-26-billing-and-search

- **Status:** running
- **Started:** 2026-11-26 14:02
- **Prompt:** "finish billing, then the search PRD in docs/prd/search.md"
- **Options:** tests=auto · high-risk=assume · git=commit-per-task · drafts=execute · review=end · run=sequential
- **Branch:** batch/2026-11-26-billing-and-search
- **Test command:** npm test; npx playwright test
- **Baseline:** 212/214 passing; already failing: checkout.test.ts › applies coupon

## Queue

| # | Spec | Mode | State | Tasks | Assumptions | Tests added | Commits |
|---|------|------|-------|-------|-------------|-------------|---------|
| 1 | 2026-11-02-billing | execute | done | 3/3 | A4 m, A5 l | 14 unit, 3 int | a1b2c3d..e4f5a6b |
| 2 | new: search | draft | queued | | | | |
| 3 | new: search | execute | queued | | | | |

## Log

- 14:02 baseline 212/214
- 14:40 #1 done, verified: suite 229/231, baseline failures only

## Review
```

Status: `running` · `paused` · `awaiting-review` · `done`. Item states: `queued` · `running` ·
`done` · `partial` · `blocked` · `parked` · `needs-attention` · `skipped`.
