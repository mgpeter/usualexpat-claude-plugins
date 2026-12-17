// The hooks module against the test kit: a Workflow call, its agents, the 5 s poll,
// the end of the run, the stored priors, and the read-only guard.
import { expect, test } from 'claude-code/testing'
import { DIR, fixture, harness, launch, lines, MIN, RECORD, T0, writeJournal } from './harness'

test('a Workflow call shows a run at once, before any agent starts', async ($, on) => {
  const h = harness(on)
  await launch($, h)
  const run = h.runs()[0]
  expect(run?.runId).toBe('wf_c607a74a-7b8')
  expect(run?.name).toBe('oo-phase2-batch')
  expect(run?.status).toBe('running')
  expect(run?.transcriptDir).toBe(DIR)
  expect(run?.recordPath).toBe(RECORD)
  expect(run?.phases.length).toBe(4)
})

test('a spawn the journal never names is placed after 30 s, and its turn end finishes the step', async ($, on) => {
  const h = harness(on)
  await launch($, h)
  await $.agent.spawn({
    prompt: 'p',
    description: 'Earth board: add many small stackable jobs to the Earth station board',
    workflow: { runId: 'wf_c607a74a-7b8', agentIndex: 1 },
  } as never)
  expect(h.runs()[0]?.phases.flatMap(p => p.steps)).toEqual([])
  await h.clock.advance(31_000)
  expect(h.runs()[0]?.phases[0]?.steps[0]?.state).toBe('running')
  await h.clock.advance(3 * MIN)
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't', agentId: 'spawned-1', reason: 'answer' } as never)
  const step = h.runs()[0]?.phases[0]?.steps[0]
  expect(step?.state).toBe('done')
})

test('the 5 s poll reads the journal and the record, and the end toasts with a sound and stores priors', async ($, on) => {
  const h = harness(on)
  await launch($, h)
  writeJournal(h, 3)
  await h.clock.advance(6_000)
  expect(h.runs()[0]?.phases[0]?.steps[0]?.state).toBe('done')
  expect(h.runs()[0]?.phases[0]?.steps[0]?.model).toBe(undefined)

  writeJournal(h, lines.length)
  h.disk[`${DIR}/agent-a3b0f498151848333.meta.json`] = { text: fixture('agent-a3b0f498151848333.meta.json'), mtimeMs: T0 }
  await h.clock.advance(10_000)
  const run = h.runs()[0]
  expect(run?.phases[0]?.steps[0]?.model).toBe('claude-opus-5-5')
  expect(run?.phases[1]?.steps[0]?.state).toBe('running')
  expect(run?.lastCommit).toBe('16018bb Add stackable light jobs (5 minutes ago)')
  expect(run?.chips.find(c => c.kind === 'power')?.text).toBe('⚡AC')

  h.disk[RECORD] = { text: fixture('wf_c607a74a-7b8.json'), mtimeMs: h.clock.now() }
  await h.clock.advance(6_000)
  const ended = h.runs()[0]
  expect(ended?.status).toBe('killed')
  expect(ended?.failure?.reason).toBe('Error: Workflow aborted')
  expect(h.toasts).toEqual(['✕ oo-phase2-batch killed: generate the NPC fleet and its agents'])
  expect(h.sounds.length).toBe(1)
  expect(h.sounds[0]).toContain('"asset":"sounds/chime.wav"')
  // The run was killed, so it saves no history.
  expect(Object.keys(h.store)).toEqual([])

  // Polling stops with the run: later minutes read nothing.
  const before = h.fsCalls.length
  await h.clock.advance(10 * MIN)
  expect(h.fsCalls.length).toBe(before)
})

test('the pane opens itself once after five minutes', async ($, on) => {
  const h = harness(on)
  await launch($, h)
  await h.clock.advance(4 * MIN)
  expect(h.opens).toEqual([])
  await h.clock.advance(2 * MIN)
  expect(h.opens).toEqual(['ue-workflows'])
  await h.clock.advance(10 * MIN)
  expect(h.opens).toEqual(['ue-workflows'])
})

test('a run starts with the priors stored for its workflow name', async ($, on) => {
  const h = harness(on)
  h.store['eta2:oo-phase2-batch'] = [{ other: { mean: 10 * MIN, n: 1 } }]
  await launch($, h)
  expect(h.runs()[0]?.track.prior).toEqual({ other: { mean: 10 * MIN, n: 1 } })
})

test('a session with no workflow reads nothing and runs no commands', async ($, on) => {
  const h = harness(on)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await h.clock.advance(30 * MIN)
  expect(h.fsCalls).toEqual([])
  expect(h.argvs).toEqual([])
})

test('read-only guard: a whole run writes, removes, renames and copies nothing', async ($, on) => {
  const h = harness(on)
  await launch($, h)
  writeJournal(h, lines.length)
  await h.clock.advance(2 * MIN)
  h.disk[RECORD] = { text: fixture('wf_c607a74a-7b8.json'), mtimeMs: h.clock.now() }
  await h.clock.advance(2 * MIN)
  expect(h.runs()[0]?.status).toBe('killed')
  expect(h.writes).toEqual([])
  // Every command is a fixed argv: no shell, nothing that changes the run.
  for (const argv of h.argvs) expect(['pmset', 'git', 'bash', 'curl'].includes(argv[0] ?? '')).toBe(true)
  expect(h.argvs.some(a => a.includes('-c'))).toBe(false)
})

test('the first session start clears the old history kept under eta: keys', async ($, on) => {
  const h = harness(on)
  h.store['eta:oo-batch'] = [{ build: { mean: 3_000, n: 1 } }]
  h.store['eta2:oo-batch'] = [{ build: { mean: 40 * MIN, n: 1 } }]
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  expect(Object.keys(h.store)).toEqual(['eta2:oo-batch'])
})
