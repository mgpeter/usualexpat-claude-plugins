// Presses in the pane and the bar, and /workflow-info, through the real hooks.
import { expect, test } from 'claude-code/testing'
import { DIR, fixture, harness, launch, lines, MIN, RECORD, writeJournal } from './harness'

const PANE = {
  plugin: 'ue-workflows',
  surface: 'terminal',
  component: 'Pane',
  requestId: 'ue-workflows',
  props: { title: 'Workflows', isFocused: true, bodyColumns: 90, placement: 'dock', scroll: { offset: 0, bodyRows: 60 }, view: {} },
} as const
const BAND = {
  plugin: 'ue-workflows',
  surface: 'terminal',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 4, bodyColumns: 100, scroll: { offset: 0, bodyRows: 4 }, view: {} },
} as const

test('/workflow-info opens the pane, and closes it when open', async ($, on) => {
  const h = harness(on)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const opened = await $.command.run({ command: 'workflow-info', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 160 } })
  expect(JSON.stringify(opened)).toContain('Workflow pane opened.')
  expect([...h.panes]).toEqual(['ue-workflows'])
  const closed = await $.command.run({ command: 'workflow-info', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 160 } })
  expect(JSON.stringify(closed)).toContain('Workflow pane closed.')
  expect([...h.panes]).toEqual([])
})

test('the bar appears with the Workflow call and its button toggles the pane', async ($, on) => {
  const h = harness(on)
  await launch($, h)
  const ui = await $.ui.mount(BAND)
  expect((await ui.find({ type: 'Text', text: /^⟳/ }))?.text).toBe('⟳ oo-phase2-batch · 0/4 phases')
  await ui.press({ key: 'workflow' })
  expect([...h.panes]).toEqual(['ue-workflows'])
  await ui.unmount()
})

test('pressing a phase folds or opens it; pressing a step expands it; copy puts the transcript path on the clipboard', async ($, on) => {
  const h = harness(on)
  await launch($, h)
  writeJournal(h, 3)
  await h.clock.advance(6_000)
  const ui = await $.ui.mount(PANE)
  const phase = 'phase:wf_c607a74a-7b8:Earth station board depth'
  // The phase has a finished step and nothing running: folded.
  expect(await ui.find({ type: 'Text', text: /^ add many small stackable jobs/ })).toBeUndefined()
  await ui.press({ key: phase })
  const stepRow = await ui.find({ type: 'Text', text: /^ add many small stackable jobs/ })
  expect(stepRow).toBeDefined()
  const step = 'step:wf_c607a74a-7b8:Earth station board depth::u:add many small stackable jobs to the Earth station board'
  await ui.press({ key: step })
  expect(await ui.find({ type: 'Text', text: /^I finished task 7/ })).toBeDefined()
  await ui.press({ key: `copy:wf_c607a74a-7b8:Earth station board depth::u:add many small stackable jobs to the Earth station board` })
  expect(h.copies).toEqual([`${DIR}/agent-a3b0f498151848333.jsonl`])
  await ui.unmount()
})

test('a killed run pins its banner until Dismiss is pressed, then the bar clears', async ($, on) => {
  const h = harness(on)
  await launch($, h)
  writeJournal(h, lines.length)
  await h.clock.advance(6_000)
  h.disk[RECORD] = { text: fixture('wf_c607a74a-7b8.json'), mtimeMs: h.clock.now() }
  await h.clock.advance(6_000)
  const ui = await $.ui.mount(PANE)
  expect((await ui.find({ type: 'Text', text: /^✕ killed/ }))?.text).toBe('✕ killed: generate the NPC fleet and its agents')
  // Still there long after the run ended.
  await h.clock.advance(30 * MIN)
  expect(await ui.find({ type: 'Text', text: /^✕ killed/ })).toBeDefined()
  await ui.press({ key: 'dismiss:wf_c607a74a-7b8' })
  expect(await ui.find({ type: 'Text', text: /^✕ killed/ })).toBeUndefined()
  await ui.unmount()
  const bar = await $.ui.mount(BAND)
  expect(await bar.find({ type: 'Text', text: /^✕/ })).toBeUndefined()
  await bar.unmount()
})
