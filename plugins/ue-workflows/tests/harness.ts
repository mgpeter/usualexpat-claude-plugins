// A stand-in for the engine beneath the mod, shared by the hook tests: a disk in
// memory holding the Orbital Operator fixture, processes, store, toasts and panes.
import { mock } from 'claude-code/testing'
import type { On } from 'claude-code'
import type { Engine } from 'claude-code/testing'
import type { Run } from '../types'
import { files } from './fixtures/orbital-operator'

export const MIN = 60_000
export const T0 = 1797449627645
export const HOME = '/Users/owner'
export const SESSION = `${HOME}/.claude/projects/-repo/session-1`
export const DIR = `${SESSION}/subagents/workflows/wf_c607a74a-7b8`
export const RECORD = `${SESSION}/workflows/wf_c607a74a-7b8.json`
export const SCRIPT_PATH = `${SESSION}/workflows/scripts/oo-batch.js`

export function fixture(name: string): string {
  const text = files[name]
  if (text === undefined) throw new Error(`no fixture ${name}`)
  return text
}

export type Harness = {
  clock: ReturnType<typeof mock.clock>
  disk: Record<string, { text: string; mtimeMs: number }>
  writes: string[]
  argvs: string[][]
  toasts: string[]
  sounds: string[]
  opens: string[]
  panes: Set<string>
  copies: string[]
  store: Record<string, unknown>
  runs: () => Run[]
  fsCalls: string[]
}

/** Stands for the engine beneath the mod: a disk in memory, processes, store, toasts. */
export function harness(on: On): Harness {
  const h: Harness = {
    clock: mock.clock(on, { now: T0 }),
    disk: {},
    writes: [],
    argvs: [],
    toasts: [],
    sounds: [],
    opens: [],
    panes: new Set(),
    copies: [],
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
  on('store.delete', (_, e) => {
    delete h.store[e.key]
    return { value: undefined }
  })
  on('store.keys', () => ({ value: Object.keys(h.store) }))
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
    h.panes.add(e.id)
    return { value: { isPlaced: true } }
  })
  on('ui.close', (_, e) => {
    h.panes.delete(e.id)
    return { value: undefined }
  })
  on('ui.panes', () => ({
    value: [...h.panes].map(id => ({ id, title: id, isShown: true, isFocused: false, isPlaced: true }) as never),
  }))
  on('ui.copy', (_, e) => {
    h.copies.push(e.text)
    return { value: { isCopied: true } }
  })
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

export const lines = fixture('journal.jsonl').split('\n').filter(Boolean)

export function writeJournal(h: Harness, count: number): void {
  h.disk[`${DIR}/journal.jsonl`] = { text: lines.slice(0, count).map(l => `${l}\n`).join(''), mtimeMs: h.clock.now() }
}

export async function launch($: Engine, h: Harness): Promise<void> {
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  writeJournal(h, 1)
  await $.tool.call({
    tool: 'Workflow',
    script: fixture('oo-batch.js'),
    args: JSON.parse(fixture('batch5-args.json')),
    tool_use_id: 'toolu_oo',
  })
}

