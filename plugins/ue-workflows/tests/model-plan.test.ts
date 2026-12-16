import { expect, test } from 'claude-code/testing'
import {
  agentFinished,
  agentStarted,
  buildPlan,
  parseLiteral,
  parseMeta,
  stepKind,
  stripPrefix,
} from '../hooks/model'
import type { Phase, Step } from '../types'


function ph(phases: readonly Phase[], i: number): Phase {
  const p = phases[i]
  if (!p) throw new Error(`no phase ${i}`)
  return p
}
function step(phases: readonly Phase[], i: number, j: number): Step {
  const s = ph(phases, i).steps[j]
  if (!s) throw new Error(`no step ${i}.${j}`)
  return s
}

// --- meta literal parser -------------------------------------------------

test('parseLiteral reads objects, arrays, numbers, booleans and null', () => {
  expect(parseLiteral('{ a: 1, b: [true, false, null], c: -2.5 }')).toEqual({
    a: 1,
    b: [true, false, null],
    c: -2.5,
  })
})

test('parseLiteral accepts every quote style and quoted keys', () => {
  expect(parseLiteral(`{ 'a': "x", "b": 'y', c: \`z\` }`)).toEqual({ a: 'x', b: 'y', c: 'z' })
})

test('parseLiteral handles escapes inside strings', () => {
  expect(parseLiteral(`{ a: 'it\\'s', b: "say \\"hi\\"\\n" }`)).toEqual({ a: "it's", b: 'say "hi"\n' })
})

test('parseLiteral skips line and block comments and trailing commas', () => {
  const text = `{
    // the name
    name: 'x', /* inline */
    phases: [ { title: 'A', }, ],
  }`
  expect(parseLiteral(text)).toEqual({ name: 'x', phases: [{ title: 'A' }] })
})

test('parseLiteral throws on anything that is not a literal', () => {
  expect(() => parseLiteral('{ a: foo() }')).toThrow()
  expect(() => parseLiteral('{ a: `x${y}` }')).toThrow()
  expect(() => parseLiteral('{ a: 1')).toThrow()
})

test('parseMeta finds the meta export in a script', () => {
  const script = `export const meta = {
  name: 'oo-phase2-batch',
  description: 'Orbital Operator batch',
  phases: [
    { title: 'Earth station board depth', detail: 'small jobs' },
    { title: 'NPC traffic' },
  ],
  plan: [{ phase: 'NPC traffic', steps: ['build 1', 'QA'] }],
}

const SCRATCH = '/tmp/x'
phase('NPC traffic')`
  const r = parseMeta(script)
  expect(r.ok).toBe(true)
  expect(r.meta?.name).toBe('oo-phase2-batch')
  expect(r.meta?.phases?.length).toBe(2)
  expect(r.meta?.plan?.[0]?.steps).toEqual(['build 1', 'QA'])
})

test('parseMeta reports a failure instead of throwing', () => {
  expect(parseMeta('const x = 1').ok).toBe(false)
  const bad = parseMeta('export const meta = { name: NAME }')
  expect(bad.ok).toBe(false)
  expect(typeof bad.error).toBe('string')
})

test('parseMeta ignores braces inside strings and comments', () => {
  const r = parseMeta(`export const meta = { name: 'a } b', /* } */ description: "{" }\nfoo()`)
  expect(r.ok).toBe(true)
  expect(r.meta?.name).toBe('a } b')
})

// --- kinds and prefixes ---------------------------------------------------

test('stepKind is the first word for the known kinds, else other', () => {
  expect(stepKind('build 3')).toBe('build')
  expect(stepKind('QA')).toBe('qa')
  expect(stepKind('qa pass')).toBe('qa')
  expect(stepKind('Fix findings')).toBe('fix')
  expect(stepKind('commit gate')).toBe('commit')
  expect(stepKind('stack light jobs')).toBe('other')
})

test('stripPrefix drops the phase prefix before the first colon', () => {
  expect(stripPrefix('Earth board: add many small jobs')).toBe('add many small jobs')
  expect(stripPrefix('build 1 fleet LOD')).toBe('build 1 fleet LOD')
  expect(stripPrefix('NPC traffic: build 2: ports')).toBe('build 2: ports')
})

// --- plan building and matching ------------------------------------------

const META = {
  name: 'batch',
  phases: [{ title: 'Earth board', detail: 'small jobs' }, { title: 'NPC traffic' }],
  plan: [
    { phase: 'Earth board', steps: ['build 1', 'QA', 'commit'] },
    { phase: 'NPC traffic', steps: ['build 1', 'build 10', 'QA'] },
  ],
}

test('buildPlan lays out phases and planned steps, all queued', () => {
  const phases = buildPlan(META)
  expect(phases.map(p => p.title)).toEqual(['Earth board', 'NPC traffic'])
  expect(ph(phases, 0).detail).toBe('small jobs')
  expect(ph(phases, 0).steps.map(s => s.label)).toEqual(['build 1', 'QA', 'commit'])
  expect(ph(phases, 1).steps.every(s => s.state === 'queued' && s.planned)).toBe(true)
  expect(step(phases, 1, 2).kind).toBe('qa')
})

test('buildPlan without a plan gives phases with no steps', () => {
  const phases = buildPlan({ name: 'x', phases: [{ title: 'A' }, { title: 'B' }] })
  expect(phases.length).toBe(2)
  expect(ph(phases, 0).steps.length).toBe(0)
})

test('buildPlan falls back to record phases when meta has none', () => {
  const phases = buildPlan(undefined, [{ title: 'Only' }])
  expect(phases.map(p => p.title)).toEqual(['Only'])
})

test('a plan entry naming an unknown phase adds that phase', () => {
  const phases = buildPlan({ name: 'x', phases: [{ title: 'A' }], plan: [{ phase: 'B', steps: ['build'] }] })
  expect(phases.map(p => p.title)).toEqual(['A', 'B'])
})

test('an agent matches a planned step by prefix after the phase prefix', () => {
  let phases = buildPlan(META)
  phases = agentStarted(phases, { agentId: 'a1', label: 'Earth board: build 1 the jobs', phase: 'Earth board', at: 100 })
  const s = step(phases, 0, 0)
  expect(s.state).toBe('running')
  expect(s.agentIds).toEqual(['a1'])
  expect(s.startedAt).toBe(100)
})

test('matching respects word boundaries: build 10 is not build 1', () => {
  let phases = buildPlan(META)
  phases = agentStarted(phases, { agentId: 'a1', label: 'NPC traffic: build 10 inspection', phase: 'NPC traffic', at: 1 })
  expect(step(phases, 1, 0).state).toBe('queued')
  expect(step(phases, 1, 1).state).toBe('running')
})

test('matching is case-insensitive', () => {
  let phases = buildPlan(META)
  phases = agentStarted(phases, { agentId: 'q1', label: 'Earth board: qa pass on stacking', phase: 'Earth board', at: 1 })
  expect(step(phases, 0, 1).state).toBe('running')
})

test('parallel voters on one step count as one step, done when the last finishes', () => {
  let phases = buildPlan(META)
  phases = agentStarted(phases, { agentId: 'q1', label: 'Earth board: QA stack jobs', phase: 'Earth board', at: 10 })
  phases = agentStarted(phases, { agentId: 'q2', label: 'Earth board: QA stack jobs', phase: 'Earth board', at: 12 })
  expect(ph(phases, 0).steps.length).toBe(3)
  expect(step(phases, 0, 1).agentIds).toEqual(['q1', 'q2'])
  phases = agentFinished(phases, { agentId: 'q1', at: 50, summary: 'first' })
  expect(step(phases, 0, 1).state).toBe('running')
  phases = agentFinished(phases, { agentId: 'q2', at: 60, summary: 'second' })
  expect(step(phases, 0, 1).state).toBe('done')
  expect(step(phases, 0, 1).endedAt).toBe(60)
  expect(step(phases, 0, 1).summary).toBe('second')
})

test('an agent matching no planned step becomes an unplanned step in its phase', () => {
  let phases = buildPlan(META)
  phases = agentStarted(phases, { agentId: 'x1', label: 'Earth board: stack light jobs as QA', phase: 'Earth board', at: 5 })
  const extra = step(phases, 0, 3)
  expect(extra.planned).toBe(false)
  expect(extra.label).toBe('stack light jobs as QA')
  expect(extra.state).toBe('running')
})

test('an agent whose phase is unknown goes into a phase of that name', () => {
  let phases = buildPlan(META)
  phases = agentStarted(phases, { agentId: 'z', label: 'cleanup', phase: 'Wrap up', at: 5 })
  expect(ph(phases, 2).title).toBe('Wrap up')
  expect(step(phases, 2, 0).label).toBe('cleanup')
})

test('an agent with no phase goes into the last phase that has started', () => {
  let phases = buildPlan(META)
  phases = agentStarted(phases, { agentId: 'a1', label: 'Earth board: build 1', phase: 'Earth board', at: 1 })
  phases = agentStarted(phases, { agentId: 'b', label: 'side job', at: 2 })
  expect(ph(phases, 0).steps.some(s => s.label === 'side job')).toBe(true)
})

test('a failed agent fails its step', () => {
  let phases = buildPlan(META)
  phases = agentStarted(phases, { agentId: 'a1', label: 'Earth board: build 1', phase: 'Earth board', at: 1 })
  phases = agentFinished(phases, { agentId: 'a1', at: 9, failed: true })
  expect(step(phases, 0, 0).state).toBe('failed')
})

test('the same agent started twice is not counted twice', () => {
  let phases = buildPlan(META)
  const ev = { agentId: 'a1', label: 'Earth board: build 1', phase: 'Earth board', at: 1 }
  phases = agentStarted(phases, ev)
  phases = agentStarted(phases, ev)
  expect(step(phases, 0, 0).agentIds).toEqual(['a1'])
})

test('model functions never mutate their input', () => {
  const phases = buildPlan(META)
  const before = JSON.stringify(phases)
  agentStarted(phases, { agentId: 'a1', label: 'Earth board: build 1', phase: 'Earth board', at: 1 })
  expect(JSON.stringify(phases)).toBe(before)
})
