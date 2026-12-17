# Technical Specification

This is the technical specification for the spec detailed in @docs/specs/2026-12-16-workflow-view-mod/spec.md

## 1. Owner decisions (2026-12-16)

| Topic | Decision |
|---|---|
| Home | New plugin `ue-workflows` in this marketplace. Not part of ue-specs, not a savvy-progress fork |
| Layout | Plan tree (phases, steps inside, finished phases folded) |
| Progress source | Layered: declared `meta.plan`, else ue-specs ticks, else phases; label the source |
| Prompt bar | Own one-line bar; hidden while a savvy-progress bar is showing |
| Feel | Calm: monochrome, only the running step pulses, colour for meaning only, reduced motion respected |
| Health chips | Overrunning step, power and sleep, stalled agent, workflow-declared probes |
| Attention | Bar only for short runs; pane opens itself after 5 minutes when wide enough; toast and sound on finish, failure and red health only |
| Scope | Runs started in this session only |
| Expand | Summary first: the step's result summary, then model, tokens, duration, a copy-path button for the transcript |
| Plan format | Optional `meta.plan` in the script's meta |
| ETA | A range from per-kind step means, with earlier runs of the same workflow name as a prior; nothing until two steps finish |
| Failure | Pinned red banner until dismissed |

## 2. Package layout

```
plugins/ue-workflows/
  .claude-plugin/plugin.json      name, version 0.1.0, description, "types": "./types/index.d.ts"
  hooks/hooks.json                { "modules": ["./register.tsx"] }
  hooks/register.tsx              hook wiring and drawing only
  hooks/model.ts                  pure functions: plan, progress, ETA, health (no `$`)
  hooks/sources.ts                readers for run files, journal, spec-status, pmset, git
  types/index.d.ts                PluginState contract for 'ue-workflows'
  tests/*.test.ts(x)              claude plugin test suites
  README.md
```

Add the plugin to `.claude-plugin/marketplace.json` (category `workflow`) and to the root README. `scripts/check.sh` and `claude plugin validate --strict` must pass. Pure logic lives in `model.ts` so most tests need no engine.

## 3. Finding and following runs

All sources are read-only. The mod never writes under `~/.claude/projects`, never touches a script file and never calls the Workflow tool.

1. **Start**: `on('tool.call', { tool: 'Workflow' })` sees the input (`script`, `scriptPath`, `name`, `args`) before `next(e)` and the result after it. From the result text take the run id (`wf_...`), the transcript dir and the script file path. Create the run in state as `starting` from the input alone, so the bar shows immediately.
2. **Agents**: `on('agent.spawn')` with `e.workflow.runId` maps each agent to its run, label (`description`), phase and `agentId`. `turn.complete` for that agent marks the step finished. These events drive state changes without polling.
3. **Journal**: every 5 s while a run is live, `$.fs.stat` then read only the new bytes of `<transcript dir>/journal.jsonl` (offset kept per run). `started` lines give label, phase and agent id; `result` lines give the return value, used for the step summary. A partial last line is kept for the next tick.
4. **Run record**: `~/.claude/projects/<slug>/<session>/workflows/wf_<id>.json`, when present, gives `status` (`running`, `completed`, `failed`, `killed`), `logs`, `durationMs`, `totalTokens`, `error` and `result`. Read it on each tick while live and once at the end. Treat it as optional: the view works from steps 1 to 3 alone.
5. **Agent detail**: `agent-<id>.meta.json` gives `model`. The stalled-agent check uses `$.fs.stat` on `agent-<id>.jsonl` (size and mtime) and never reads the whole transcript.
6. **End**: a terminal status in the run record, or a background-task notification for the run, stops polling for that run. A session with no live run runs no timer.

Cost limits: one stat and at most one ranged read per file per tick; reads capped at 256 KiB per tick; nothing parsed twice. No work at all when the session has no workflow.

## 4. Plan model

### Script meta

`meta` is a pure literal by the Workflow tool's own rule. Parse it from the script text with a small literal parser in `model.ts` (objects, arrays, strings in any quote style, numbers, booleans, trailing commas, comments). No `eval`. A parse failure falls back to phases from the run record and is shown as a dim note, never an error.

### `meta.plan` convention (optional)

```js
export const meta = {
  name: 'oo-phase2-batch',
  description: '...',
  phases: [{ title: 'NPC traffic', detail: '...' }],
  plan: [
    { phase: 'NPC traffic', steps: ['build 1', 'build 2', 'build 3', 'QA', 'fix', 'commit'] },
  ],
  probes: [
    { name: 'Unity', argv: ['curl', '-sf', 'http://127.0.0.1:8090/ping'], everyMin: 5 },
  ],
}
```

- A step matches an agent when the agent's label, after an optional `<prefix>: ` the script uses for the phase (such as `Earth board: `), starts with the step name, case-insensitive. Several agents matching one step (parallel QA voters) count as one step, finished when the last one finishes.
- An agent matching no planned step is added under its phase as an unplanned step and counted as both planned and done only once finished, so the figure never runs backwards.
- A step's kind (`build`, `QA`, `fix`, `commit`, else `other`) is the first word of its name, used for the ETA.

### Progress source, in order

1. **plan**: `steps done / steps planned` from `meta.plan`.
2. **specs**: when `args` names spec folders (`args.specs[].dir` or strings under `docs/specs/`), run `spec-status.sh survey` (ue-specs, found under the installed plugin cache) every 60 s and sum sub-task ticks done / total across those specs.
3. **phases**: phases with every started step finished and the next phase started, out of `meta.phases.length`.

The bar and pane label the source: `9/24 steps`, `30/41 ticks` or `2/4 phases`. Never "agents started".

## 5. ETA

- Per step kind, the mean duration of finished steps of that kind in this run.
- Prior: `$.store` keeps, per workflow name, the last 5 runs' per-kind means. Blend: `(n * thisRun + 2 * prior) / (n + 2)` where `n` is this run's finished steps of that kind.
- Remaining = sum over unfinished planned steps of their kind's mean; the running step counts its mean minus elapsed, floored at 0.
- Shown as a range `~low-high`, the low and high ends at 0.8x and 1.3x, rounded to 5 min under 2 h and to 30 min above.
- Hidden until two steps have finished, and for the `phases` source when no plan exists.
- On a run's end, write its per-kind means to the store.

## 6. Health chips

| Chip | Amber | Red | Source |
|---|---|---|---|
| Overrun | running step > 2x its kind's mean | > 4x | model.ts, from the ETA means |
| Power | on battery | on battery below 20 %, or sleep allowed while on battery | `pmset -g batt` and `pmset -g assertions` via `$.process.run`, every 60 s, macOS only |
| Stalled | running agent's transcript unchanged for 10 min | 30 min | `$.fs.stat` of `agent-<id>.jsonl` |
| Probe | one failure | three in a row | `meta.probes[].argv` via `$.process.run`, at `everyMin` (default 5), timeout 10 s |

Chips show only when not green, except a compact `⚡AC` and each probe's name in dim text so their absence is not mistaken for "not checked". Probes run only while their run is live and never through a shell.

## 7. Pane (`Pane`, id `ue-workflows`)

```
oo-phase2-batch          ▶ 7h12m  ETA ~11-15h
▰▰▰▰▰▰▱▱▱▱▱▱▱▱  9/24 steps  ⚡AC  Unity

✓ Earth board            1h48m  2070/2070
▾ NPC traffic            ⏱ 3h02m
  ✓ build 1  fleet LOD      48m
  ✓ build 2  ports          1h10m
  ● build 3  traffic ctl    1h04m ⚠ 2.1x
  ○ QA
  ○ fix · commit
○ Distress calls         5 steps
○ Dynamic markets        6 steps

last: a91c3e2 Add port queue (12m ago)
log ▸ build 2: 2112/2112 passed
```

- **Header**: workflow name, state glyph, elapsed, ETA range; then the bar, the figure with its source, and chips.
- **Tree**: one row per phase; the running phase expanded, finished phases folded to duration and a headline (the first `N/M` or `N of M passed` in the last step's summary), queued phases show their planned step count. Selecting a phase toggles it.
- **Step rows**: glyph (`○` queued, `●` running, `✓` done, `✕` failed, `–` skipped when the run ended before it), label after the phase prefix, duration, overrun marker. Selecting a step expands its summary (from the journal `result`: `summary` or the first string field, wrapped, at most 12 lines with a "more" toggle), then lists in it named like tests, commits, files or findings, then model, tokens, duration and a button copying the transcript path.
- **Footer**: the newest commit in the session's repository since the run started (`git log -1 --since=<start> --format=%h %s %cr`, every 60 s), and the last 3 `log()` lines, newest first, one line each, expandable.
- **Banner**: on `failed` or `killed`, a red block above the tree with the failed step, the run's `error` or the step's `issues`/gate reason in at most 2 lines, and the last commit before the failure. It stays until its dismiss button is used, also after the session goes idle.
- **Several runs**: live runs stack, newest first; a finished run collapses to its header line and can be removed.
- **Empty state**: "No workflow has run in this session." with one line on `meta.plan`.
- **Error states**: an unreadable journal or record shows a dim line naming the file and the last good read time; the tree keeps its last state.
- **Style**: monochrome by default. Colour only for meaning: green done, amber warning, red failure, the theme's accent for the running step. The running step's glyph pulses at about 1 Hz from the existing 1 s clock, off under `prefers-reduced-motion`. No other animation.
- **Width**: designed for 44 columns and up; below 60 columns step durations and the log feed drop first.

## 8. Bar (`AbovePrompt`)

`⟳ oo-phase2-batch · NPC traffic · build 3 · 9/24 steps · ETA ~11-15h  [workflow]`

- One line, the newest live run; `+1` when more are live. The button toggles the pane.
- Turns amber or red with the worst chip, red with a failure (until the banner is dismissed).
- Hidden while savvy-progress's flow is active: read `$.state['savvy-progress'].flow` when that plugin is installed, through its published contract as an optional dependency; if the state cannot be read, always show.
- Disappears 60 s after a successful run ends.

## 9. Attention

- `$.ui.open` the pane once per run when it has been live for 5 minutes and the surface is wide enough; never re-open a pane the owner closed for that run.
- Toast and `$.audio.play` with a short bundled sound on: run finished, run failed or killed, a chip turning red. At most one toast per minute per run; a red chip that clears and returns within 10 minutes does not toast again.
- `/workflow-info` toggles the pane at any time.

## 10. State contract (`types/index.d.ts`)

```ts
type StepState = 'queued' | 'running' | 'done' | 'failed' | 'skipped'
type Step = { key: string; label: string; kind: string; planned: boolean; state: StepState
              agentIds: string[]; startedAt?: number; endedAt?: number; summary?: string
              model?: string; tokens?: number; transcript?: string }
type Phase = { title: string; detail?: string; steps: Step[]; isOpen: boolean }
type Chip = { kind: 'overrun' | 'power' | 'stalled' | 'probe'; level: 'ok' | 'amber' | 'red'; text: string }
type Run = { runId: string; name: string; status: 'starting' | 'running' | 'completed' | 'failed' | 'killed'
             startedAt: number; endedAt?: number; transcriptDir?: string; recordPath?: string
             phases: Phase[]; source: 'plan' | 'specs' | 'phases'; done: number; total: number
             eta?: { low: number; high: number }; chips: Chip[]; logs: string[]
             lastCommit?: string; failure?: { step?: string; reason: string; commit?: string }
             isBannerDismissed: boolean; wasAutoOpened: boolean; readOffset: number; note?: string }
interface PluginState { 'ue-workflows': { runs: Run[]; now: number } }
```

Runs are kept for the session only. `$.store` holds only the ETA priors, keyed by workflow name.

## 11. ue-specs integration

### Plan declaration

- The batch skill (`skills/batch/SKILL.md`) and any workflow ue-specs authors emit `meta.plan` with one entry per spec phase and `meta.phases` matching, and pass spec folders in `args.specs[].dir`.
- Document the `meta.plan` and `meta.probes` conventions in the ue-workflows README, with the Orbital Operator batch as the worked example.

### Commit and status cadence (owner request 2026-12-16)

A long batch should leave a trail as it goes, so an aborted run loses little and the specs, the git history and this view all move during the run.

- **Commit per parent task.** As soon as a parent task's tests pass, commit it on the batch branch with a subject in the repo's own commit style (imperative, naming what changed, never a spec-name prefix). The end-of-spec gate stays: full suite, then a final commit that includes the `done` status. `commit-per-task` already does this in the batch runner; make it explicit in the guide and keep it the recommended git option.
- **Sync after every tick.** The batch runner and `/ue-specs:execute-tasks` run `spec-status.sh sync <spec>` after each tick (sub-task or parent), not only after each parent. `sync` never writes `done`, so this cannot skip the gate.
- **Batch workflow guide.** Add `skills/batch/references/batch-workflow.md`: how a hand-written Workflow script that works through ue-specs specs should behave. It covers: declare `meta.phases` and `meta.plan`; pass `args.specs[].dir`; build agents implement with `/ue-specs:execute-tasks`, tick as they go and sync after each tick; commit per parent task, never "skip git"; one gate agent per spec runs the full suite, sets `done` and commits; stop the batch when a gate fails; optional `meta.probes` for tools the run needs. Include a short skeleton script.
- The Orbital Operator script is not changed from this repo. Once ue-specs 2.1.0 ships, hand its session a short brief pointing at the guide.
- This changes ue-specs files, so ue-specs goes to 2.1.0.

## 12. Tests

- `model.ts` unit tests (`claude plugin test`): meta literal parser (quotes, comments, trailing commas, failure), label-to-step matching with phase prefixes and parallel voters, unplanned steps, progress from each source, ETA blend and rounding, overrun levels, headline extraction from summaries.
- Fixture replay: copies of the killed Orbital Operator run (`journal.jsonl`, `wf_c607a74a-7b8.json`, meta files, script) under `tests/fixtures/`, fed tick by tick to `sources.ts` with a fake clock; assert the tree, figure, banner and chips at chosen moments.
- Pane and bar render tests as in the plugin-authoring `pane.test.tsx` example: empty state, a live run, a failed run with banner, narrow width, reduced motion (no pulse), savvy-progress flow active (bar hidden).
- Read-only guard: a test that the module never calls `$.fs.write`, `remove`, `rename` or `copy` on a path under `~/.claude/projects` or the script path.
- CI: run `claude plugin validate --strict` and `claude plugin test plugins/ue-workflows` in the existing workflow.

## 13. Performance criteria

- No timers and no file reads while the session has no live run.
- A live run costs at most one stat and one ranged read per file every 5 s, `pmset` and `git` every 60 s, probes at their interval.
- A render of a 30-step run completes within one frame on the 1 s clock; the model is recomputed only when state changes.
