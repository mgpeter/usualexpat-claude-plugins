// The hooks module against the test kit: a Workflow call, its agents, the 5 s poll,
// the end of the run, the stored priors, and the read-only guard.
import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'
import type { Engine } from 'claude-code/testing'
import type { Run } from '../types'
import { files } from './fixtures/orbital-operator'

const MIN = 60_000
const T0 = 1797449627645
const HOME = '/Users/owner'
const SESSION = `${HOME}/.claude/projects/-repo/session-1`
const DIR = `${SESSION}/subagents/workflows/wf_c607a74a-7b8`
const RECORD = `${SESSION}/workflows/wf_c607a74a-7b8.json`
const SCRIPT_PATH = `${SESSION}/workflows/scripts/oo-batch.js`

function fixture(name: string): string {
  const text = files[name]
  if (text === undefined) throw new Error(`no fixture ${name}`)
  return text
}

type Harness = {
  clock: ReturnType<typeof mock.clock>
  disk: Record<string, { text: string; mtimeMs: number }>
  writes: string[]
  argvs: string[][]
  toasts: string[]
  sounds: string[]
  opens: string[]
  store: Record<string, unknown>
  runs: () => Run[]
  fsCalls: string[]
}

/** Stands for the engine beneath the mod: a disk in memory, processes, store, toasts. */
function harness(on: On): Harness {
  const h: Harness = {
    clock: mock.clock(on, { now: T0 }),
    disk: {},
    writes: [],
    argvs: [],
    toasts: [],
    sounds: [],
    opens: [],
    store: {},
    runs: () => [],
    fsCalls: [],
  }
  let runs: Run[] = []
  h.runs = () => runs

  const bytes = (t: string) => new TextEncoder().encode(t)
  on('fs.stat', (_, e) => {
    h.fsCalls.push(`stat ${e.path}`)
    const f = h.disk[e.path]
    if (!f) throw new Error(`ENOENT: ${e.path}`)
    return { value: { kind: 'file', size: bytes(f.text).length, mtimeMs: f.mtimeMs, isLink: false } }
  })
  on('fs.read', (_, e) => {
    h.fsCalls.push(`read ${e.path}`)
    const f = h.disk[e.path]
    if (!f) throw new Error(`ENOENT: ${e.path}`)
    if (e.offset === undefined && e.length === undefined) return { value: f.text }
    const from = e.offset ?? 0
    return { value: new TextDecoder().decode(bytes(f.text).slice(from, from + (e.length ?? 1e9))) }
  })
  on('fs.list', (_, e) => {
    h.fsCalls.push(`list ${e.path}`)
    throw new Error(`ENOENT: ${e.path}`)
  })
  on('fs.write', (_, e) => {
    h.writes.push(`fs.write ${e.path}`)
    return { value: undefined }
  })
  on('fs.remove', (_, e) => {
    h.writes.push(`fs.remove ${JSON.stringify(e)}`)
    return { value: undefined }
  })
  on('fs.rename', (_, e) => {
    h.writes.push(`fs.rename ${JSON.stringify(e)}`)
    return { value: undefined }
  })
  on('fs.copy', (_, e) => {
    h.writes.push(`fs.copy ${JSON.stringify(e)}`)
    return { value: undefined }
  })
  const out = (exitCode: number, stdout: string) => ({
    value: { exitCode, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
  })
  on('process.run', (_, e) => {
    h.argvs.push([...e.argv])
    const cmd = e.argv[0]
    if (cmd === 'pmset' && e.argv[2] === 'batt') return out(0, "Now drawing from 'AC Power'\n")
    if (cmd === 'pmset') return out(0, '   PreventUserIdleSystemSleep     1\n')
    if (cmd === 'git') return out(0, '16018bb Add stackable light jobs (5 minutes ago)\n')
    return out(1, '')
  })
  on('store.get', (_, e) => ({ value: h.store[e.key] }))
  on('store.set', (_, e) => {
    h.store[e.key] = e.value
    return { value: undefined }
  })
  on('ui.toast', (_, e) => {
    h.toasts.push(String(e.text))
    return { value: undefined }
  })
  on('audio.play', (_, e) => {
    h.sounds.push(JSON.stringify(e))
    return { value: undefined }
  })
  on('ui.open', (_, e) => {
    h.opens.push(e.id)
    return { value: { isPlaced: true } }
  })
  on('ui.panes', () => ({ value: [] }))
  on('session.info', () => ({ value: { platform: 'macos', transcriptPath: '' } as never }))
  on('settings.read', () => ({ value: {} }))
  on('command.register', () => ({ value: { command: 'workflow-info' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('state.set', async (_, e, next) => {
    const ev = e as { plugin?: string; key?: string; value?: unknown }
    if (ev.plugin === 'ue-workflows' && ev.key === 'runs') {
      const v = ev.value as { value?: unknown } | Run[]
      runs = (Array.isArray(v) ? v : (v?.value as Run[] | undefined)) ?? runs
    }
    return next(e)
  })
  on('tool.call', (_, e) => {
    if (e.tool !== 'Workflow') return { result: {} }
    h.disk[SCRIPT_PATH] = { text: fixture('oo-batch.js'), mtimeMs: T0 }
    return {
      result: {
        status: 'async_launched',
        taskId: 't1',
        runId: 'wf_c607a74a-7b8',
        transcriptDir: DIR,
        scriptPath: SCRIPT_PATH,
        workflowName: 'oo-phase2-batch',
      },
      text: 'Workflow launched',
    }
  })
  let spawned = 0
  on('agent.spawn', () => ({ model: 'claude-opus-5-5', agentId: `spawned-${++spawned}` }))
  on('turn.complete', () => ({ text: '' }))
  return h
}

const lines = fixture('journal.jsonl').split('\n').filter(Boolean)

function writeJournal(h: Harness, count: number): void {
  h.disk[`${DIR}/journal.jsonl`] = { text: lines.slice(0, count).map(l => `${l}\n`).join(''), mtimeMs: h.clock.now() }
}

async function launch($: Engine, h: Harness): Promise<void> {
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  writeJournal(h, 1)
  await $.tool.call({
    tool: 'Workflow',
    script: fixture('oo-batch.js'),
    args: JSON.parse(fixture('batch5-args.json')),
    tool_use_id: 'toolu_oo',
  })
}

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

test('agent spawn and turn end move a step without polling', async ($, on) => {
  const h = harness(on)
  await launch($, h)
  await $.agent.spawn({
    prompt: 'p',
    description: 'Earth board: add many small stackable jobs to the Earth station board',
    workflow: { runId: 'wf_c607a74a-7b8', agentIndex: 1 },
  } as never)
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
  expect(Object.keys(h.store)).toEqual(['eta:oo-phase2-batch'])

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
  h.store['eta:oo-phase2-batch'] = [{ other: { mean: 10 * MIN, n: 1 } }]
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
