// Replays the killed Orbital Operator batch (tests/fixtures/orbital-operator.ts) tick by
// tick through the readers and the run model, with a fake clock and a fake file system.
import { expect, test } from 'claude-code/testing'
import { headline } from '../hooks/model'
import {
  applyJournal,
  applyLaunch,
  applyRecord,
  applyTranscriptSize,
  current,
  newRun,
  refresh,
  runningAgents,
} from '../hooks/run'
import { type Io, readJournal, readRecord } from '../hooks/sources'
import type { Run, Step } from '../types'
import { files } from './fixtures/orbital-operator'

const MIN = 60_000
const T0 = 1797449627645
const SESSION = '/Users/owner/.claude/projects/-Users-owner-repos-games-solar-system-operator/session-1'
const DIR = `${SESSION}/subagents/workflows/wf_c607a74a-7b8`
const RECORD = `${SESSION}/workflows/wf_c607a74a-7b8.json`

function fixture(name: string): string {
  const text = files[name]
  if (text === undefined) throw new Error(`no fixture ${name}`)
  return text
}

const journalLines = fixture('journal.jsonl').split('\n').filter(l => l !== '')
// When each journal line was written, in minutes after the start.
const WRITTEN = [0, 0, 110, 111, 112, 140, 141, 180, 181, 230, 231]

/** A file system that shows the journal as it stood at the clock's time. */
class World implements Io {
  now = T0
  record: { text: string; mtimeMs: number } | undefined
  sizes: Record<string, number> = {}
  reads: Array<{ path: string; offset?: number; length?: number }> = []

  journal(): string {
    const shown = journalLines.filter((_, i) => T0 + (WRITTEN[i] ?? 0) * MIN <= this.now)
    return shown.map(l => `${l}\n`).join('')
  }
  async stat(path: string) {
    if (path === `${DIR}/journal.jsonl`) return { size: new TextEncoder().encode(this.journal()).length, mtimeMs: this.now }
    if (path === RECORD && this.record && this.record.mtimeMs <= this.now) return { size: this.record.text.length, mtimeMs: this.record.mtimeMs }
    const size = this.sizes[path]
    if (size !== undefined) return { size, mtimeMs: this.now }
    throw new Error(`ENOENT ${path}`)
  }
  async read(path: string, range?: { offset: number; length: number }) {
    this.reads.push({ path, ...(range ?? {}) })
    if (path === `${DIR}/journal.jsonl`) {
      const bytes = new TextEncoder().encode(this.journal())
      const slice = range ? bytes.slice(range.offset, range.offset + range.length) : bytes
      return new TextDecoder().decode(slice)
    }
    if (path === RECORD && this.record) return this.record.text
    throw new Error(`ENOENT ${path}`)
  }
  async list(): Promise<string[]> {
    return []
  }
  async run() {
    return { exitCode: 1, stdout: '' }
  }
}

/** One 5 s poll: the journal's new bytes, then the record when it changed. */
async function tick(world: World, run: Run): Promise<Run> {
  let next = run
  const j = await readJournal(world, `${DIR}/journal.jsonl`, next.readOffset)
  if ('text' in j) next = { ...applyJournal(next, j.text, world.now), readOffset: j.offset }
  const r = await readRecord(world, RECORD, next.track.recordMtime)
  if (r.mtimeMs !== undefined) next = { ...next, track: { ...next.track, recordMtime: r.mtimeMs } }
  if (r.record) next = applyRecord(next, r.record, world.now)
  for (const id of runningAgents(next)) {
    const size = world.sizes[`${DIR}/agent-${id}.jsonl`]
    if (size !== undefined) next = applyTranscriptSize(next, id, size, world.now)
  }
  return refresh(next, world.now)
}

async function advanceTo(world: World, run: Run, minutes: number): Promise<Run> {
  let next = run
  while (world.now < T0 + minutes * MIN) {
    world.now = Math.min(world.now + 5_000, T0 + minutes * MIN)
    next = await tick(world, next)
  }
  return next
}

function start(script = fixture('oo-batch.js')): Run {
  const args: unknown = JSON.parse(fixture('batch5-args.json'))
  const run = newRun('toolu_oo', { script, args }, T0)
  return applyLaunch(run, { runId: 'wf_c607a74a-7b8', transcriptDir: DIR, scriptPath: '/tmp/oo-batch.js' }, T0)
}

function steps(run: Run, phase: number): Step[] {
  return run.phases[phase]?.steps ?? []
}

test('the run starts from the tool call alone with the script meta and the spec folders', () => {
  const run = start()
  expect(run.name).toBe('oo-phase2-batch')
  expect(run.status).toBe('running')
  expect(run.recordPath).toBe(RECORD)
  expect(run.phases.map(p => p.title)).toEqual([
    'Earth station board depth',
    'NPC traffic',
    'Distress calls',
    'Dynamic markets and trading',
  ])
  expect(run.track.specDirs).toEqual([
    'docs/specs/2026-11-27-cargo-mass-and-properties',
    'docs/specs/2026-11-27-npc-traffic',
    'docs/specs/2026-11-27-distress-calls',
    'docs/specs/2026-11-27-dynamic-markets-and-trading',
  ])
  expect(run.track.hasPlan).toBe(false)
})

test('replaying the killed batch gives the tree, figure, chips and banner at each moment', async () => {
  const world = new World()
  let run = refresh(start(), T0)

  // Minute 1: the first build agent runs.
  run = await advanceTo(world, run, 1)
  expect(current(run)).toEqual({
    phase: 'Earth station board depth',
    step: 'add many small stackable jobs to the Earth station board',
  })
  expect(steps(run, 0)[0]?.transcript).toBe(`${DIR}/agent-a3b0f498151848333.jsonl`)
  expect(run.source).toBe('phases')
  expect(`${run.done}/${run.total}`).toBe('0/4')
  expect(run.eta).toBeUndefined()

  // Minute 115: the build is done and two attempts of the QA call share one step.
  run = await advanceTo(world, run, 115)
  expect(steps(run, 0)[0]?.state).toBe('done')
  expect(steps(run, 0)[0]?.summary).toContain('2070 of 2070')
  const qa = steps(run, 0)[1]
  expect(qa?.label).toBe('stack light jobs from the Earth station as QA')
  expect(qa?.agentIds).toEqual(['a9425ced2d20c86cd', 'a52f1dd0c1eedd889'])
  expect(qa?.state).toBe('running')

  // Minute 145: the retry's result finishes the QA step, with its findings listed.
  run = await advanceTo(world, run, 145)
  expect(steps(run, 0)[1]?.state).toBe('done')
  expect(steps(run, 0)[1]?.lists?.find(l => l.name === 'findings')?.items.length).toBe(5)

  // Minute 232: the release gate committed and NPC traffic started, so a phase is done.
  run = await advanceTo(world, run, 232)
  expect(steps(run, 0).map(s => s.state)).toEqual(['done', 'done', 'done', 'done'])
  expect(headline(steps(run, 0)[3]?.summary)).toBe('2072/2073')
  expect(`${run.done}/${run.total} ${run.source}`).toBe('1/4 phases')
  expect(current(run).phase).toBe('NPC traffic')

  // The NPC agent's transcript stops growing: amber after 10 minutes, red after 30.
  world.sizes[`${DIR}/agent-a4f33e513eba04579.jsonl`] = 4096
  run = await advanceTo(world, run, 243)
  expect(run.chips.find(c => c.kind === 'stalled')?.level).toBe('amber')
  run = await advanceTo(world, run, 263)
  expect(run.chips.find(c => c.kind === 'stalled')?.level).toBe('red')

  // Minute 300: the run record says killed.
  run = { ...run, lastCommit: '16018bb Add stackable light jobs to the Earth station contract board (2 hours ago)' }
  world.record = { text: fixture('wf_c607a74a-7b8.json'), mtimeMs: T0 + 300 * MIN }
  run = await advanceTo(world, run, 300)
  expect(run.status).toBe('killed')
  expect(run.endedAt).toBe(T0 + 300 * MIN)
  expect(steps(run, 1)[0]?.state).toBe('failed')
  expect(run.failure).toEqual({
    step: 'generate the NPC fleet and its agents',
    reason: 'Error: Workflow aborted',
    commit: '16018bb Add stackable light jobs to the Earth station contract board (2 hours ago)',
  })
  expect(run.logs.length).toBe(1)
  expect(run.chips).toEqual([])
})

test('the journal is read in ranges and each byte once', async () => {
  const world = new World()
  let run = start()
  run = await advanceTo(world, run, 300)
  const ranged = world.reads.filter(r => r.path.endsWith('journal.jsonl'))
  // One read per tick that had new lines, each starting where the last stopped.
  expect(ranged.length).toBe(new Set(WRITTEN).size)
  for (let i = 1; i < ranged.length; i++) {
    const prev = ranged[i - 1]
    expect(ranged[i]?.offset).toBe((prev?.offset ?? 0) + (prev?.length ?? 0))
  }
})

test('with a declared plan the figure counts steps and the ETA appears after two', async () => {
  const plan = `  plan: [
    { phase: 'Earth station board depth', steps: ['add', 'stack', 'fix', 'run the full test suite'] },
    { phase: 'NPC traffic', steps: ['generate', 'simulate', 'add docking', 'let the player', 'save', 'fly', 'fix', 'run the full test suite'] },
  ],
}`
  const script = fixture('oo-batch.js').replace(/\n}\n/, `\n${plan}\n`)
  const world = new World()
  let run = refresh(start(script), T0)
  expect(run.track.hasPlan).toBe(true)
  expect(`${run.done}/${run.total} ${run.source}`).toBe('0/12 plan')

  run = await advanceTo(world, run, 115)
  expect(run.done).toBe(1)
  expect(run.eta).toBeUndefined()

  run = await advanceTo(world, run, 145)
  expect(`${run.done}/${run.total}`).toBe('2/12')
  expect(run.eta).toBeDefined()
  expect((run.eta?.high ?? 0) > (run.eta?.low ?? 0)).toBe(true)
})
