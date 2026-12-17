// Pure run state: what each event, journal chunk, record or side reading does to a Run.
// No `$` here either: register.tsx feeds it, the replay test feeds it a fixture.
import type { Chip, ChipKind, ChipLevel, Phase, Probe, Run, RunStatus, Step, StepList } from '../types'
import {
  agentFinished,
  agentStarted,
  buildPlan,
  estimate,
  formatDuration,
  kindMeans,
  type KindMeans,
  type Meta,
  type MetaPhase,
  overrun,
  parseMeta,
  progress,
} from './model'

const MIN = 60_000

export const STALL_AMBER_MS = 10 * MIN
export const STALL_RED_MS = 30 * MIN
export const AUTO_OPEN_MS = 5 * MIN
export const BAR_LINGER_MS = 60_000
export const TOAST_GAP_MS = 60_000
export const RED_REPEAT_MS = 10 * MIN
export const PRIOR_RUNS = 5

export type WorkflowInput = { script?: string; scriptPath?: string; name?: string; args?: unknown }
export type WorkflowLaunch = {
  runId?: string
  transcriptDir?: string
  scriptPath?: string
  workflowName?: string
  error?: string
}
export type RunRecord = {
  status?: string
  logs?: unknown
  durationMs?: number
  totalTokens?: number
  error?: unknown
  phases?: unknown
  workflowName?: string
}

export function isLive(run: Pick<Run, 'status'>): boolean {
  return run.status === 'starting' || run.status === 'running'
}

// --- inputs ----------------------------------------------------------------------

function str(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined
}

/** Keeps only the parts of a parsed meta whose shapes the model can use. */
export function cleanMeta(raw: unknown): Meta {
  const m = (raw ?? {}) as Record<string, unknown>
  const out: Meta = {}
  if (str(m.name)) out.name = m.name as string
  if (str(m.description)) out.description = m.description as string
  if (Array.isArray(m.phases)) {
    out.phases = m.phases
      .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object' && typeof (p as Record<string, unknown>).title === 'string')
      .map(p => (str(p.detail) ? { title: p.title as string, detail: p.detail as string } : { title: p.title as string }))
  }
  if (Array.isArray(m.plan)) {
    out.plan = m.plan
      .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object' && typeof (p as Record<string, unknown>).phase === 'string')
      .map(p => ({
        phase: p.phase as string,
        steps: Array.isArray(p.steps) ? p.steps.filter((s): s is string => typeof s === 'string') : [],
      }))
  }
  if (Array.isArray(m.probes)) {
    out.probes = m.probes
      .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object')
      .filter(p => typeof p.name === 'string' && Array.isArray(p.argv) && p.argv.length > 0 && p.argv.every(a => typeof a === 'string'))
      .map(p => ({
        name: p.name as string,
        argv: p.argv as string[],
        ...(typeof p.everyMin === 'number' && p.everyMin > 0 ? { everyMin: p.everyMin } : {}),
      }))
  }
  return out
}

const SPEC_DIR = /(?:^|\/)(docs\/specs\/[^/\s"'`]+)/

/** Spec folders a workflow's args name: `args.specs[].dir`, or any string under docs/specs/. */
export function specDirsFromArgs(args: unknown): string[] {
  const found: string[] = []
  const add = (dir: string): void => {
    const clean = dir.replace(/\/+$/, '')
    if (!found.includes(clean)) found.push(clean)
  }
  const walk = (v: unknown, depth: number): void => {
    if (depth > 6) return
    if (typeof v === 'string') {
      const m = SPEC_DIR.exec(v)
      if (m?.[1]) add(m[1])
    } else if (Array.isArray(v)) v.forEach(x => walk(x, depth + 1))
    else if (v && typeof v === 'object') Object.values(v).forEach(x => walk(x, depth + 1))
  }
  const specs = (args as { specs?: unknown } | null | undefined)?.specs
  if (Array.isArray(specs)) {
    for (const s of specs) {
      const dir = (s as { dir?: unknown } | null)?.dir
      if (typeof dir === 'string') add(dir)
    }
  }
  walk(args, 0)
  return found
}

/** `<session>/subagents/workflows/wf_x` -> `<session>/workflows/wf_x.json`. */
export function recordPathFor(transcriptDir: string): string | undefined {
  const m = /^(.*)\/subagents\/workflows\/(wf_[^/]+)\/?$/.exec(transcriptDir)
  return m ? `${m[1]}/workflows/${m[2]}.json` : undefined
}

/** The home folder, read off a path under `~/.claude/`. */
export function homeFrom(path: string | undefined): string | undefined {
  const i = path?.indexOf('/.claude/') ?? -1
  return path && i > 0 ? path.slice(0, i) : undefined
}

// --- creating and launching ----------------------------------------------------------

export function newRun(toolUseId: string, input: WorkflowInput, now: number): Run {
  const run: Run = {
    runId: toolUseId,
    name: input.name ?? 'workflow',
    status: 'starting',
    startedAt: now,
    phases: [],
    source: 'phases',
    done: 0,
    total: 0,
    chips: [],
    logs: [],
    isBannerDismissed: false,
    wasAutoOpened: false,
    readOffset: 0,
    track: {
      toolUseId,
      hasPlan: false,
      specDirs: specDirsFromArgs(input.args),
      probes: [],
      partial: '',
      keys: {},
      sizes: {},
      redAt: {},
      isRed: {},
      isSettled: false,
    },
  }
  if (input.scriptPath) run.track.scriptPath = input.scriptPath
  return input.script !== undefined ? withScript(run, input.script) : run
}

/** Reads the script's meta into the plan. A failure is a dim note, never an error. */
export function withScript(run: Run, script: string): Run {
  const parsed = parseMeta(script)
  if (!parsed.ok) {
    return { ...run, note: `The script's meta could not be read (${parsed.error}); phases come from the run record.` }
  }
  const meta = cleanMeta(parsed.meta)
  const hasAgents = run.phases.some(p => p.steps.length > 0)
  const probes: Probe[] = (meta.probes ?? []).map(p => ({ name: p.name, argv: p.argv, everyMin: p.everyMin ?? 5, fails: 0 }))
  const next: Run = {
    ...run,
    name: meta.name ?? run.name,
    phases: hasAgents ? run.phases : buildPlan(meta),
    track: { ...run.track, hasPlan: !hasAgents && (meta.plan?.length ?? 0) > 0, probes },
  }
  delete next.note
  return next
}

export function applyLaunch(run: Run, launch: WorkflowLaunch, now: number): Run {
  if (launch.error) return endRun(run, 'failed', now, launch.error)
  const next: Run = { ...run, status: run.status === 'starting' ? 'running' : run.status, track: { ...run.track } }
  if (launch.runId) next.runId = launch.runId
  if (launch.workflowName) next.name = launch.workflowName
  if (launch.transcriptDir) {
    next.transcriptDir = launch.transcriptDir
    const record = recordPathFor(launch.transcriptDir)
    if (record) next.recordPath = record
  }
  if (launch.scriptPath) next.track.scriptPath = launch.scriptPath
  return next
}

/** The run a workflow agent belongs to: by run id, else by the Workflow call's id. */
export function findRun(runs: readonly Run[], runId: string | undefined, toolUseId: string | undefined): Run | undefined {
  return (
    (runId ? runs.find(r => r.runId === runId) : undefined) ??
    (toolUseId ? runs.find(r => r.track.toolUseId === toolUseId) : undefined)
  )
}

export function runOfAgent(runs: readonly Run[], agentId: string): Run | undefined {
  return runs.find(r => r.phases.some(p => p.steps.some(s => s.agentIds.includes(agentId))))
}

// --- agents -----------------------------------------------------------------------------

function stepOf(phases: readonly Phase[], agentId: string): Step | undefined {
  for (const p of phases) for (const s of p.steps) if (s.agentIds.includes(agentId)) return s
  return undefined
}

function mapStep(phases: readonly Phase[], agentId: string, fn: (s: Step) => Step): Phase[] {
  return phases.map(p => ({ ...p, steps: p.steps.map(s => (s.agentIds.includes(agentId) ? fn(s) : s)) }))
}

function placeAgent(run: Run, agentId: string, label: string, phase: string | undefined, at: number): Run {
  let phases = agentStarted(run.phases, phase === undefined ? { agentId, label, at } : { agentId, label, phase, at })
  if (run.transcriptDir) {
    const transcript = `${run.transcriptDir}/agent-${agentId}.jsonl`
    phases = mapStep(phases, agentId, s => (s.transcript ? s : { ...s, transcript }))
  }
  return { ...run, status: run.status === 'starting' ? 'running' : run.status, phases }
}

/** A spawned agent waits this long for the journal to name its phase. */
export const PLACE_AFTER_MS = 30_000

/**
 * `agent.spawn` for one of the run's agents. The spawn names no phase, so the agent
 * waits for its journal line (5 s at most) and keeps its spawn time for its step.
 */
export function applySpawn(run: Run, agentId: string, label: string, now: number): Run {
  const status = run.status === 'starting' ? 'running' : run.status
  const spawnedAt = { ...run.track.spawnedAt, [agentId]: run.track.spawnedAt?.[agentId] ?? now }
  if (stepOf(run.phases, agentId)) return { ...run, status, track: { ...run.track, spawnedAt } }
  const pending = { ...run.track.pending, [agentId]: { label, at: now } }
  return { ...run, status, track: { ...run.track, pending, spawnedAt } }
}

/** Places spawned agents the journal has not named within PLACE_AFTER_MS. */
function placeOverdue(run: Run, now: number): Run {
  const pending = run.track.pending
  if (!pending || Object.keys(pending).length === 0) return run
  let next = run
  const left: Record<string, { label: string; at: number }> = {}
  for (const [id, p] of Object.entries(pending)) {
    if (now - p.at >= PLACE_AFTER_MS) next = placeAgent(next, id, p.label, undefined, p.at)
    else left[id] = p
  }
  return { ...next, track: { ...next.track, pending: left } }
}

/** `turn.complete` for one of the run's agents. */
export function applyAgentEnd(run: Run, agentId: string, now: number, ev: { tokens?: number; failed?: boolean } = {}): Run {
  const step = stepOf(run.phases, agentId)
  if (!step || step.doneAgentIds.includes(agentId)) return run
  return { ...run, phases: agentFinished(run.phases, { agentId, at: now, ...ev }) }
}

export function applyAgentModel(run: Run, agentId: string, model: string): Run {
  return { ...run, phases: mapStep(run.phases, agentId, s => ({ ...s, model })) }
}

// --- journal ----------------------------------------------------------------------------

/** The step's summary: `summary`, else every top-level string field joined (A4). */
export function summaryOf(result: unknown): string | undefined {
  if (typeof result === 'string') return result
  if (!result || typeof result !== 'object') return undefined
  const r = result as Record<string, unknown>
  if (typeof r.summary === 'string') return r.summary
  const parts = Object.values(r).filter((v): v is string => typeof v === 'string' && v.trim() !== '')
  return parts.length ? parts.join(' · ') : undefined
}

const LIST_NAMES = /test|commit|file|finding|issue|screenshot|task|change|assumption/i

/** Lists in a result named like tests, commits, files or findings. */
export function listsOf(result: unknown): StepList[] {
  if (!result || typeof result !== 'object' || Array.isArray(result)) return []
  const out: StepList[] = []
  for (const [name, v] of Object.entries(result as Record<string, unknown>)) {
    if (!Array.isArray(v) || v.length === 0 || !LIST_NAMES.test(name)) continue
    const items = v.map(x =>
      typeof x === 'string'
        ? x
        : x && typeof x === 'object'
          ? String((x as Record<string, unknown>).problem ?? (x as Record<string, unknown>).title ?? JSON.stringify(x))
          : String(x),
    )
    out.push({ name, items })
  }
  return out
}

type JournalLine = { type?: string; key?: string; agentId?: string; label?: string; phase?: string; result?: unknown; error?: unknown }

function applyLine(run: Run, line: JournalLine, now: number): Run {
  if (line.type === 'started' && line.agentId) {
    const keys = { ...run.track.keys }
    if (line.key) keys[line.key] = [...new Set([...(keys[line.key] ?? []), line.agentId])]
    const id = line.agentId
    const at = run.track.pending?.[id]?.at ?? run.track.spawnedAt?.[id] ?? now
    const pending = { ...run.track.pending }
    delete pending[id]
    return placeAgent({ ...run, track: { ...run.track, keys, pending } }, id, line.label ?? id, line.phase, at)
  }
  if (line.type === 'result' && line.agentId) {
    const ids = (line.key && run.track.keys[line.key]) || [line.agentId]
    const summary = summaryOf(line.result)
    const lists = listsOf(line.result)
    const failed = line.error !== undefined || line.result === undefined || line.result === null
    let phases = run.phases
    for (const id of ids) {
      const step = stepOf(phases, id)
      if (!step) continue
      if (!step.doneAgentIds.includes(id)) {
        phases = agentFinished(phases, { agentId: id, at: now, failed, ...(summary !== undefined ? { summary } : {}) })
      }
      phases = mapStep(phases, id, s => ({
        ...s,
        ...(summary !== undefined ? { summary } : {}),
        ...(lists.length ? { lists } : {}),
      }))
    }
    return { ...run, phases }
  }
  return run
}

function parseLine(text: string): JournalLine | undefined {
  try {
    const v: unknown = JSON.parse(text)
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as JournalLine) : undefined
  } catch {
    return undefined
  }
}

/**
 * Applies newly read journal bytes. An unfinished last line waits for the next
 * read, unless it already parses: a JSON object cannot parse before it is whole.
 */
export function applyJournal(run: Run, chunk: string, now: number): Run {
  const parts = (run.track.partial + chunk).split('\n')
  let partial = parts.pop() ?? ''
  let next = run
  for (const text of parts) {
    if (!text.trim()) continue
    const line = parseLine(text)
    if (line) next = applyLine(next, line, now)
  }
  if (partial.trim()) {
    const line = parseLine(partial)
    if (line) {
      next = applyLine(next, line, now)
      partial = ''
    }
  }
  return { ...next, track: { ...next.track, partial } }
}

// --- run record and the end -------------------------------------------------------------------

const TERMINAL: RunStatus[] = ['completed', 'failed', 'killed']

export function applyRecord(run: Run, record: RunRecord, now: number): Run {
  let next: Run = { ...run }
  if (Array.isArray(record.logs)) next.logs = record.logs.filter((l): l is string => typeof l === 'string').slice(-20)
  if (record.workflowName && next.name === 'workflow') next.name = record.workflowName
  if (next.phases.length === 0 && Array.isArray(record.phases)) {
    const phases = cleanMeta({ phases: record.phases }).phases ?? []
    next.phases = buildPlan(undefined, phases as MetaPhase[])
  }
  const status = record.status as RunStatus | undefined
  if (status && TERMINAL.includes(status) && isLive(next)) {
    const error = typeof record.error === 'string' ? record.error : undefined
    next = endRun(next, status, now, error)
  } else if (status === 'running' && next.status === 'starting') next.status = 'running'
  return next
}

function issuesOf(step: Step | undefined): string | undefined {
  const list = step?.lists?.find(l => /issue|reason|gate/i.test(l.name))
  return list?.items[0]
}

/** Ends a run: running steps fail (or finish), queued ones are skipped, a failure is named. */
export function endRun(input: Run, status: RunStatus, now: number, reason?: string): Run {
  let run = input
  if (run.track.partial.trim()) run = applyJournal(run, '\n', now)
  const ok = status === 'completed'
  const phases = run.phases.map(p => ({
    ...p,
    steps: p.steps.map(s => {
      if (s.state === 'running') return { ...s, state: ok ? ('done' as const) : ('failed' as const), endedAt: now }
      if (s.state === 'queued') return { ...s, state: 'skipped' as const }
      return s
    }),
  }))
  const next: Run = { ...run, status, endedAt: now, phases }
  if (!ok) {
    const failed = phases.flatMap(p => p.steps).find(s => s.state === 'failed')
    const why = reason ?? issuesOf(failed) ?? `The run ended with status ${status}.`
    next.failure = {
      ...(failed ? { step: failed.label } : {}),
      reason: why,
      ...(run.lastCommit ? { commit: run.lastCommit } : {}),
    }
  }
  return next
}

// --- health -------------------------------------------------------------------------------------

/** Power from `pmset -g batt` and `pmset -g assertions` (section 6). */
export function powerChip(batt: string, assertions: string): Chip {
  const onBattery = /'Battery Power'/.test(batt)
  if (!onBattery) return { kind: 'power', level: 'ok', text: '⚡AC' }
  const pct = Number(/(\d+)%/.exec(batt)?.[1] ?? 100)
  const preventsSleep = /^\s*(PreventUserIdleSystemSleep|PreventSystemSleep)\s+1\b/m.test(assertions)
  const level: ChipLevel = pct < 20 || !preventsSleep ? 'red' : 'amber'
  return { kind: 'power', level, text: `battery ${pct}%${preventsSleep ? '' : ', sleep allowed'}` }
}

export function probeChip(p: Probe): Chip {
  const level: ChipLevel = p.fails >= 3 ? 'red' : p.fails >= 1 ? 'amber' : 'ok'
  return { kind: 'probe', level, text: p.fails ? `${p.name} ✕${p.fails > 1 ? p.fails : ''}` : p.name }
}

export function dueProbes(run: Run, now: number): Probe[] {
  return run.track.probes.filter(p => p.lastAt === undefined || now - p.lastAt >= p.everyMin * MIN)
}

export function applyProbe(run: Run, name: string, ok: boolean, now: number): Run {
  const probes = run.track.probes.map(p => (p.name === name ? { ...p, fails: ok ? 0 : p.fails + 1, lastAt: now } : p))
  return { ...run, track: { ...run.track, probes } }
}

/** Agents whose step is running and who have not finished. */
export function runningAgents(run: Run): string[] {
  return run.phases
    .flatMap(p => p.steps)
    .filter(s => s.state === 'running')
    .flatMap(s => s.agentIds.filter(a => !s.doneAgentIds.includes(a)))
}

/** A stat of an agent's transcript: notes when its size last changed. */
export function applyTranscriptSize(run: Run, agentId: string, size: number, now: number): Run {
  const prev = run.track.sizes[agentId]
  if (prev && prev.size === size) return run
  return { ...run, track: { ...run.track, sizes: { ...run.track.sizes, [agentId]: { size, changedAt: now } } } }
}

export function stalledChip(run: Run, now: number): Chip | undefined {
  let worst = 0
  for (const id of runningAgents(run)) {
    const s = run.track.sizes[id]
    if (s) worst = Math.max(worst, now - s.changedAt)
  }
  if (worst >= STALL_RED_MS) return { kind: 'stalled', level: 'red', text: `stalled ${formatDuration(worst)}` }
  if (worst >= STALL_AMBER_MS) return { kind: 'stalled', level: 'amber', text: `stalled ${formatDuration(worst)}` }
  return undefined
}

/** This run's per-kind means blended with the prior (section 5). */
export function blendedMeans(phases: readonly Phase[], prior?: KindMeans): KindMeans {
  const own = kindMeans(phases)
  const out: KindMeans = { ...(prior ?? {}) }
  for (const [kind, r] of Object.entries(own)) {
    const p = prior?.[kind]
    out[kind] = p ? { mean: (r.n * r.mean + 2 * p.mean) / (r.n + 2), n: r.n } : r
  }
  return out
}

/** Recomputes the figure, ETA and chips from the run's own state. */
export function refresh(input: Run, now: number): Run {
  const run = placeOverdue(input, now)
  const hasPlan = run.track.hasPlan
  const p = progress(run.phases, {
    hasPlan,
    ...(run.track.specTicks ? { specTicks: run.track.specTicks } : {}),
    isComplete: run.status === 'completed',
  })
  const live = isLive(run)
  const chips: Chip[] = []
  if (live) {
    const means = blendedMeans(run.phases, run.track.prior)
    let worst: { level: ChipLevel; ratio: number; label: string } | undefined
    for (const s of run.phases.flatMap(ph => ph.steps)) {
      const o = overrun(s, means, now)
      if (o.level === 'ok') continue
      if (!worst || o.ratio > worst.ratio) worst = { ...o, label: s.label }
    }
    if (worst) chips.push({ kind: 'overrun', level: worst.level, text: `⚠ ${worst.ratio}x ${worst.label}` })
    if (run.track.power) chips.push(run.track.power)
    const stalled = stalledChip(run, now)
    if (stalled) chips.push(stalled)
    for (const probe of run.track.probes) chips.push(probeChip(probe))
  }
  const next: Run = { ...run, source: p.source, done: p.done, total: p.total, chips }
  const eta = live ? estimate(run.phases, { now, hasPlan, ...(run.track.prior ? { prior: run.track.prior } : {}) }) : undefined
  if (eta) next.eta = eta
  else delete next.eta
  return next
}

export function worstLevel(chips: readonly Chip[]): ChipLevel {
  return chips.some(c => c.level === 'red') ? 'red' : chips.some(c => c.level === 'amber') ? 'amber' : 'ok'
}

// --- side sources -------------------------------------------------------------------------------

/** Sums sub-task ticks for the given spec folders from `spec-status.sh survey` output. */
export function sumTicks(survey: string, dirs: readonly string[]): { done: number; total: number } | undefined {
  const rows = survey.split('\n').filter(l => l.trim())
  const header = rows.shift()?.split('\t') ?? []
  const specCol = header.indexOf('spec')
  const subCol = header.indexOf('subtasks')
  if (specCol < 0 || subCol < 0) return undefined
  const names = dirs.map(d => d.split('/').pop() ?? d)
  let done = 0
  let total = 0
  let seen = 0
  for (const row of rows) {
    const cols = row.split('\t')
    if (!names.includes(cols[specCol] ?? '')) continue
    const m = /^(\d+)\/(\d+)$/.exec(cols[subCol] ?? '')
    if (!m) continue
    done += Number(m[1])
    total += Number(m[2])
    seen++
  }
  return seen ? { done, total } : undefined
}

/** The prior from the stored per-kind means of earlier runs (newest last). */
export function priorFrom(stored: unknown): KindMeans | undefined {
  if (!Array.isArray(stored) || stored.length === 0) return undefined
  const acc: Record<string, { sum: number; n: number }> = {}
  for (const run of stored) {
    if (!run || typeof run !== 'object') continue
    for (const [kind, v] of Object.entries(run as Record<string, unknown>)) {
      const mean = (v as { mean?: unknown } | null)?.mean
      if (typeof mean !== 'number' || !(mean > 0)) continue
      const a = (acc[kind] ??= { sum: 0, n: 0 })
      a.sum += mean
      a.n++
    }
  }
  const out: KindMeans = {}
  for (const [kind, a] of Object.entries(acc)) out[kind] = { mean: a.sum / a.n, n: a.n }
  return Object.keys(out).length ? out : undefined
}

/** The store's list after this run: its per-kind means appended, the last few kept. */
export function priorsAfter(stored: unknown, run: Run): KindMeans[] {
  const list = Array.isArray(stored) ? (stored as KindMeans[]) : []
  // A stopped or failed run's step times say little about the next run.
  if (run.status !== 'completed') return list.slice(-PRIOR_RUNS)
  const means = kindMeans(run.phases)
  if (Object.keys(means).length === 0) return list.slice(-PRIOR_RUNS)
  return [...list, means].slice(-PRIOR_RUNS)
}

export function priorKey(name: string): string {
  return `eta2:${name}`
}

/** History saved before 0.1.1 counted misfired steps; it is cleared once. */
export function isLegacyPriorKey(key: string): boolean {
  return key.startsWith('eta:')
}

// --- attention ----------------------------------------------------------------------------------

export function shouldAutoOpen(run: Run, now: number): boolean {
  return isLive(run) && !run.wasAutoOpened && now - run.startedAt >= AUTO_OPEN_MS
}

/**
 * Decides whether a change to a run is worth a toast and a sound: the end of
 * the run, or a chip turning red. At most one a minute per run, and a red chip
 * that returns within ten minutes stays quiet.
 */
export function attention(prev: Run | undefined, next: Run, now: number): { run: Run; toast?: string } {
  const track = { ...next.track, redAt: { ...next.track.redAt }, isRed: { ...next.track.isRed } }
  let text: string | undefined
  if (prev && isLive(prev) && !isLive(next)) {
    const took = formatDuration((next.endedAt ?? now) - next.startedAt)
    text =
      next.status === 'completed'
        ? `✓ ${next.name} finished in ${took}`
        : `✕ ${next.name} ${next.status}${next.failure?.step ? `: ${next.failure.step}` : ''}`
  }
  const kinds: ChipKind[] = ['overrun', 'power', 'stalled', 'probe']
  for (const kind of kinds) {
    const red = next.chips.find(c => c.kind === kind && c.level === 'red')
    if (red && !track.isRed[kind]) {
      const last = track.redAt[kind]
      if (last === undefined || now - last >= RED_REPEAT_MS) text ??= `⚠ ${next.name}: ${red.text}`
      track.redAt[kind] = now
    }
    track.isRed[kind] = !!red
  }
  if (text !== undefined && track.lastToastAt !== undefined && now - track.lastToastAt < TOAST_GAP_MS) text = undefined
  if (text !== undefined) track.lastToastAt = now
  const run: Run = { ...next, track }
  return text === undefined ? { run } : { run, toast: text }
}

/** The run the bar shows: newest live run, else an undismissed failure, else a run that just finished. */
export function barRun(runs: readonly Run[], now: number): { run: Run; more: number } | undefined {
  const live = runs.filter(isLive)
  const newest = (list: readonly Run[]): Run | undefined => [...list].sort((a, b) => b.startedAt - a.startedAt)[0]
  const pick =
    newest(live) ??
    newest(runs.filter(r => r.failure && !r.isBannerDismissed)) ??
    newest(runs.filter(r => r.status === 'completed' && r.endedAt !== undefined && now - r.endedAt < BAR_LINGER_MS))
  if (!pick) return undefined
  return { run: pick, more: live.filter(r => r !== pick).length }
}

/** The phase and step a run is on, for the bar. */
export function current(run: Run): { phase?: string; step?: string } {
  for (const p of [...run.phases].reverse()) {
    const s = [...p.steps].reverse().find(x => x.state === 'running')
    if (s) return { phase: p.title, step: s.label }
  }
  const started = [...run.phases].reverse().find(p => p.steps.some(s => s.startedAt !== undefined))
  return started ? { phase: started.title } : {}
}
