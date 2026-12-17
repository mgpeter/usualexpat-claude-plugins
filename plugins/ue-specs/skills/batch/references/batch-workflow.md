# Batch workflow guide

How a hand-written Workflow script that works through ue-specs specs should behave. Use it when
a batch runs as a Workflow script instead of through the batch skill's runner agents. The rules
are the same as the batch skill's; the script only makes them explicit, and the `meta` keys let
a live view (the `ue-workflows` plugin) show a plan, a figure and an ETA.

## Rules

1. **Declare the plan.** `meta.phases` has one entry per spec, titled the way `phase()` and each
   agent's `phase` option name it. `meta.plan` has one entry per spec too, with the same phase
   title and the step names the agents' labels start with (`build 2`, `QA`, `fix`, `commit`).
   The first word of a step name is its kind (`build`, `QA`, `fix`, `commit`, else other), which
   the ETA uses.
2. **Pass the specs.** `args.specs[].dir` holds each spec folder (`docs/specs/<date>-<name>`), so
   the view can count ticks when there is no plan and every agent knows which spec it is on.
3. **Build agents use `/ue-specs:execute-tasks`.** One agent per parent task (or a few small
   ones), implementing test-first and ticking `tasks.md` as it goes. It runs
   `spec-status.sh sync <spec>` after every tick (sub-task or parent).
4. **Commit per parent task.** As soon as a parent task's tests pass, commit it on the batch
   branch, one commit per parent task, its subject in the repo's own commit style (an imperative
   subject naming what changed, never a spec-name prefix). Never "skip git" to save
   time: the commits are what an aborted run keeps.
5. **One gate agent per spec.** Last in each spec: run the full suite, commit what is left, set
   the status with `spec-status.sh set <spec> done` (it refuses while the spec folder has
   uncommitted changes) and commit that change. Nothing else sets `done`.
6. **Stop the batch when a gate fails.** A spec that did not reach a green commit means later
   specs would build on a broken base. Log why, and return.
7. **Probes are optional.** `meta.probes` lists tools the run needs, checked by argv (never a
   shell) every `everyMin` minutes, for example an editor that must stay reachable.
8. **Agents return a summary.** Give each agent a schema with a `summary` string first, plus the
   lists a reader wants (tests, commits, files, findings); the view shows them when a step is
   opened.

## Skeleton

```js
export const meta = {
  name: 'my-project-batch',
  description: 'Implement a batch of specs in order: build per parent task, QA, fix, gate',
  phases: [
    { title: 'Billing refunds', detail: 'docs/specs/2026-12-01-billing-refunds' },
    { title: 'Search filters', detail: 'docs/specs/2026-12-03-search-filters' },
  ],
  plan: [
    { phase: 'Billing refunds', steps: ['build 1', 'build 2', 'build 3', 'QA', 'fix', 'commit'] },
    { phase: 'Search filters', steps: ['build 1', 'build 2', 'QA', 'fix', 'commit'] },
  ],
  probes: [
    { name: 'db', argv: ['pg_isready', '-q'], everyMin: 5 },
  ],
}

// args: { ueSpecs: '<ue-specs plugin folder>', specs: [{ dir, phase, short, tasks: [1, 2, 3] }] }
const ueSpecs = args.ueSpecs
const STATUS = `bash ${ueSpecs}/skills/spec-status/scripts/spec-status.sh`
const BUILD = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    tests: { type: 'array', items: { type: 'string' } },
    commits: { type: 'array', items: { type: 'string' } },
    issues: { type: 'array', items: { type: 'string' } },
  },
  required: ['summary', 'tests', 'commits', 'issues'],
}
const GATE = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    isGreen: { type: 'boolean' },
    commits: { type: 'array', items: { type: 'string' } },
    reason: { type: 'string' },
  },
  required: ['summary', 'isGreen', 'commits'],
}

const results = []
for (const spec of args.specs) {
  phase(spec.phase)
  const pre = `You work on the spec in ${spec.dir}. Read its spec.md, sub-specs and tasks.md first.`

  for (const n of spec.tasks) {
    const r = await agent(
      `${pre} Run /ue-specs:execute-tasks for parent task ${n} only, test-first. ` +
        `Tick each sub-task as its tests pass and run "${STATUS} sync ${spec.dir}" after every tick. ` +
        `When the parent task's tests pass, commit it in the repo's commit style, naming what changed. Never skip the commit.`,
      { label: `${spec.short}: build ${n}`, phase: spec.phase, schema: BUILD },
    )
    log(`${spec.short} build ${n}: ${r ? r.commits.join(', ') || 'no commit' : 'no result'}`)
  }

  const qa = await agent(`${pre} Review the spec's commits against spec.md. Report findings; change nothing.`,
    { label: `${spec.short}: QA`, phase: spec.phase, schema: BUILD })
  if (qa && qa.issues.length) {
    await agent(`${pre} Fix these QA findings test-first and commit: ${JSON.stringify(qa.issues)}`,
      { label: `${spec.short}: fix`, phase: spec.phase, schema: BUILD })
  }

  const gate = await agent(
    `${pre} Run the full test suite. If it is green, commit anything left, run "${STATUS} set ${spec.dir} done" ` +
      `and commit that status change. If it is not green, change nothing and say why.`,
    { label: `${spec.short}: commit`, phase: spec.phase, schema: GATE },
  )
  results.push({ spec: spec.dir, qa, gate })
  if (!gate || !gate.isGreen) {
    log(`Stopping the batch: ${spec.short} did not pass its gate (${gate ? gate.reason : 'no result'}).`)
    break
  }
}
return results
```

`args.ueSpecs` is the installed ue-specs plugin folder, the one that holds
`skills/spec-status/`. Keep each agent's label starting with `<short>: ` and then a step name from
`meta.plan`, so each agent lands on its planned step.
