import { expect, test } from 'claude-code/testing'
import {
  applyJournal,
  applyLaunch,
  applyProbe,
  applySpawn,
  attention,
  AUTO_OPEN_MS,
  barRun,
  cleanMeta,
  dueProbes,
  endRun,
  newRun,
  powerChip,
  priorFrom,
  priorsAfter,
  probeChip,
  refresh,
  shouldAutoOpen,
  specDirsFromArgs,
} from '../hooks/run'
import type { Chip, Run } from '../types'

const MIN = 60_000
const SCRIPT = `export const meta = {
  name: 'demo',
  phases: [{ title: 'One' }, { title: 'Two' }],
  plan: [{ phase: 'One', steps: ['build 1', 'QA'] }, { phase: 'Two', steps: ['build 2'] }],
  probes: [{ name: 'Unity', argv: ['curl', '-sf', 'http://127.0.0.1:8090/ping'], everyMin: 2 }, { name: 'bad', argv: 'curl x' }],
}`

function demo(now = 0): Run {
  return applyLaunch(newRun('toolu_1', { script: SCRIPT }, now), { runId: 'wf_1', transcriptDir: '/s/subagents/workflows/wf_1' }, now)
}

// --- power ---------------------------------------------------------------------------

const AC = "Now drawing from 'AC Power'\n -InternalBattery-0 (id=1)\t100%; charged; 0:00 remaining present: true"
const BATT = (pct: number) => `Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1)\t${pct}%; discharging; 5:00 remaining present: true`
const AWAKE = 'Assertion status system-wide:\n   PreventUserIdleSystemSleep     1\n   PreventSystemSleep             0\n'
const SLEEPY = 'Assertion status system-wide:\n   PreventUserIdleSystemSleep     0\n   PreventSystemSleep             0\n'

test('power is a dim AC note on mains, amber on battery, red when low or allowed to sleep', () => {
  expect(powerChip(AC, SLEEPY)).toEqual({ kind: 'power', level: 'ok', text: '⚡AC' })
  expect(powerChip(BATT(80), AWAKE)).toEqual({ kind: 'power', level: 'amber', text: 'battery 80%' })
  expect(powerChip(BATT(15), AWAKE).level).toBe('red')
  expect(powerChip(BATT(80), SLEEPY)).toEqual({ kind: 'power', level: 'red', text: 'battery 80%, sleep allowed' })
})

// --- probes ----------------------------------------------------------------------------

test('meta probes need a name and an argv list; a string command is dropped', () => {
  const meta = cleanMeta({ probes: [{ name: 'ok', argv: ['true'] }, { name: 'bad', argv: 'true' }, { argv: ['x'] }] })
  expect(meta.probes).toEqual([{ name: 'ok', argv: ['true'] }])
  expect(demo().track.probes).toEqual([{ name: 'Unity', argv: ['curl', '-sf', 'http://127.0.0.1:8090/ping'], everyMin: 2, fails: 0 }])
})

test('a probe is amber after one failure, red after three in a row, green again on a pass', () => {
  let run = demo()
  const chip = (r: Run): Chip | undefined => r.track.probes.map(probeChip)[0]
  expect(chip(run)).toEqual({ kind: 'probe', level: 'ok', text: 'Unity' })
  run = applyProbe(run, 'Unity', false, 1)
  expect(chip(run)?.level).toBe('amber')
  run = applyProbe(applyProbe(run, 'Unity', false, 2), 'Unity', false, 3)
  expect(chip(run)?.level).toBe('red')
  run = applyProbe(run, 'Unity', true, 4)
  expect(chip(run)?.level).toBe('ok')
})

test('probes are due at their own interval', () => {
  let run = demo()
  expect(dueProbes(run, 0).length).toBe(1)
  run = applyProbe(run, 'Unity', true, 0)
  expect(dueProbes(run, 2 * MIN - 1).length).toBe(0)
  expect(dueProbes(run, 2 * MIN).length).toBe(1)
})

test('chips show on a live run only', () => {
  let run = refresh(demo(), 0)
  expect(run.chips.map(c => c.text)).toEqual(['Unity'])
  run = refresh(endRun(run, 'completed', 5), 5)
  expect(run.chips).toEqual([])
})

// --- spawn placement and phase moves ---------------------------------------------------------

test('a spawned agent is placed at once and moved when the journal names its phase', () => {
  let run = demo(0)
  run = applyJournal(run, `${JSON.stringify({ type: 'started', key: 'k1', agentId: 'a1', label: 'build 1', phase: 'One' })}\n`, 0)
  run = applyJournal(run, `${JSON.stringify({ type: 'result', key: 'k1', agentId: 'a1', result: { summary: 'ok' } })}\n`, 10)
  // The spawn of the next agent arrives before the journal says it belongs to phase Two.
  run = applySpawn(run, 'a2', 'build 2', 20)
  run = applyJournal(run, `${JSON.stringify({ type: 'started', key: 'k2', agentId: 'a2', label: 'build 2', phase: 'Two' })}\n`, 25)
  expect(run.phases[0]?.steps.map(s => s.label)).toEqual(['build 1', 'QA'])
  const moved = run.phases[1]?.steps[0]
  expect(moved?.state).toBe('running')
  expect(moved?.agentIds).toEqual(['a2'])
  expect(moved?.startedAt).toBe(20)
})

// --- end of run -----------------------------------------------------------------------------

test('a completed run skips planned steps it never reached', () => {
  let run = applyJournal(demo(), `${JSON.stringify({ type: 'started', key: 'k1', agentId: 'a1', label: 'build 1', phase: 'One' })}\n`, 0)
  run = endRun(run, 'completed', 9)
  expect(run.phases.flatMap(p => p.steps).map(s => s.state)).toEqual(['done', 'skipped', 'skipped'])
  expect(run.failure).toBeUndefined()
})

test('a failed run names the failed step and its issue when the record gives no error', () => {
  let run = applyJournal(demo(), `${JSON.stringify({ type: 'started', key: 'k1', agentId: 'a1', label: 'build 1', phase: 'One' })}\n`, 0)
  run = applyJournal(run, `${JSON.stringify({ type: 'result', key: 'k1', agentId: 'a1', error: 'x', result: { summary: 'red', issues: ['Gate failed: 3 tests red'] } })}\n`, 5)
  run = endRun(run, 'failed', 6)
  expect(run.failure).toEqual({ step: 'build 1', reason: 'Gate failed: 3 tests red' })
})

// --- attention ---------------------------------------------------------------------------------

test('the end of a run toasts, routine changes do not', () => {
  const live = refresh(demo(0), 0)
  const moved = applyJournal(live, `${JSON.stringify({ type: 'started', key: 'k1', agentId: 'a1', label: 'build 1', phase: 'One' })}\n`, 1)
  expect(attention(live, refresh(moved, 1), 1).toast).toBeUndefined()
  const done = refresh(endRun(moved, 'completed', 90 * MIN), 90 * MIN)
  expect(attention(moved, done, 90 * MIN).toast).toBe('✓ demo finished in 1h30m')
  const killed = refresh(endRun(moved, 'killed', 3 * MIN, 'Error: Workflow aborted'), 3 * MIN)
  expect(attention(moved, killed, 3 * MIN).toast).toBe('✕ demo killed: build 1')
})

test('a chip turning red toasts once a minute at most, and not again when it flaps within 10 minutes', () => {
  const base = refresh(demo(0), 0)
  const red = (run: Run): Run => ({ ...run, chips: [{ kind: 'power', level: 'red', text: 'battery 12%' }] })
  const clear = (run: Run): Run => ({ ...run, chips: [] })

  const first = attention(base, red(base), 0)
  expect(first.toast).toBe('⚠ demo: battery 12%')
  // Still red: no new toast.
  expect(attention(first.run, red(first.run), 30_000).toast).toBeUndefined()
  // Clears, and turns red again 5 minutes later: quiet.
  const cleared = attention(first.run, clear(first.run), 2 * MIN).run
  const again = attention(cleared, red(cleared), 5 * MIN)
  expect(again.toast).toBeUndefined()
  // Clears and returns more than 10 minutes after that: toasts again.
  const cleared2 = attention(again.run, clear(again.run), 6 * MIN).run
  expect(attention(cleared2, red(cleared2), 16 * MIN).toast).toBe('⚠ demo: battery 12%')
})

test('two toasts within a minute: the second waits its turn and is dropped', () => {
  const base = refresh(demo(0), 0)
  const first = attention(base, { ...base, chips: [{ kind: 'probe', level: 'red', text: 'Unity ✕3' }] }, 0)
  expect(first.toast).toBeDefined()
  const ended = refresh(endRun(first.run, 'failed', 20_000, 'boom'), 20_000)
  expect(attention(first.run, ended, 20_000).toast).toBeUndefined()
})

test('the pane opens itself once, after a run has been live for 5 minutes', () => {
  const run = demo(0)
  expect(shouldAutoOpen(run, AUTO_OPEN_MS - 1)).toBe(false)
  expect(shouldAutoOpen(run, AUTO_OPEN_MS)).toBe(true)
  expect(shouldAutoOpen({ ...run, wasAutoOpened: true }, AUTO_OPEN_MS)).toBe(false)
  expect(shouldAutoOpen(endRun(run, 'completed', 1), AUTO_OPEN_MS)).toBe(false)
})

// --- bar choice ------------------------------------------------------------------------------------

test('the bar shows the newest live run with +N, an undismissed failure, or a run that just finished', () => {
  const a = demo(0)
  const b = { ...demo(10), runId: 'wf_2', name: 'second' }
  expect(barRun([a, b], 20)).toEqual({ run: b, more: 1 })
  const failed = endRun(a, 'failed', 30, 'boom')
  expect(barRun([failed], 40)?.run.runId).toBe('wf_1')
  expect(barRun([{ ...failed, isBannerDismissed: true }], 40)).toBeUndefined()
  const done = endRun(a, 'completed', 100)
  expect(barRun([done], 100 + 59_000)?.run.status).toBe('completed')
  expect(barRun([done], 100 + 60_000)).toBeUndefined()
})

// --- ETA priors ------------------------------------------------------------------------------------

test('priors keep the last five runs and average their per-kind means', () => {
  let stored: unknown = undefined
  for (let i = 1; i <= 7; i++) {
    let run = applyJournal(demo(0), `${JSON.stringify({ type: 'started', key: 'k', agentId: 'a1', label: 'build 1', phase: 'One' })}\n`, 0)
    run = applyJournal(run, `${JSON.stringify({ type: 'result', key: 'k', agentId: 'a1', result: { summary: 'ok' } })}\n`, i * 10 * MIN)
    stored = priorsAfter(stored, { ...run, status: 'completed' })
  }
  expect((stored as unknown[]).length).toBe(5)
  expect(priorFrom(stored)).toEqual({ build: { mean: 50 * MIN, n: 5 } })
  expect(priorFrom(undefined)).toBeUndefined()
  expect(priorFrom([{ build: { mean: 'x' } }])).toBeUndefined()
})

test('a prior gives an ETA range blended with this run', () => {
  const run = { ...demo(0), track: { ...demo(0).track, prior: { build: { mean: 60 * MIN, n: 5 }, qa: { mean: 30 * MIN, n: 5 } } } }
  let r = applyJournal(run, `${JSON.stringify({ type: 'started', key: 'k1', agentId: 'a1', label: 'build 1', phase: 'One' })}\n`, 0)
  r = applyJournal(r, `${JSON.stringify({ type: 'result', key: 'k1', agentId: 'a1', result: {} })}\n`, 30 * MIN)
  r = applyJournal(r, `${JSON.stringify({ type: 'started', key: 'k2', agentId: 'a2', label: 'QA', phase: 'One' })}\n`, 30 * MIN)
  r = applyJournal(r, `${JSON.stringify({ type: 'result', key: 'k2', agentId: 'a2', result: {} })}\n`, 60 * MIN)
  const eta = refresh(r, 60 * MIN).eta
  // build 2 is left: (1 * 30 + 2 * 60) / 3 = 50 minutes, shown as 40 to 65.
  expect(eta).toEqual({ low: 40 * MIN, high: 65 * MIN })
})

// --- spec folders ---------------------------------------------------------------------------------

test('spec folders come from args.specs[].dir or any string under docs/specs/', () => {
  expect(specDirsFromArgs({ specs: [{ dir: 'docs/specs/2026-01-01-a/' }] })).toEqual(['docs/specs/2026-01-01-a'])
  expect(specDirsFromArgs(['work on /repo/docs/specs/2026-01-02-b/tasks.md', 'docs/specs/2026-01-02-b'])).toEqual(['docs/specs/2026-01-02-b'])
  expect(specDirsFromArgs('nothing here')).toEqual([])
  expect(specDirsFromArgs(undefined)).toEqual([])
})
