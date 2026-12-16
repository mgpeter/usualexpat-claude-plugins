import { expect, test } from 'claude-code/testing'
import {
  agentFinished,
  agentStarted,
  buildPlan,
  estimate,
  formatDuration,
  headline,
  kindMeans,
  overrun,
  progress,
} from '../hooks/model'
import type { Phase } from '../types'

const MIN = 60_000
const HOUR = 60 * MIN

const META = {
  name: 'batch',
  phases: [{ title: 'A' }, { title: 'B' }],
  plan: [
    { phase: 'A', steps: ['build 1', 'build 2', 'QA'] },
    { phase: 'B', steps: ['build 1', 'QA'] },
  ],
}

function run(steps: Array<[string, string, number, number?]>, meta: object = META): Phase[] {
  let phases = buildPlan(meta)
  steps.forEach(([phase, label, start, end], i) => {
    const agentId = `a${i}`
    phases = agentStarted(phases, { agentId, label: `${phase}: ${label}`, phase, at: start })
    if (end !== undefined) phases = agentFinished(phases, { agentId, at: end })
  })
  return phases
}

// --- progress -----------------------------------------------------------

test('plan source: steps done out of steps planned', () => {
  const phases = run([['A', 'build 1', 0, 10], ['A', 'build 2', 10]])
  expect(progress(phases, { hasPlan: true })).toEqual({ source: 'plan', done: 1, total: 5, label: '1/5 steps' })
})

test('an unplanned step counts only once it has finished, so the figure never goes backwards', () => {
  let phases = run([['A', 'build 1', 0, 10]])
  phases = agentStarted(phases, { agentId: 'x', label: 'A: side quest', phase: 'A', at: 11 })
  expect(progress(phases, { hasPlan: true }).total).toBe(5)
  phases = agentFinished(phases, { agentId: 'x', at: 20 })
  const p = progress(phases, { hasPlan: true })
  expect(p.done).toBe(2)
  expect(p.total).toBe(6)
})

test('specs source: ticks when there is no plan but spec ticks are known', () => {
  const phases = buildPlan({ name: 'x', phases: [{ title: 'A' }] })
  expect(progress(phases, { hasPlan: false, specTicks: { done: 30, total: 41 } })).toEqual({
    source: 'specs',
    done: 30,
    total: 41,
    label: '30/41 ticks',
  })
})

test('a declared plan wins over spec ticks', () => {
  const phases = run([['A', 'build 1', 0, 10]])
  expect(progress(phases, { hasPlan: true, specTicks: { done: 3, total: 9 } }).source).toBe('plan')
})

test('phases source: a phase counts once its steps are finished and the next phase has started', () => {
  const meta = { name: 'x', phases: [{ title: 'A' }, { title: 'B' }, { title: 'C' }] }
  let phases = run([['A', 'one', 0, 5], ['A', 'two', 5, 9]], meta)
  expect(progress(phases, { hasPlan: false })).toEqual({ source: 'phases', done: 0, total: 3, label: '0/3 phases' })
  phases = agentStarted(phases, { agentId: 'b', label: 'B: one', phase: 'B', at: 10 })
  expect(progress(phases, { hasPlan: false }).done).toBe(1)
})

test('phases source: the last phase counts when the run has completed', () => {
  const meta = { name: 'x', phases: [{ title: 'A' }] }
  const phases = run([['A', 'one', 0, 5]], meta)
  expect(progress(phases, { hasPlan: false, isComplete: true }).done).toBe(1)
})

// --- ETA -------------------------------------------------------------------

test('kindMeans averages finished steps by kind', () => {
  const phases = run([['A', 'build 1', 0, 10 * MIN], ['A', 'build 2', 10 * MIN, 40 * MIN], ['A', 'QA', 40 * MIN, 45 * MIN]])
  const m = kindMeans(phases)
  expect(m.build).toEqual({ mean: 20 * MIN, n: 2 })
  expect(m.qa).toEqual({ mean: 5 * MIN, n: 1 })
})

test('the estimate is hidden until two steps have finished', () => {
  const phases = run([['A', 'build 1', 0, 10 * MIN], ['A', 'build 2', 10 * MIN]])
  expect(estimate(phases, { now: 15 * MIN, hasPlan: true })).toBeUndefined()
})

test('the estimate is hidden without a plan', () => {
  const phases = run([['A', 'one', 0, 1 * MIN], ['A', 'two', 1 * MIN, 2 * MIN]], { name: 'x', phases: [{ title: 'A' }] })
  expect(estimate(phases, { now: 3 * MIN, hasPlan: false })).toBeUndefined()
})

test('the estimate sums kind means over unfinished steps as a 0.8x to 1.3x range', () => {
  // build mean 20m, qa mean 10m. Left: B build 1 (20m), B QA (10m), A QA running 4m of 10m (6m left) = 36m.
  const phases = run([
    ['A', 'build 1', 0, 10 * MIN],
    ['A', 'build 2', 10 * MIN, 40 * MIN],
    ['A', 'QA', 40 * MIN],
  ])
  const withQa = { qa: { mean: 10 * MIN, n: 5 } }
  const e = estimate(phases, { now: 44 * MIN, hasPlan: true, prior: withQa })
  // remaining 36m: low 28.8m -> 30m, high 46.8m -> 45m (5 min steps under 2h)
  expect(e).toEqual({ low: 30 * MIN, high: 45 * MIN })
})

test('the prior blends with this run as (n*run + 2*prior)/(n+2)', () => {
  // this run: build mean 10m from 2 steps; prior build 40m => (2*10 + 2*40)/4 = 25m.
  const phases = run([['A', 'build 1', 0, 10 * MIN], ['A', 'build 2', 10 * MIN, 20 * MIN]], {
    name: 'x',
    phases: [{ title: 'A' }],
    plan: [{ phase: 'A', steps: ['build 1', 'build 2', 'build 3'] }],
  })
  const e = estimate(phases, { now: 20 * MIN, hasPlan: true, prior: { build: { mean: 40 * MIN, n: 3 } } })
  // remaining 25m: low 20m, high 32.5m -> 35m
  expect(e).toEqual({ low: 20 * MIN, high: 35 * MIN })
})

test('a kind with no data at all uses the mean of every finished step', () => {
  const phases = run([['A', 'build 1', 0, 10 * MIN], ['A', 'build 2', 10 * MIN, 30 * MIN]])
  // left: A QA (15m overall mean), B build 1 (15m), B QA (15m) = 45m -> 36m..58.5m -> 35m..60m
  expect(estimate(phases, { now: 30 * MIN, hasPlan: true })).toEqual({ low: 35 * MIN, high: 60 * MIN })
})

test('estimates of two hours or more round to half hours', () => {
  const meta = { name: 'x', phases: [{ title: 'A' }], plan: [{ phase: 'A', steps: ['build 1', 'build 2', 'build 3', 'build 4', 'build 5'] }] }
  const phases = run([['A', 'build 1', 0, HOUR], ['A', 'build 2', HOUR, 2 * HOUR]], meta)
  // left 3h: low 2.4h -> 2.5h, high 3.9h -> 4h
  expect(estimate(phases, { now: 2 * HOUR, hasPlan: true })).toEqual({ low: 2.5 * HOUR, high: 4 * HOUR })
})

test('a running step past its mean adds nothing', () => {
  const meta = { name: 'x', phases: [{ title: 'A' }], plan: [{ phase: 'A', steps: ['build 1', 'build 2', 'build 3'] }] }
  const phases = run([['A', 'build 1', 0, 10 * MIN], ['A', 'build 2', 10 * MIN, 20 * MIN], ['A', 'build 3', 20 * MIN]], meta)
  expect(estimate(phases, { now: 60 * MIN, hasPlan: true })).toEqual({ low: 0, high: 0 })
})

// --- overrun ----------------------------------------------------------------

test('overrun is amber past 2x the kind mean and red past 4x', () => {
  const means = { build: { mean: 10 * MIN, n: 2 } }
  const step = { kind: 'build', state: 'running' as const, startedAt: 0 }
  expect(overrun(step, means, 15 * MIN)).toEqual({ level: 'ok', ratio: 1.5 })
  expect(overrun(step, means, 21 * MIN)).toEqual({ level: 'amber', ratio: 2.1 })
  expect(overrun(step, means, 41 * MIN)).toEqual({ level: 'red', ratio: 4.1 })
})

test('overrun is ok without a mean or for a step that is not running', () => {
  expect(overrun({ kind: 'qa', state: 'running', startedAt: 0 }, {}, HOUR).level).toBe('ok')
  expect(overrun({ kind: 'build', state: 'done', startedAt: 0 }, { build: { mean: 1, n: 1 } }, HOUR).level).toBe('ok')
})

// --- headline and durations ------------------------------------------------------

test('headline takes the first N/M or "N of M passed" from a summary', () => {
  expect(headline('EditMode passes 2070 of 2070, PlayMode 250 of 250')).toBe('2070/2070')
  expect(headline('Tests: 2112/2112 passed, 0 failed')).toBe('2112/2112')
  expect(headline('No numbers here')).toBeUndefined()
  expect(headline(undefined)).toBeUndefined()
})

test('headline ignores dates and versions', () => {
  expect(headline('Released 2026/12/16 as v1/2, then 12 of 14 passed')).toBe('12/14')
})

test('formatDuration is short and readable', () => {
  expect(formatDuration(45_000)).toBe('45s')
  expect(formatDuration(48 * MIN)).toBe('48m')
  expect(formatDuration(70 * MIN)).toBe('1h10m')
  expect(formatDuration(7 * HOUR + 12 * MIN)).toBe('7h12m')
  expect(formatDuration(26 * HOUR)).toBe('26h00m')
})
