// Render tests: the pane and the bar from seeded state, on more than one surface.
import { expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'
import { applyJournal, applyLaunch, applyTranscriptSize, endRun, newRun, refresh } from '../hooks/run'
import type { Run } from '../types'

const MIN = 60_000
const T0 = 1_800_000_000_000
const SURFACES = ['terminal', 'desktop'] as const

const SCRIPT = `export const meta = {
  name: 'oo-phase2-batch',
  phases: [{ title: 'Earth board' }, { title: 'NPC traffic' }, { title: 'Distress calls' }],
  plan: [
    { phase: 'Earth board', steps: ['build', 'QA', 'commit'] },
    { phase: 'NPC traffic', steps: ['build 1', 'build 2', 'build 3', 'QA', 'fix', 'commit'] },
    { phase: 'Distress calls', steps: ['build', 'QA', 'fix', 'commit', 'gate'] },
  ],
  probes: [{ name: 'Unity', argv: ['true'] }],
}`

const started = (id: string, label: string, phase: string) =>
  `${JSON.stringify({ type: 'started', key: `k-${id}`, agentId: id, label, phase })}\n`
const result = (id: string, summary: string) =>
  `${JSON.stringify({ type: 'result', key: `k-${id}`, agentId: id, result: { summary, filesChanged: ['a.cs', 'b.cs'] } })}\n`

/** A live run: Earth board done, NPC traffic on build 3. */
function liveRun(): Run {
  let run = applyLaunch(newRun('toolu_1', { script: SCRIPT }, T0), { runId: 'wf_1', transcriptDir: '/s/subagents/workflows/wf_1' }, T0)
  const steps: Array<[string, string, string, number, number]> = [
    ['a1', 'Earth board: build stackable jobs', 'Earth board', 0, 40],
    ['a2', 'Earth board: QA the board', 'Earth board', 40, 60],
    ['a3', 'Earth board: commit', 'Earth board', 60, 70],
    ['a4', 'NPC traffic: build 1 fleet', 'NPC traffic', 70, 110],
    ['a5', 'NPC traffic: build 2 ports', 'NPC traffic', 110, 150],
  ]
  for (const [id, label, phase, from, to] of steps) {
    run = applyJournal(run, started(id, label, phase), T0 + from * MIN)
    run = applyJournal(run, result(id, id === 'a3' ? 'Committed: EditMode 2070 of 2070 passed.' : `Step ${id} went well.`), T0 + to * MIN)
  }
  run = applyJournal(run, started('a6', 'NPC traffic: build 3 traffic control', 'NPC traffic'), T0 + 150 * MIN)
  run = { ...run, logs: ['Earth board commit: 16018bb', 'NPC build 1: 2100/2100', 'NPC build 2: 2112/2112 passed'], lastCommit: 'a91c3e2 Add port queue (12 minutes ago)' }
  run = { ...run, track: { ...run.track, power: { kind: 'power', level: 'ok', text: '⚡AC' } } }
  return refresh(run, T0 + 170 * MIN)
}

function failedRun(): Run {
  const run = endRun(liveRun(), 'killed', T0 + 171 * MIN, 'Error: Workflow aborted')
  return refresh({ ...run, failure: { ...run.failure, reason: 'Error: Workflow aborted', commit: 'a91c3e2 Add port queue' } }, T0 + 171 * MIN)
}

type Seed = { runs: Run[]; now: number; isMotionReduced?: boolean; savvy?: { isFinished: boolean } | null }

function seed(on: On, s: Seed): void {
  on('state.get', (_, e) => {
    const ev = e as { plugin: string; key: string }
    if (ev.plugin === 'savvy-progress') return { value: { value: s.savvy ?? null, version: 1 } }
    const values: Record<string, unknown> = {
      runs: { shape: 'runs-1', value: s.runs },
      now: s.now,
      isMotionReduced: s.isMotionReduced ?? false,
    }
    return { value: { value: values[ev.key], version: 1 } }
  })
}

function pane(surface: (typeof SURFACES)[number], bodyColumns = 80) {
  return {
    plugin: 'ue-workflows',
    surface,
    component: 'Pane',
    requestId: 'ue-workflows',
    props: { title: 'Workflows', isFocused: false, bodyColumns, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
  } as const
}

function band(surface: (typeof SURFACES)[number]) {
  return {
    plugin: 'ue-workflows',
    surface,
    component: 'AbovePrompt',
    props: { hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 4, bodyColumns: 100, scroll: { offset: 0, bodyRows: 4 }, view: {} },
  } as const
}

test('the empty state says no workflow has run and mentions meta.plan', async ($, on) => {
  seed(on, { runs: [], now: T0 })
  for (const surface of SURFACES) {
    const ui = await $.ui.mount(pane(surface))
    expect((await ui.find({ type: 'Text', text: /No workflow has run/ }))?.text).toBe('No workflow has run in this session.')
    expect(await ui.find({ type: 'Text', text: /meta\.plan/ })).toBeDefined()
    await ui.unmount()
  }
})

test('a live run shows its header, figure, chips, tree, running step and footer', async ($, on) => {
  const run = liveRun()
  seed(on, { runs: [run], now: T0 + 170 * MIN })
  for (const surface of SURFACES) {
    const ui = await $.ui.mount(pane(surface))
    expect((await ui.find({ type: 'Text', text: /^oo-phase2-batch$/ }))?.text).toBe('oo-phase2-batch')
    expect((await ui.find({ type: 'Text', text: /▶ 2h50m/ }))?.text).toMatch(/^▶ 2h50m {2}ETA ~/)
    expect((await ui.find({ type: 'Text', text: /steps$/ }))?.text).toBe('▰▰▰▰▰▱▱▱▱▱▱▱▱▱  5/14 steps')
    expect(await ui.find({ type: 'Text', text: /^⚡AC$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^Unity$/ })).toBeDefined()
    // Finished phase folded with duration and headline; running phase open; queued phase counts its steps.
    expect((await ui.find({ type: 'Text', text: /✓ Earth board/ }))?.text).toBe('✓ Earth board')
    expect(await ui.find({ type: 'Text', text: /^ {2}1h10m {2}2070\/2070$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^ build stackable jobs$/ })).toBeUndefined()
    expect((await ui.find({ type: 'Text', text: /NPC traffic$/ }))?.text).toBe('▾ NPC traffic')
    expect(await ui.find({ type: 'Text', text: /^ build 3$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^ {2}20m$/ })).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /Distress calls/ }))?.text).toBe('○ Distress calls')
    expect(await ui.find({ type: 'Text', text: /^ {2}5 steps$/ })).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /^last: / }))?.text).toBe('last: a91c3e2 Add port queue (12 minutes ago)')
    expect((await ui.find({ type: 'Text', text: /^log ▸/ }))?.text).toBe('log ▸ NPC build 2: 2112/2112 passed')
    await ui.unmount()
  }
})

test('selecting a step expands its summary first, then lists, facts and a copy button', async ($, on) => {
  const run = liveRun()
  const opened: Run = { ...run, track: { ...run.track, openStep: 'NPC traffic::build 2' }, phases: run.phases.map(p => ({ ...p, steps: p.steps.map(s => (s.key === 'NPC traffic::build 2' ? { ...s, model: 'claude-opus-5-5', tokens: 211866 } : s)) })) }
  seed(on, { runs: [opened], now: T0 + 170 * MIN })
  const ui = await $.ui.mount(pane('terminal'))
  expect(await ui.find({ type: 'Text', text: /^Step a5 went well\.$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^filesChanged \(2\)$/ })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /tokens/ }))?.text).toBe('claude-opus-5-5 · 212k tokens · 40m')
  expect(await ui.find({ type: 'Button', key: 'copy:wf_1:NPC traffic::build 2' })).toBeDefined()
  await ui.unmount()
})

test('a failed run pins a red banner with the step, the reason and the last commit', async ($, on) => {
  seed(on, { runs: [failedRun()], now: T0 + 172 * MIN })
  for (const surface of SURFACES) {
    const ui = await $.ui.mount(pane(surface))
    expect((await ui.find({ type: 'Text', text: /^✕ killed/ }))?.text).toBe('✕ killed: build 3')
    expect(await ui.find({ type: 'Text', text: /^Error: Workflow aborted$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^last commit: a91c3e2/ })).toBeDefined()
    expect(await ui.find({ type: 'Button', key: 'dismiss:wf_1' })).toBeDefined()
    await ui.unmount()
  }
})

test('a dismissed banner is gone', async ($, on) => {
  seed(on, { runs: [{ ...failedRun(), isBannerDismissed: true }], now: T0 + 172 * MIN })
  const ui = await $.ui.mount(pane('terminal'))
  expect(await ui.find({ type: 'Text', text: /^✕ killed/ })).toBeUndefined()
  await ui.unmount()
})

test('several runs stack newest first; a finished one folds to its header', async ($, on) => {
  const old = { ...failedRun(), runId: 'wf_0', name: 'older-run', startedAt: T0 - 60 * MIN, isBannerDismissed: true }
  const live = { ...liveRun(), runId: 'wf_2', name: 'newer-run' }
  seed(on, { runs: [old, live], now: T0 + 170 * MIN })
  const ui = await $.ui.mount(pane('terminal'))
  expect(await ui.find({ type: 'Text', text: /^newer-run$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^older-run$/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'remove:wf_0' })).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'remove:wf_2' })).toBeUndefined()
  await ui.unmount()
})

test('below 60 columns step durations and the log feed drop', async ($, on) => {
  seed(on, { runs: [liveRun()], now: T0 + 170 * MIN })
  const ui = await $.ui.mount(pane('terminal', 44))
  expect(await ui.find({ type: 'Text', text: /^ build 3$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^ {2}20m$/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /^log ▸/ })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /steps$/ }))?.text).toBe('▰▰▰▱▱▱▱▱  5/14 steps')
  await ui.unmount()
})

test('the running step pulses once a second, and not under reduced motion', async ($, on) => {
  const local: Seed = { runs: [liveRun()], now: T0 + 170 * MIN, isMotionReduced: false }
  seed(on, local)
  const glyphs = async (now: number, isMotionReduced: boolean): Promise<string[]> => {
    local.now = now
    local.isMotionReduced = isMotionReduced
    const out: string[] = []
    const ui = await $.ui.mount(pane('terminal'))
    for (const g of ['●', '◉']) if (await ui.find({ type: 'Text', text: new RegExp(`^${g}$`) })) out.push(g)
    await ui.unmount()
    return out
  }
  expect(await glyphs(T0 + 170 * MIN, false)).toEqual(['●'])
  expect(await glyphs(T0 + 170 * MIN + 1000, false)).toEqual(['◉'])
  expect(await glyphs(T0 + 170 * MIN + 1000, true)).toEqual(['●'])
})

test('an unreadable journal shows a dim note with the last good read', async ($, on) => {
  const run = liveRun()
  const broken = { ...run, note: 'Cannot read journal.jsonl: EACCES', track: { ...run.track, lastGoodReadAt: T0 + 158 * MIN } }
  seed(on, { runs: [broken], now: T0 + 170 * MIN })
  const ui = await $.ui.mount(pane('terminal'))
  expect((await ui.find({ type: 'Text', text: /Cannot read/ }))?.text).toBe('Cannot read journal.jsonl: EACCES (last good read 12m ago)')
  // The tree keeps its last state.
  expect(await ui.find({ type: 'Text', text: /^ build 3$/ })).toBeDefined()
  await ui.unmount()
})

test('an overrunning step is marked, and the chip colours the bar', async ($, on) => {
  const run = refresh(liveRun(), T0 + 240 * MIN)
  seed(on, { runs: [run], now: T0 + 240 * MIN })
  const ui = await $.ui.mount(pane('terminal'))
  // build steps take 40 minutes; build 3 has run 90: 2.3x.
  expect(await ui.find({ type: 'Text', text: /^ ⚠ 2\.3x$/ })).toBeDefined()
  expect(run.chips.find(c => c.kind === 'overrun')?.level).toBe('amber')
  await ui.unmount()
})

// --- bar ----------------------------------------------------------------------------------

test('the bar shows title, phase, step, figure and ETA in one line, with a pane button', async ($, on) => {
  seed(on, { runs: [liveRun()], now: T0 + 170 * MIN })
  for (const surface of SURFACES) {
    const ui = await $.ui.mount(band(surface))
    const line = await ui.find({ type: 'Text', text: /^⟳/ })
    expect(line?.text).toMatch(/^⟳ oo-phase2-batch · NPC traffic · build 3 · 5\/14 steps · ETA ~\d/)
    expect(await ui.find({ type: 'Button', key: 'workflow' })).toBeDefined()
    await ui.unmount()
  }
})

test('the bar counts other live runs with +N', async ($, on) => {
  const a = liveRun()
  const b = { ...liveRun(), runId: 'wf_9', name: 'review', startedAt: T0 + 160 * MIN }
  seed(on, { runs: [a, b], now: T0 + 170 * MIN })
  const ui = await $.ui.mount(band('terminal'))
  expect((await ui.find({ type: 'Text', text: /^⟳/ }))?.text).toMatch(/^⟳ review · .* \+1$/)
  await ui.unmount()
})

test('the bar steps aside while a savvy-progress flow is active', async ($, on) => {
  seed(on, { runs: [liveRun()], now: T0 + 170 * MIN, savvy: { isFinished: false } })
  const ui = await $.ui.mount(band('terminal'))
  expect(await ui.find({ type: 'Text', text: /^⟳/ })).toBeUndefined()
  await ui.unmount()
})

test('the bar shows again once the savvy-progress flow has finished', async ($, on) => {
  seed(on, { runs: [liveRun()], now: T0 + 170 * MIN, savvy: { isFinished: true } })
  const ui = await $.ui.mount(band('terminal'))
  expect(await ui.find({ type: 'Text', text: /^⟳/ })).toBeDefined()
  await ui.unmount()
})

test('a failed run keeps a red bar until its banner is dismissed; a finished one leaves after a minute', async ($, on) => {
  seed(on, { runs: [failedRun()], now: T0 + 200 * MIN })
  const ui = await $.ui.mount(band('terminal'))
  expect((await ui.find({ type: 'Text', text: /^✕/ }))?.text).toBe('✕ oo-phase2-batch · killed: build 3 · 5/14 steps')
  await ui.unmount()
})

test('a finished run leaves the bar after a minute', async ($, on) => {
  const done = refresh(endRun(liveRun(), 'completed', T0 + 171 * MIN), T0 + 171 * MIN)
  seed(on, { runs: [done], now: T0 + 172 * MIN })
  const ui = await $.ui.mount(band('terminal'))
  expect(await ui.find({ type: 'Text', text: /^✓/ })).toBeUndefined()
  await ui.unmount()
})

test('a stalled agent colours the chip red', () => {
  const run = applyTranscriptSize(liveRun(), 'a6', 100, T0 + 150 * MIN)
  expect(refresh(run, T0 + 181 * MIN).chips.find(c => c.kind === 'stalled')?.level).toBe('red')
})
