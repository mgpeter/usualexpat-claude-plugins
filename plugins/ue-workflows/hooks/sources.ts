// Readers for a run's files and the machine around it. Read-only by construction:
// the `Io` they take has no way to write, remove, rename or copy anything.
import type { Chip } from '../types'
import { powerChip, type RunRecord, sumTicks } from './run'

export type Io = {
  stat(path: string): Promise<{ size: number; mtimeMs: number; kind?: string }>
  read(path: string, range?: { offset: number; length: number }): Promise<string>
  list(path: string): Promise<string[]>
  run(argv: readonly string[], init?: { cwd?: string; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string }>
}

/** At most this many bytes of one file per tick (section 3). */
export const MAX_READ = 256 * 1024

export function utf8Length(text: string): number {
  let n = 0
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4
  }
  return n
}

function isWholeJson(text: string): boolean {
  if (!text.trim()) return false
  try {
    JSON.parse(text)
    return true
  } catch {
    return false
  }
}

export type JournalRead = { text: string; offset: number } | { error: string }

/**
 * Reads the journal's new bytes from `offset`: one stat, at most one ranged read.
 * Stops after the last whole line so a cut character never reaches the parser;
 * a last line with no newline yet is taken once it parses.
 */
export async function readJournal(io: Io, path: string, offset: number): Promise<JournalRead> {
  let size: number
  try {
    size = (await io.stat(path)).size
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) }
  }
  const from = size < offset ? 0 : offset
  if (size === from) return { text: '', offset: from }
  const length = Math.min(size - from, MAX_READ)
  let text: string
  try {
    text = await io.read(path, { offset: from, length })
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) }
  }
  let cut = text.lastIndexOf('\n') + 1
  const rest = text.slice(cut)
  if (rest && isWholeJson(rest)) cut = text.length
  else if (cut === 0 && length === MAX_READ) cut = text.replace(/�+$/, '').length
  const taken = text.slice(0, cut)
  return { text: taken, offset: from + utf8Length(taken) }
}

export type RecordRead = { record?: RunRecord; mtimeMs?: number; isMissing?: boolean; error?: string }

/** Reads the run record when it changed since `lastMtime`. Missing is not an error: the record is optional. */
export async function readRecord(io: Io, path: string, lastMtime?: number): Promise<RecordRead> {
  let mtimeMs: number
  try {
    mtimeMs = (await io.stat(path)).mtimeMs
  } catch {
    return { isMissing: true }
  }
  if (lastMtime !== undefined && mtimeMs === lastMtime) return { mtimeMs }
  try {
    const value: unknown = JSON.parse(await io.read(path))
    if (!value || typeof value !== 'object') return { mtimeMs, error: 'not an object' }
    return { record: value as RunRecord, mtimeMs }
  } catch (err) {
    return { mtimeMs, error: err instanceof Error ? err.message : String(err) }
  }
}

/** An agent's transcript size, for the stalled check; never reads the transcript. */
export async function transcriptSize(io: Io, path: string): Promise<number | undefined> {
  try {
    return (await io.stat(path)).size
  } catch {
    return undefined
  }
}

/** The model from `agent-<id>.meta.json`. */
export async function agentModel(io: Io, path: string): Promise<string | undefined> {
  try {
    const meta = JSON.parse(await io.read(path)) as { model?: unknown }
    return typeof meta.model === 'string' ? meta.model : undefined
  } catch {
    return undefined
  }
}

/** Power and sleep from pmset (macOS only; the caller checks the platform). */
export async function readPower(io: Io): Promise<Chip | undefined> {
  try {
    const batt = await io.run(['pmset', '-g', 'batt'], { timeoutMs: 10_000 })
    const assertions = await io.run(['pmset', '-g', 'assertions'], { timeoutMs: 10_000 })
    if (batt.exitCode !== 0) return undefined
    return powerChip(batt.stdout, assertions.stdout)
  } catch {
    return undefined
  }
}

/** The newest commit since the run started, as `sha subject (when)`. */
export async function lastCommit(io: Io, cwd: string, since: number): Promise<string | undefined> {
  try {
    const out = await io.run(
      ['git', 'log', '-1', `--since=${new Date(since).toISOString()}`, '--format=%h %s (%cr)'],
      { cwd, timeoutMs: 10_000 },
    )
    const line = out.stdout.trim().split('\n')[0]
    return out.exitCode === 0 && line ? line : undefined
  } catch {
    return undefined
  }
}

function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return d
  }
  return 0
}

const SCRIPT = 'skills/spec-status/scripts/spec-status.sh'

/** The ue-specs status script: the newest installed version, else this repository's copy. */
export async function findSpecStatus(io: Io, home: string | undefined, cwd: string): Promise<string | undefined> {
  const candidates: string[] = []
  if (home) {
    const base = `${home}/.claude/plugins/cache/usualexpat/ue-specs`
    try {
      const versions = (await io.list(base)).filter(v => /^\d+(\.\d+)*$/.test(v)).sort(compareVersions).reverse()
      candidates.push(...versions.map(v => `${base}/${v}/${SCRIPT}`))
    } catch {
      // not installed from the marketplace
    }
  }
  candidates.push(`${cwd}/plugins/ue-specs/${SCRIPT}`)
  for (const path of candidates) {
    try {
      await io.stat(path)
      return path
    } catch {
      // try the next
    }
  }
  return undefined
}

/** Sub-task ticks across the run's spec folders, from `spec-status.sh survey`. */
export async function specTicks(io: Io, script: string, cwd: string, dirs: readonly string[]) {
  try {
    const out = await io.run(['bash', script, 'survey'], { cwd, timeoutMs: 30_000 })
    return out.exitCode === 0 ? sumTicks(out.stdout, dirs) : undefined
  } catch {
    return undefined
  }
}

/** Runs one probe by its argv (never through a shell); passes on exit code 0. */
export async function runProbe(io: Io, argv: readonly string[]): Promise<boolean> {
  try {
    return (await io.run(argv, { timeoutMs: 10_000 })).exitCode === 0
  } catch {
    return false
  }
}
