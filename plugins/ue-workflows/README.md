# ue-workflows

A Claude Code mod that follows the dynamic workflows (the Workflow tool) started in the current
session and shows them in two places:

- **A bar above the prompt**, one line for the newest live run:
  `⟳ oo-phase2-batch · NPC traffic · build 3 · 9/24 steps · ETA ~11-15h  [ workflow ]`
- **A side pane** with the plan as a tree: phases with their steps, finished phases folded to
  their duration and headline result (`2072/2073`), the running step pulsing, health chips, the
  last commit and the latest `log()` lines.

It answers "how far along is it?" without asking the session.

## Install

```sh
claude plugin marketplace add mgpeter/usualexpat-claude-plugins
claude plugin install ue-workflows@usualexpat
```

Claude Code only (terminal and Desktop's Code tab). Nothing to configure.

## What it shows

| Part | Shows |
|---|---|
| Header | Workflow name, state (`⟳` starting, `▶` running, `✓` done, `✕` failed or killed), elapsed time, ETA range |
| Progress | `done/planned` with its source: `9/24 steps` from `meta.plan`, `30/41 ticks` from ue-specs specs, `2/4 phases` otherwise |
| Chips | `⚠ 2.1x` a step past twice its usual time (red at 4x); battery and sleep; `stalled 12m` when the running agent's transcript stops growing (red at 30 min); each probe by name |
| Tree | One row per phase; select a phase to fold or open it, a step to read its result summary, the lists in it (tests, commits, files, findings), model, tokens, duration and a button that copies the transcript path |
| Banner | A failed or killed run pins a red block with the step, the reason and the last commit, until you dismiss it |
| Footer | The newest commit since the run started and the last three log lines |

The ETA is a range from the mean time of each kind of step (`build`, `QA`, `fix`, `commit`,
other) in this run, blended with the last five runs of the same workflow name. It stays hidden
until two steps have finished, and when there is no plan.

### When it gets your attention

- The bar appears as soon as a Workflow call starts. A short run stays in the bar.
- The pane opens by itself once a run has been live for 5 minutes, if the terminal is wide
  enough, and never again for that run once you close it.
- A toast and a short chime when a run finishes, fails or is killed, or when a chip turns red.
  At most one a minute per run; routine step changes are silent.
- The bar steps aside while a savvy-progress flow is showing its own bar.

`/workflow-info` shows or hides the pane at any time.

## For script authors: `meta.plan` and `meta.probes`

Both are optional keys in the script's `meta` literal. Without `meta.plan` the view counts spec
ticks (when `args.specs[].dir` or strings under `docs/specs/` name ue-specs specs) or phases.

```js
export const meta = {
  name: 'oo-phase2-batch',
  description: 'Orbital Operator: implement a batch of Phase 2 specs in order',
  phases: [
    { title: 'Earth station board depth', detail: 'many small stackable jobs at the Earth station' },
    { title: 'NPC traffic', detail: 'fleet, level of detail, ports, traffic control' },
  ],
  plan: [
    { phase: 'Earth station board depth', steps: ['add', 'stack', 'fix', 'run the full test suite'] },
    { phase: 'NPC traffic', steps: ['generate', 'simulate', 'add docking', 'let the player', 'save',
                                    'fly', 'fix', 'run the full test suite'] },
  ],
  probes: [
    { name: 'Unity', argv: ['curl', '-sf', 'http://127.0.0.1:8090/ping'], everyMin: 5 },
  ],
}

for (const spec of args.specs) {
  phase(spec.phase)
  await agent(prompt, { label: `${spec.short}: generate the NPC fleet and its agents`, phase: spec.phase })
  // ...
}
```

- **Steps match agents by label.** An agent's label, after an optional `<prefix>: ` (here
  `NPC traffic: `), must start with the step's words, case-insensitive. Several agents on one
  step (parallel QA voters) count as one step, done when the last one finishes. An agent that
  matches no step is added as an unplanned step and counted once it finishes, so the figure
  never runs backwards.
- **A step's kind** is its first word: `build`, `QA`, `fix`, `commit`, anything else is
  `other`. Name steps that way to get a better ETA.
- **The usual time** for a kind comes from this run's finished steps and the last five
  completed runs of the same workflow. Steps shorter than a floor are left out as misfires:
  build 5 min, QA 3 min, fix 2 min, commit and other 1 min. Stopped and failed runs save no
  history.
- **`meta.phases` titles** are what `phase()` and the agents' `phase` option use; `meta.plan`
  entries name those titles. A step is matched by its phase plus its name, so two phases can
  both have a `build 1`. The label prefix before `: ` (`Markets: build 1`) is ignored and need
  not match the phase title.
- **Probes** run by argv, never through a shell, every `everyMin` minutes (default 5, 10 s
  timeout), only while the run is live. A probe passes on exit code 0. One failure turns its chip
  amber, three in a row red.

The worked example is the Orbital Operator batch (`oo-phase2-batch`) whose killed run is the
test fixture in `tests/fixtures/orbital-operator.ts`. ue-specs batch workflows follow
`plugins/ue-specs/skills/batch/references/batch-workflow.md`, which emits these keys.

## What it never does

- It never writes to, pauses, resumes or kills a run, and never calls the Workflow tool.
- It never writes under `~/.claude/projects` or touches a script file. It reads the run's
  journal (only the new bytes, at most 256 KiB every 5 s), the run record and agent meta files,
  and only stats the agents' transcripts.
- It runs no timer and reads nothing while the session has no live run.
- It does not follow workflows in other sessions, keep a history across sessions, or tail an
  agent's transcript. `$.store` holds only the ETA means per workflow name.

## Development

```sh
claude plugin validate --strict plugins/ue-workflows
claude plugin test plugins/ue-workflows
claude --plugin-dir plugins/ue-workflows      # a session with the mod loaded and hot-reloading
```

Pure logic is in `hooks/model.ts` and `hooks/run.ts`, the readers in `hooks/sources.ts`,
drawing in `hooks/view.tsx` and the wiring in `hooks/register.tsx`. The replay fixture is
`tests/fixtures/orbital-operator.ts`: edit its strings directly.
