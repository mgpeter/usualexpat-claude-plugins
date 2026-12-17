export const meta = {
  name: 'oo-phase2-batch',
  description: 'Orbital Operator: implement a batch of Phase 2 specs in order (build, QA, fix, commit per spec)',
  phases: [
    { title: 'Earth station board depth', detail: 'many small stackable jobs at the Earth station, active limit 5' },
    { title: 'NPC traffic', detail: 'fleet, level of detail, ports, traffic control, inspection contracts' },
    { title: 'Distress calls', detail: 'broadcasts, tumbling derelicts, rescues, decaying orbits, Guild standing' },
    { title: 'Dynamic markets and trading', detail: 'station economies, commodities, NPC trade flows, events, demand-driven pay' },
  ],
}

const SCRATCH = '/private/tmp/claude/s/1/scratchpad'
const BRIEF = `${SCRATCH}/brief/impl-brief.md`
const PROJECT = '/Users/owner/repos/games/solar-system-operator/unity-project'

const RESULT = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    compileOk: { type: 'boolean' },
    editModeTests: { type: 'string' },
    playModeTests: { type: 'string' },
    tasksDone: { type: 'array', items: { type: 'string' } },
    tasksLeft: { type: 'array', items: { type: 'string' } },
    assumptions: { type: 'array', items: { type: 'string' } },
    screenshots: { type: 'array', items: { type: 'string' } },
    docChanges: { type: 'array', items: { type: 'string' } },
    issues: { type: 'array', items: { type: 'string' } },
  },
  required: ['summary', 'compileOk', 'editModeTests', 'playModeTests', 'tasksDone', 'tasksLeft', 'issues'],
}
const QA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          area: { type: 'string' }, problem: { type: 'string' }, evidence: { type: 'string' }, fix: { type: 'string' },
          severity: { type: 'string', enum: ['blocker', 'major', 'minor'] },
        },
        required: ['area', 'problem', 'fix', 'severity'],
      },
    },
  },
  required: ['summary', 'findings'],
}
const COMMIT = {
  type: 'object',
  properties: {
    committed: { type: 'boolean' },
    sha: { type: 'string' },
    subject: { type: 'string' },
    editModeTests: { type: 'string' },
    playModeTests: { type: 'string' },
    consoleErrors: { type: 'number' },
    reasonIfNotCommitted: { type: 'string' },
  },
  required: ['committed', 'editModeTests', 'playModeTests'],
}

const FAST = ' (test budget note trimmed for the fixture)'
const results = []
for (const spec of args.specs) {
  phase(spec.phase)
  const shots = `${SCRATCH}/shots/${spec.key}`
  const pre = `You are implementing the Unity game "Orbital Operator". (prompt trimmed for the fixture) SPEC: ${spec.title} (${spec.dir}).`

  const parts = []
  for (const step of spec.steps) {
    const prev = parts.length ? `\nEarlier steps on this spec reported: ${JSON.stringify(parts.map(p => p && { step: p.step, summary: p.summary, tasksLeft: p.tasksLeft, issues: p.issues }))}` : ''
    const last = step === spec.steps[spec.steps.length - 1]
    const r = await agent(`${pre} (prompt trimmed for the fixture)`,
      { label: `${spec.short}: ${step.label}`, phase: spec.phase, schema: RESULT })
    parts.push(r && { step: step.label, ...r })
    log(`${spec.short}: ${step.label}: ${r ? `${r.editModeTests} / ${r.playModeTests}, ${r.tasksLeft.length} left` : 'no result'}`)
  }

  const qa = await agent(`${pre} (prompt trimmed for the fixture)`,
    { label: `${spec.short}: ${spec.qaLabel}`, phase: spec.phase, schema: QA })
  log(`${spec.short} QA: ${qa ? qa.findings.length + ' findings' : 'no result'}`)

  let fix = null
  if (qa && qa.findings && qa.findings.length) {
    fix = await agent(`${pre} (prompt trimmed for the fixture)`,
      { label: `${spec.short}: fix the ${qa.findings.length} QA findings`, phase: spec.phase, schema: RESULT })
  }

  const commit = await agent(`${pre} (prompt trimmed for the fixture)`,
    { label: `${spec.short}: run the full test suite and commit`, phase: spec.phase, schema: COMMIT })
  log(`${spec.short} commit: ${commit && commit.committed ? commit.sha + ' ' + commit.subject : 'NOT committed: ' + (commit ? commit.reasonIfNotCommitted : 'no result')}`)

  results.push({ spec: spec.key, parts, qa, fix, commit })
  if (!commit || !commit.committed) {
    log(`Stopping the batch: ${spec.short} did not reach a green commit, so later specs would build on a broken base.`)
    break
  }
}
return results
