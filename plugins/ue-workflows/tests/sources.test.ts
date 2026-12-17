import { expect, test } from 'claude-code/testing'
import {
  applyJournal,
  applyRecord,
  applyTranscriptSize,
  newRun,
  recordPathFor,
  stalledChip,
  STALL_AMBER_MS,
  STALL_RED_MS,
} from '../hooks/run'
import { agentModel, findSpecStatus, type Io, lastCommit, MAX_READ, readJournal, readRecord, runProbe, specTicks, transcriptSize, utf8Length } from '../hooks/sources'
import type { Run } from '../types'

/** An in-memory file system with byte offsets, and a log of every call. */
class Files implements Io {
  files: Record<string, { text: string; mtimeMs: number }> = {}
  calls: string[] = []
  runs: Array<{ argv: readonly string[]; cwd?: string }> = []
  answers: Record<string, { exitCode: number; stdout: string }> = {}

  put(path: string, text: string, mtimeMs = 1): void {
    this.files[path] = { text, mtimeMs }
  }
  async stat(path: string) {
    this.calls.push(`stat ${path}`)
    const f = this.files[path]
    if (!f) throw new Error(`ENOENT: ${path}`)
    return { size: new TextEncoder().encode(f.text).length, mtimeMs: f.mtimeMs }
  }
  async read(path: string, range?: { offset: number; length: number }) {
    this.calls.push(range ? `read ${path} ${range.offset}+${range.length}` : `read ${path}`)
    const f = this.files[path]
    if (!f) throw new Error(`ENOENT: ${path}`)
    if (!range) return f.text
    const bytes = new TextEncoder().encode(f.text).slice(range.offset, range.offset + range.length)
    return new TextDecoder().decode(bytes)
  }
  async list(path: string) {
    this.calls.push(`list ${path}`)
    const prefix = `${path}/`
    const names = Object.keys(this.files)
      .filter(p => p.startsWith(prefix))
      .map(p => p.slice(prefix.length).split('/')[0] ?? '')
    if (names.length === 0) throw new Error(`ENOENT: ${path}`)
    return [...new Set(names)]
  }
  async run(argv: readonly string[], init?: { cwd?: string }) {
    this.runs.push({ argv, ...(init?.cwd ? { cwd: init.cwd } : {}) })
    const answer = this.answers[argv[0] ?? '']
    if (!answer) throw new Error(`cannot start ${argv[0]}`)
    return answer
  }
}

const J = '/s/subagents/workflows/wf_1/journal.jsonl'
const started = (id: string, label: string) => JSON.stringify({ type: 'started', key: `k-${id}`, agentId: id, label, phase: 'P' })

// --- journal reader -----------------------------------------------------------------

test('the journal reader reads only the new bytes from its offset', async () => {
  const fs = new Files()
  fs.put(J, `${started('a1', 'build 1')}\n`)
  const first = await readJournal(fs, J, 0)
  if (!('text' in first)) throw new Error('read failed')
  expect(first.text).toBe(`${started('a1', 'build 1')}\n`)

  fs.put(J, `${started('a1', 'build 1')}\n${started('a2', 'QA')}\n`)
  fs.calls = []
  const second = await readJournal(fs, J, first.offset)
  if (!('text' in second)) throw new Error('read failed')
  expect(second.text).toBe(`${started('a2', 'QA')}\n`)
  expect(fs.calls).toEqual([`stat ${J}`, `read ${J} ${first.offset}+${second.offset - first.offset}`])
})

test('nothing new costs one stat and no read', async () => {
  const fs = new Files()
  fs.put(J, 'x\n')
  fs.calls = []
  expect(await readJournal(fs, J, 2)).toEqual({ text: '', offset: 2 })
  expect(fs.calls).toEqual([`stat ${J}`])
})

test('a partial last line waits for its newline', async () => {
  const fs = new Files()
  const whole = started('a1', 'build 1')
  fs.put(J, `${whole}\n{"type":"started","key":"k2","age`)
  const r = await readJournal(fs, J, 0)
  if (!('text' in r)) throw new Error('read failed')
  expect(r.text).toBe(`${whole}\n`)
  expect(r.offset).toBe(utf8Length(`${whole}\n`))
})

test('a last line with no newline is taken once it parses', async () => {
  const fs = new Files()
  fs.put(J, `${started('a1', 'build 1')}\n${started('a2', 'QA')}`)
  const r = await readJournal(fs, J, 0)
  if (!('text' in r)) throw new Error('read failed')
  expect(r.text.endsWith(started('a2', 'QA'))).toBe(true)
})

test('offsets count bytes, so non-ASCII labels never shift the next read', async () => {
  const fs = new Files()
  const a = started('a1', 'Earth board: build ≥ 5 jobs … ✓')
  fs.put(J, `${a}\n`)
  const first = await readJournal(fs, J, 0)
  if (!('offset' in first)) throw new Error('read failed')
  expect(first.offset).toBe(new TextEncoder().encode(`${a}\n`).length)
  const b = started('a2', 'QA – é')
  fs.put(J, `${a}\n${b}\n`)
  const second = await readJournal(fs, J, first.offset)
  if (!('text' in second)) throw new Error('read failed')
  expect(second.text).toBe(`${b}\n`)
})

test('a read is capped at 256 KiB a tick', async () => {
  const fs = new Files()
  const line = JSON.stringify({ type: 'log', pad: 'x'.repeat(1000) })
  fs.put(J, `${line}\n`.repeat(400))
  const r = await readJournal(fs, J, 0)
  if (!('offset' in r)) throw new Error('read failed')
  expect(r.offset <= MAX_READ).toBe(true)
  expect(r.offset % (line.length + 1)).toBe(0)
})

test('a journal that shrank (replaced) is read again from the start', async () => {
  const fs = new Files()
  fs.put(J, 'short\n')
  const r = await readJournal(fs, J, 500)
  expect(r).toEqual({ text: 'short\n', offset: 6 })
})

test('a missing journal is an error the pane can name', async () => {
  const r = await readJournal(new Files(), J, 0)
  expect('error' in r && r.error.includes('ENOENT')).toBe(true)
})

test('journal chunks split anywhere give the same run as one read', () => {
  const lines = [started('a1', 'P: build 1'), JSON.stringify({ type: 'result', key: 'k-a1', agentId: 'a1', result: { summary: '12 of 12 passed' } })]
  const text = `${lines.join('\n')}\n`
  const base = newRun('t', { script: "export const meta = { name: 'w', phases: [{ title: 'P' }] }" }, 0)
  const whole = applyJournal(base, text, 5)
  for (let cut = 1; cut < text.length; cut += 7) {
    const split = applyJournal(applyJournal(base, text.slice(0, cut), 5), text.slice(cut), 5)
    expect(split.phases).toEqual(whole.phases)
  }
  expect(whole.phases[0]?.steps[0]?.state).toBe('done')
})

// --- run record ------------------------------------------------------------------------

const R = '/s/workflows/wf_1.json'

test('the run record path sits beside the transcript dir', () => {
  expect(recordPathFor('/s/subagents/workflows/wf_1')).toBe(R)
  expect(recordPathFor('/elsewhere/wf_1')).toBeUndefined()
})

test('the record reader reads each status and parses only when the file changed', async () => {
  const fs = new Files()
  const base = newRun('t', { script: "export const meta = { name: 'w', phases: [{ title: 'P' }] }" }, 0)
  for (const status of ['running', 'completed', 'failed', 'killed'] as const) {
    fs.put(R, JSON.stringify({ status, logs: ['one'], error: status === 'failed' ? 'boom' : undefined }), 7)
    const r = await readRecord(fs, R)
    expect(r.record?.status).toBe(status)
    const run = applyRecord({ ...base, status: 'running' }, r.record ?? {}, 10)
    expect(run.status).toBe(status)
    if (status === 'failed') expect(run.failure?.reason).toBe('boom')
  }
  fs.calls = []
  const again = await readRecord(fs, R, 7)
  expect(again).toEqual({ mtimeMs: 7 })
  expect(fs.calls).toEqual([`stat ${R}`])
})

test('a missing record is not an error: the view works without it', async () => {
  expect(await readRecord(new Files(), R)).toEqual({ isMissing: true })
})

test('an unreadable record says why', async () => {
  const fs = new Files()
  fs.put(R, '{ not json')
  const r = await readRecord(fs, R)
  expect(r.error !== undefined && r.record === undefined).toBe(true)
})

test('phases come from the record when the meta could not be read', () => {
  const base = newRun('t', { script: 'export const meta = { name: computed() }' }, 0)
  expect(base.note).toContain('could not be read')
  const run = applyRecord(base, { status: 'running', phases: [{ title: 'One' }, { title: 'Two' }] }, 1)
  expect(run.phases.map(p => p.title)).toEqual(['One', 'Two'])
})

// --- agent detail, stalled check ----------------------------------------------------------

test('agent detail reads the model from the meta file and only stats the transcript', async () => {
  const fs = new Files()
  fs.put('/d/agent-a1.meta.json', JSON.stringify({ model: 'claude-opus-5-5' }))
  fs.put('/d/agent-a1.jsonl', 'x'.repeat(1234))
  expect(await agentModel(fs, '/d/agent-a1.meta.json')).toBe('claude-opus-5-5')
  fs.calls = []
  expect(await transcriptSize(fs, '/d/agent-a1.jsonl')).toBe(1234)
  expect(fs.calls).toEqual(['stat /d/agent-a1.jsonl'])
  expect(await transcriptSize(fs, '/d/agent-none.jsonl')).toBeUndefined()
})

function runningRun(): Run {
  const base = newRun('t', { script: "export const meta = { name: 'w', phases: [{ title: 'P' }] }" }, 0)
  return applyJournal(base, `${started('a1', 'P: build 1')}\n`, 0)
}

test('the stalled check turns amber at 10 minutes and red at 30 without growth', () => {
  let run = applyTranscriptSize(runningRun(), 'a1', 100, 0)
  expect(stalledChip(run, STALL_AMBER_MS - 1)).toBeUndefined()
  expect(stalledChip(run, STALL_AMBER_MS)?.level).toBe('amber')
  expect(stalledChip(run, STALL_RED_MS)?.level).toBe('red')
  run = applyTranscriptSize(run, 'a1', 200, STALL_RED_MS)
  expect(stalledChip(run, STALL_RED_MS + 1)).toBeUndefined()
})

test('a finished agent is never stalled', () => {
  let run = applyTranscriptSize(runningRun(), 'a1', 100, 0)
  run = applyJournal(run, `${JSON.stringify({ type: 'result', key: 'k-a1', agentId: 'a1', result: { summary: 'ok' } })}\n`, 1)
  expect(stalledChip(run, STALL_RED_MS * 2)).toBeUndefined()
})

// --- processes ---------------------------------------------------------------------------------

test('the last commit comes from git log since the run started, in the session folder', async () => {
  const fs = new Files()
  fs.answers.git = { exitCode: 0, stdout: 'a91c3e2 Add port queue (12 minutes ago)\n' }
  expect(await lastCommit(fs, '/repo', Date.UTC(2026, 11, 16, 19, 33))).toBe('a91c3e2 Add port queue (12 minutes ago)')
  expect(fs.runs[0]).toEqual({
    argv: ['git', 'log', '-1', '--since=2026-12-16T19:33:00.000Z', '--format=%h %s (%cr)'],
    cwd: '/repo',
  })
  fs.answers.git = { exitCode: 0, stdout: '' }
  expect(await lastCommit(fs, '/repo', 0)).toBeUndefined()
})

test('probes run by argv and pass on exit code 0 only', async () => {
  const fs = new Files()
  fs.answers.curl = { exitCode: 0, stdout: '' }
  expect(await runProbe(fs, ['curl', '-sf', 'http://127.0.0.1:8090/ping'])).toBe(true)
  fs.answers.curl = { exitCode: 7, stdout: '' }
  expect(await runProbe(fs, ['curl', '-sf', 'http://127.0.0.1:8090/ping'])).toBe(false)
  expect(await runProbe(fs, ['missing-tool'])).toBe(false)
})

test('the spec-status script is the newest installed ue-specs, else the repository copy', async () => {
  const fs = new Files()
  const base = '/Users/owner/.claude/plugins/cache/usualexpat/ue-specs'
  fs.put(`${base}/2.0.0/skills/spec-status/scripts/spec-status.sh`, '#!/bin/bash')
  fs.put(`${base}/2.10.0/skills/spec-status/scripts/spec-status.sh`, '#!/bin/bash')
  expect(await findSpecStatus(fs, '/Users/owner', '/repo')).toBe(`${base}/2.10.0/skills/spec-status/scripts/spec-status.sh`)
  const bare = new Files()
  bare.put('/repo/plugins/ue-specs/skills/spec-status/scripts/spec-status.sh', '#!/bin/bash')
  expect(await findSpecStatus(bare, '/Users/owner', '/repo')).toBe('/repo/plugins/ue-specs/skills/spec-status/scripts/spec-status.sh')
  expect(await findSpecStatus(new Files(), undefined, '/repo')).toBeUndefined()
})

test('spec ticks sum the sub-tasks of the run\'s specs from the survey', async () => {
  const fs = new Files()
  fs.answers.bash = {
    exitCode: 0,
    stdout: [
      'spec\tstatus\tdrift\tprogress\ttasks\tsubtasks\tblocked',
      '2026-11-27-npc-traffic\tin-progress\t-\tsome\t2/5\t12/30\t0',
      '2026-11-27-distress-calls\tready\t-\tnone\t0/4\t0/11\t0',
      '2026-11-01-other\tdone\t-\tall\t3/3\t9/9\t0',
    ].join('\n'),
  }
  const ticks = await specTicks(fs, '/x/spec-status.sh', '/repo', ['docs/specs/2026-11-27-npc-traffic', 'docs/specs/2026-11-27-distress-calls'])
  expect(ticks).toEqual({ done: 12, total: 41 })
  expect(fs.runs[0]).toEqual({ argv: ['bash', '/x/spec-status.sh', 'survey'], cwd: '/repo' })
})
