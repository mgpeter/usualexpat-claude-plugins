// Pure model of a workflow run: plan, step matching, progress, ETA and health levels.
// Nothing here touches `$`, so it is tested without the engine.
import type { Phase, ProgressSource, Step, StepState } from '../types'

// --- script meta -------------------------------------------------------------

export type MetaPhase = { title: string; detail?: string }
export type MetaPlanEntry = { phase: string; steps: string[] }
export type MetaProbe = { name: string; argv: string[]; everyMin?: number }
export type Meta = {
  name?: string
  description?: string
  phases?: MetaPhase[]
  plan?: MetaPlanEntry[]
  probes?: MetaProbe[]
}
export type MetaResult = { ok: boolean; meta?: Meta; error?: string }

const IDENT_START = /[A-Za-z_$]/
const IDENT_PART = /[\w$]/

class LiteralParser {
  pos = 0
  constructor(private readonly text: string) {}

  fail(what: string): never {
    throw new Error(`${what} at offset ${this.pos}`)
  }

  skip(): void {
    const t = this.text
    while (this.pos < t.length) {
      const c = t[this.pos]
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') this.pos++
      else if (c === '/' && t[this.pos + 1] === '/') {
        const end = t.indexOf('\n', this.pos)
        this.pos = end < 0 ? t.length : end + 1
      } else if (c === '/' && t[this.pos + 1] === '*') {
        const end = t.indexOf('*/', this.pos + 2)
        if (end < 0) this.fail('unclosed comment')
        this.pos = end + 2
      } else break
    }
  }

  value(): unknown {
    this.skip()
    const c = this.text[this.pos]
    if (c === undefined) this.fail('unexpected end')
    if (c === '{') return this.object()
    if (c === '[') return this.array()
    if (c === "'" || c === '"' || c === '`') return this.string()
    if (c === '-' || (c >= '0' && c <= '9')) return this.number()
    const word = this.ident()
    if (word === 'true') return true
    if (word === 'false') return false
    if (word === 'null') return null
    if (word === 'undefined') return undefined
    this.fail(`'${word}' is not a literal`)
  }

  ident(): string {
    const start = this.pos
    if (!IDENT_START.test(this.text[this.pos] ?? '')) this.fail('unexpected character')
    while (this.pos < this.text.length && IDENT_PART.test(this.text[this.pos] ?? '')) this.pos++
    return this.text.slice(start, this.pos)
  }

  number(): number {
    const m = /^-?\d+(\.\d+)?([eE][+-]?\d+)?/.exec(this.text.slice(this.pos))
    if (!m) this.fail('bad number')
    this.pos += m[0].length
    return Number(m[0])
  }

  string(): string {
    const q = this.text[this.pos++]
    let out = ''
    for (;;) {
      const c = this.text[this.pos++]
      if (c === undefined) this.fail('unclosed string')
      if (c === q) return out
      if (q === '`' && c === '$' && this.text[this.pos] === '{') this.fail('template interpolation')
      if (c === '\\') {
        const e = this.text[this.pos++]
        out += e === 'n' ? '\n' : e === 't' ? '\t' : e === 'r' ? '\r' : e === '\n' ? '' : (e ?? '')
      } else out += c
    }
  }

  array(): unknown[] {
    this.pos++
    const out: unknown[] = []
    for (;;) {
      this.skip()
      if (this.text[this.pos] === ']') {
        this.pos++
        return out
      }
      out.push(this.value())
      this.skip()
      const c = this.text[this.pos]
      if (c === ',') this.pos++
      else if (c !== ']') this.fail("expected ',' or ']'")
    }
  }

  object(): Record<string, unknown> {
    this.pos++
    const out: Record<string, unknown> = {}
    for (;;) {
      this.skip()
      const c = this.text[this.pos]
      if (c === '}') {
        this.pos++
        return out
      }
      let key: string
      if (c === "'" || c === '"' || c === '`') key = this.string()
      else if (c !== undefined && c >= '0' && c <= '9') key = String(this.number())
      else key = this.ident()
      this.skip()
      if (this.text[this.pos] !== ':') this.fail("expected ':'")
      this.pos++
      out[key] = this.value()
      this.skip()
      const d = this.text[this.pos]
      if (d === ',') this.pos++
      else if (d !== '}') this.fail("expected ',' or '}'")
    }
  }
}

/** Parses a JavaScript object or array literal without evaluating anything. Throws on anything else. */
export function parseLiteral(text: string): unknown {
  const p = new LiteralParser(text)
  const v = p.value()
  p.skip()
  if (p.pos < text.length) p.fail('unexpected text after the literal')
  return v
}

/** Reads `export const meta = { ... }` from a workflow script. Never throws. */
export function parseMeta(script: string): MetaResult {
  const m = /export\s+const\s+meta\s*=\s*/.exec(script)
  if (!m) return { ok: false, error: 'no meta export' }
  try {
    const p = new LiteralParser(script)
    p.pos = m.index + m[0].length
    const v = p.value()
    if (!v || typeof v !== 'object' || Array.isArray(v)) return { ok: false, error: 'meta is not an object' }
    return { ok: true, meta: v as Meta }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

// --- steps and plan ------------------------------------------------------------

const KINDS = ['build', 'qa', 'fix', 'commit']

export function stepKind(name: string): string {
  const first = name.trim().split(/\s+/)[0]?.toLowerCase() ?? ''
  return KINDS.includes(first) ? first : 'other'
}

/** Drops a `<prefix>: ` the script put before the step's own words. */
export function stripPrefix(label: string): string {
  const i = label.indexOf(': ')
  return i < 0 ? label : label.slice(i + 2)
}

function copy(phases: readonly Phase[]): Phase[] {
  return phases.map(p => ({
    ...p,
    steps: p.steps.map(s => ({ ...s, agentIds: [...s.agentIds], doneAgentIds: [...s.doneAgentIds] })),
  }))
}

function newPhase(title: string, detail?: string): Phase {
  return detail === undefined ? { title, steps: [], isOpen: false } : { title, detail, steps: [], isOpen: false }
}

function findPhase(phases: Phase[], title: string): Phase | undefined {
  return phases.find(p => p.title === title) ?? phases.find(p => p.title.toLowerCase() === title.toLowerCase())
}

/** Phases from the script's meta (or the run record's), with the planned steps queued. */
export function buildPlan(meta?: Meta, recordPhases?: readonly MetaPhase[]): Phase[] {
  const source = meta?.phases?.length ? meta.phases : (recordPhases ?? [])
  const phases = source.map(p => newPhase(p.title, p.detail))
  for (const entry of meta?.plan ?? []) {
    let phase = findPhase(phases, entry.phase)
    if (!phase) {
      phase = newPhase(entry.phase)
      phases.push(phase)
    }
    for (const name of entry.steps) {
      phase.steps.push({
        key: `${phase.title}::${name}`,
        label: name,
        kind: stepKind(name),
        planned: true,
        state: 'queued',
        agentIds: [],
        doneAgentIds: [],
      })
    }
  }
  return phases
}

function startsWithWord(text: string, name: string): boolean {
  const t = text.toLowerCase()
  const n = name.toLowerCase()
  if (!t.startsWith(n)) return false
  const next = t[n.length]
  return next === undefined || !/[a-z0-9]/.test(next)
}

function unplace(phases: Phase[], agentId: string): Phase[] {
  for (const p of phases) {
    for (const s of p.steps) {
      if (!s.agentIds.includes(agentId)) continue
      s.agentIds = s.agentIds.filter(a => a !== agentId)
      s.doneAgentIds = s.doneAgentIds.filter(a => a !== agentId)
      if (s.agentIds.length === 0) {
        if (!s.planned) p.steps = p.steps.filter(x => x !== s)
        else {
          s.state = 'queued'
          delete s.startedAt
          delete s.endedAt
        }
      }
      return phases
    }
  }
  return phases
}

export type AgentStart ={ agentId: string; label: string; phase?: string; at: number }
export type AgentEnd = { agentId: string; at: number; summary?: string; failed?: boolean; model?: string; tokens?: number }

/** Places a started agent on its planned step, or adds an unplanned step for it. */
export function agentStarted(input: readonly Phase[], ev: AgentStart): Phase[] {
  let phases = copy(input)
  const placed = phases.find(p => p.steps.some(s => s.agentIds.includes(ev.agentId)))
  if (placed) {
    // Placed without a phase (a spawn event); the journal's phase moves it.
    if (!ev.phase || placed.title.toLowerCase() === ev.phase.toLowerCase()) return phases
    phases = unplace(phases, ev.agentId)
  }

  let phase: Phase | undefined
  if (ev.phase) {
    phase = findPhase(phases, ev.phase)
    if (!phase) {
      phase = newPhase(ev.phase)
      phases.push(phase)
    }
  } else {
    // No phase named: the first unfinished planned step of that name in any phase.
    // A finished step is never reopened by a guess.
    const words = stripPrefix(ev.label)
    for (const p of phases) {
      const open = p.steps.filter(s => s.planned && (s.state === 'queued' || s.state === 'running') && startsWithWord(words, s.label))
      if (open.length) {
        phase = p
        break
      }
    }
    phase ??= [...phases].reverse().find(p => p.steps.some(s => s.startedAt !== undefined)) ?? phases[0]
    if (!phase) {
      phase = newPhase('Workflow')
      phases.push(phase)
    }
  }

  const words = stripPrefix(ev.label)
  let match: Step | undefined
  for (const s of phase.steps) {
    if (!ev.phase && s.planned && !(s.state === 'queued' || s.state === 'running')) continue
    const fits = s.planned ? startsWithWord(words, s.label) : s.label === words
    if (fits && (!match || s.label.length > match.label.length)) match = s
  }

  if (match) {
    match.agentIds.push(ev.agentId)
    if (match.state !== 'running') {
      match.state = 'running'
      delete match.endedAt
    }
    if (match.startedAt === undefined) match.startedAt = ev.at
  } else {
    phase.steps.push({
      key: `${phase.title}::u:${words}`,
      label: words,
      kind: stepKind(words),
      planned: false,
      state: 'running',
      agentIds: [ev.agentId],
      doneAgentIds: [],
      startedAt: ev.at,
    })
  }
  return phases
}

/** Marks an agent finished; its step is done once every one of its agents is. */
export function agentFinished(input: readonly Phase[], ev: AgentEnd): Phase[] {
  const phases = copy(input)
  for (const p of phases) {
    for (const s of p.steps) {
      if (!s.agentIds.includes(ev.agentId)) continue
      if (!s.doneAgentIds.includes(ev.agentId)) s.doneAgentIds.push(ev.agentId)
      if (ev.summary !== undefined) s.summary = ev.summary
      if (ev.model !== undefined) s.model = ev.model
      if (ev.tokens !== undefined) s.tokens = (s.tokens ?? 0) + ev.tokens
      if (ev.failed) {
        s.state = 'failed'
        s.endedAt = ev.at
      } else if (s.state !== 'failed' && s.agentIds.every(a => s.doneAgentIds.includes(a))) {
        s.state = 'done'
        s.endedAt = ev.at
      }
      return phases
    }
  }
  return phases
}

// --- progress -------------------------------------------------------------------

export type Progress = { source: ProgressSource; done: number; total: number; label: string }
export type ProgressInput = { hasPlan: boolean; specTicks?: { done: number; total: number }; isComplete?: boolean }

const FINISHED: StepState[] = ['done', 'failed', 'skipped']

export function progress(phases: readonly Phase[], input: ProgressInput): Progress {
  if (input.hasPlan) {
    const steps = phases.flatMap(p => p.steps)
    const planned = steps.filter(s => s.planned).length
    const extraDone = steps.filter(s => !s.planned && s.state === 'done').length
    const done = steps.filter(s => s.state === 'done').length
    const total = planned + extraDone
    return { source: 'plan', done, total, label: `${done}/${total} steps` }
  }
  if (input.specTicks) {
    const { done, total } = input.specTicks
    return { source: 'specs', done, total, label: `${done}/${total} ticks` }
  }
  let done = 0
  phases.forEach((p, i) => {
    if (p.steps.length === 0 || !p.steps.every(s => FINISHED.includes(s.state))) return
    const laterStarted = phases.slice(i + 1).some(q => q.steps.some(s => s.startedAt !== undefined))
    if (laterStarted || input.isComplete) done++
  })
  const total = phases.length
  return { source: 'phases', done, total, label: `${done}/${total} phases` }
}

// --- ETA --------------------------------------------------------------------------

export type KindMean = { mean: number; n: number }
export type KindMeans = Record<string, KindMean>

/** Shorter steps of a kind are misfires, not work, and stay out of the usual time. */
export const FLOORS: Record<string, number> = { build: 5 * 60_000, qa: 3 * 60_000, fix: 2 * 60_000, commit: 60_000, other: 60_000 }

function durations(phases: readonly Phase[]): Array<{ kind: string; ms: number }> {
  return phases
    .flatMap(p => p.steps)
    .filter(s => s.state === 'done' && s.startedAt !== undefined && s.endedAt !== undefined)
    .map(s => ({ kind: s.kind, ms: (s.endedAt as number) - (s.startedAt as number) }))
    .filter(d => d.ms >= (FLOORS[d.kind] ?? 60_000))
}

export function kindMeans(phases: readonly Phase[]): KindMeans {
  const acc: Record<string, { sum: number; n: number }> = {}
  for (const d of durations(phases)) {
    const a = (acc[d.kind] ??= { sum: 0, n: 0 })
    a.sum += d.ms
    a.n++
  }
  const out: KindMeans = {}
  for (const [k, a] of Object.entries(acc)) out[k] = { mean: a.sum / a.n, n: a.n }
  return out
}

const MIN = 60_000
const HOUR = 60 * MIN

function roundEta(ms: number): number {
  const unit = ms < 2 * HOUR ? 5 * MIN : 30 * MIN
  return Math.round(ms / unit) * unit
}

export type EstimateInput = { now: number; hasPlan: boolean; prior?: KindMeans }

/** A range for the time left, or undefined until it can be honest. */
export function estimate(phases: readonly Phase[], input: EstimateInput): { low: number; high: number } | undefined {
  if (!input.hasPlan) return undefined
  const finished = durations(phases)
  if (finished.length < 2) return undefined
  const overall = finished.reduce((t, d) => t + d.ms, 0) / finished.length
  const means = kindMeans(phases)
  const meanFor = (kind: string): number => {
    const r = means[kind]
    const p = input.prior?.[kind]
    if (r && p) return (r.n * r.mean + 2 * p.mean) / (r.n + 2)
    if (r) return r.mean
    if (p) return p.mean
    return overall
  }
  let left = 0
  for (const s of phases.flatMap(p => p.steps)) {
    if (s.state === 'queued') left += meanFor(s.kind)
    else if (s.state === 'running') left += Math.max(0, meanFor(s.kind) - (input.now - (s.startedAt ?? input.now)))
  }
  return { low: roundEta(left * 0.8), high: roundEta(left * 1.3) }
}

// --- health -------------------------------------------------------------------------

export type Level = 'ok' | 'amber' | 'red'

export function overrun(
  step: Pick<Step, 'kind' | 'state' | 'startedAt'>,
  means: KindMeans,
  now: number,
): { level: Level; ratio: number } {
  const mean = means[step.kind]?.mean
  if (step.state !== 'running' || step.startedAt === undefined || !mean) return { level: 'ok', ratio: 0 }
  const raw = (now - step.startedAt) / mean
  const level: Level = raw > 4 ? 'red' : raw > 2 ? 'amber' : 'ok'
  return { level, ratio: Math.round(raw * 10) / 10 }
}

// --- text -------------------------------------------------------------------------------

/** The first "N/M" or "N of M" in a step summary, as "N/M". */
export function headline(summary?: string): string | undefined {
  if (!summary) return undefined
  const slash = /(?<![\w/.])(\d+)\/(\d+)(?![\w/])/.exec(summary)
  const of = /\b(\d+) of (\d+)\b/.exec(summary)
  const best = [slash, of].filter((m): m is RegExpExecArray => m !== null).sort((a, b) => a.index - b.index)[0]
  return best ? `${best[1]}/${best[2]}` : undefined
}

export function formatDuration(ms: number): string {
  const s = Math.floor(ms / 1000)
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  return `${h}h${String(m % 60).padStart(2, '0')}m`
}
