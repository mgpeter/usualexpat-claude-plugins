// Bugs seen on a live two-phase batch (wf_d0296f04-bdc): a phaseless spawn matched a
// finished step in the wrong phase, and short or misfired steps skewed the baseline.
import { expect, test } from 'claude-code/testing'
import { agentFinished, agentStarted, buildPlan, estimate, kindMeans } from '../hooks/model'
import * as R from '../hooks/run'
import type { Phase, Run } from '../types'

const MIN = 60_000
const HOUR = 60 * MIN
const STEPS = ['build 1', 'build 2', 'build 3', 'build 4', 'build 5', 'QA', 'fix', 'commit']
const D = 'Distress calls'
const M = 'Dynamic markets and trading'

const SCRIPT = `export const meta = {
  name: 'oo-batch',
  phases: [{ title: '${D}' }, { title: '${M}' }],
  plan: [
    { phase: '${D}', steps: ${JSON.stringify(STEPS)} },
    { phase: '${M}', steps: ${JSON.stringify(STEPS)} },
  ],
}`

function started(agentId: string, label: string, phase: string): string {
  return `${JSON.stringify({ type: 'started', key: `k-${agentId}`, agentId, label, phase })}\n`
}
function result(agentId: string): string {
  return `${JSON.stringify({ type: 'result', key: `k-${agentId}`, agentId, result: { summary: 'done' } })}\n`
}

/** One agent as the engine reports it: spawn, the journal 5 s later, the result at `end`. */
function agent(run: Run, id: string, label: string, phase: string, at: number, end?: number): Run {
  let r = R.refresh(R.applySpawn(run, id, label, at), at)
  r = R.refresh(R.applyJournal(r, started(id, label, phase), at + 5_000), at + 5_000)
  if (end !== undefined) r = R.refresh(R.applyJournal(r, result(id), end), end)
  return r
}

function step(run: Run, phase: string, label: string) {
  return run.phases.find(p => p.title === phase)?.steps.find(s => s.label === label)
}

/** Distress calls finished in about 6 h; markets build 1 done and build 2 running. */
function liveBatch(): { run: Run; now: number } {
  let run = R.newRun('tu-1', { script: SCRIPT, name: 'oo-batch' }, 0)
  let t = 0
  STEPS.forEach((s, i) => {
    run = agent(run, `d${i}`, `Distress calls: ${s} - work`, D, t, t + 45 * MIN)
    t += 45 * MIN
  })
  const distressEnd = t
  run = agent(run, 'm0', 'Markets: build 1 - stations', M, t, t + 25 * MIN)
  t += 25 * MIN
  run = agent(run, 'm1', 'Markets: build 2 - trading', M, t)
  t += 10 * MIN
  expect(distressEnd).toBe(6 * HOUR)
  return { run: R.refresh(run, t), now: t }
}

// --- the live run ------------------------------------------------------------------------

test('a later phase never reopens a finished step with the same name', () => {
  const { run } = liveBatch()
  expect(step(run, D, 'build 1')?.state).toBe('done')
  expect(step(run, D, 'build 1')?.agentIds).toEqual(['d0'])
  expect(step(run, M, 'build 1')?.state).toBe('done')
  expect(step(run, M, 'build 2')?.state).toBe('running')
})

test('the figure counts nine of sixteen steps and no overrun is raised', () => {
  const { run } = liveBatch()
  expect(`${run.done}/${run.total}`).toBe('9/16')
  expect(run.chips.filter(c => c.kind === 'overrun')).toEqual([])
})

test('each step starts when its own agent spawned, so each phase times itself', () => {
  const { run } = liveBatch()
  expect(step(run, D, 'build 1')?.startedAt).toBe(0)
  expect(step(run, D, 'commit')?.endedAt).toBe(6 * HOUR)
  expect(step(run, M, 'build 1')?.startedAt).toBe(6 * HOUR)
  expect(step(run, M, 'build 2')?.startedAt).toBe(6 * HOUR + 25 * MIN)
})

// --- waiting for the journal ----------------------------------------------------------

test('a spawn waits for the journal to name its phase before it is placed', () => {
  let run = R.newRun('tu-1', { script: SCRIPT, name: 'oo-batch' }, 0)
  run = R.refresh(R.applySpawn(run, 'm0', 'Markets: build 1 - stations', 1_000), 1_000)
  expect(run.status).toBe('running')
  expect(run.phases.flatMap(p => p.steps).some(s => s.agentIds.includes('m0'))).toBe(false)
  run = R.applyJournal(run, started('m0', 'Markets: build 1 - stations', M), 4_000)
  expect(step(run, M, 'build 1')?.startedAt).toBe(1_000)
  expect(step(run, D, 'build 1')?.state).toBe('queued')
  expect(run.track.pending ?? {}).toEqual({})
})

test('with no journal line after 30 s the spawn goes to the first unfinished step of that name', () => {
  let run = R.newRun('tu-1', { script: SCRIPT, name: 'oo-batch' }, 0)
  run = agent(run, 'd0', 'Distress calls: build 1 - work', D, 0, 45 * MIN)
  const at = 50 * MIN
  run = R.refresh(R.applySpawn(run, 'x', 'Markets: build 1 - stations', at), at)
  run = R.refresh(run, at + 20_000)
  expect(run.phases.flatMap(p => p.steps).some(s => s.agentIds.includes('x'))).toBe(false)
  run = R.refresh(run, at + 31_000)
  expect(step(run, D, 'build 1')?.agentIds).toEqual(['d0'])
  expect(step(run, D, 'build 1')?.state).toBe('done')
  expect(step(run, M, 'build 1')?.agentIds).toEqual(['x'])
  expect(step(run, M, 'build 1')?.startedAt).toBe(at)
  expect(run.track.pending ?? {}).toEqual({})
})

test('a phaseless start in the model skips finished steps across phases', () => {
  let phases: Phase[] = buildPlan({ plan: [{ phase: 'A', steps: ['build 1'] }, { phase: 'B', steps: ['build 1'] }] })
  phases = agentStarted(phases, { agentId: 'a', label: 'A: build 1', phase: 'A', at: 0 })
  phases = agentFinished(phases, { agentId: 'a', at: 10 })
  phases = agentStarted(phases, { agentId: 'b', label: 'B: build 1', at: 20 })
  expect(phases[0]?.steps[0]?.state).toBe('done')
  expect(phases[0]?.steps[0]?.agentIds).toEqual(['a'])
  expect(phases[1]?.steps[0]?.agentIds).toEqual(['b'])
})

// --- the baseline ---------------------------------------------------------------------

function timed(kind: string, durations: number[]): Phase[] {
  let phases: Phase[] = buildPlan({ plan: [{ phase: 'P', steps: durations.map((_, i) => `${kind} ${i + 1}`) }] })
  let t = 0
  durations.forEach((d, i) => {
    phases = agentStarted(phases, { agentId: `a${i}`, label: `P: ${kind} ${i + 1}`, phase: 'P', at: t })
    phases = agentFinished(phases, { agentId: `a${i}`, at: t + d })
    t += d
  })
  return phases
}

test('steps shorter than their kind floor do not count towards the usual time', () => {
  expect(kindMeans(timed('build', [30_000, 40 * MIN]))).toEqual({ build: { mean: 40 * MIN, n: 1 } })
  expect(kindMeans(timed('QA', [2 * MIN, 20 * MIN]))).toEqual({ qa: { mean: 20 * MIN, n: 1 } })
  expect(kindMeans(timed('fix', [90_000, 10 * MIN]))).toEqual({ fix: { mean: 10 * MIN, n: 1 } })
  expect(kindMeans(timed('commit', [30_000, 2 * MIN]))).toEqual({ commit: { mean: 2 * MIN, n: 1 } })
  expect(kindMeans(timed('build', [4 * MIN]))).toEqual({})
})

test('the ETA ignores misfired steps that returned in seconds', () => {
  const phases = timed('build', [10_000, 12_000])
  expect(estimate(phases, { now: 22_000, hasPlan: true })).toBe(undefined)
})

test('a stopped or failed run saves no history; a completed one does', () => {
  const base = R.newRun('tu-1', { script: SCRIPT, name: 'oo-batch' }, 0)
  const done: Run = { ...base, phases: timed('build', [40 * MIN, 50 * MIN]) }
  expect(R.priorsAfter([], { ...done, status: 'killed' })).toEqual([])
  expect(R.priorsAfter([], { ...done, status: 'failed' })).toEqual([])
  expect(R.priorsAfter([], { ...done, status: 'completed' })).toEqual([{ build: { mean: 45 * MIN, n: 2 } }])
})

test('history lives under a new key, so the old history is cleared once', () => {
  expect(R.priorKey('oo-batch')).toBe('eta2:oo-batch')
  expect(R.isLegacyPriorKey('eta:oo-batch')).toBe(true)
  expect(R.isLegacyPriorKey('eta2:oo-batch')).toBe(false)
  expect(R.isLegacyPriorKey('settings')).toBe(false)
})
