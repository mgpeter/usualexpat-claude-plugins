// Drawing: the pane (plan tree) and the one-line bar above the prompt.
// Calm by default: monochrome, colour only for meaning, only the running step pulses.
import type { ElementTable, RenderElement } from 'claude-code'

import type { Chip, ChipLevel, Phase, Run, Step } from '../types'
import { formatDuration, headline, overrun } from './model'
import { blendedMeans, current, isLive, worstLevel } from './run'

export type PaneData = { runs: readonly Run[]; now: number; isMotionReduced: boolean; columns: number }
export type PaneActions = {
  togglePhase: (runId: string, title: string) => void
  toggleStep: (runId: string, key: string) => void
  toggleMore: (runId: string) => void
  toggleLog: (runId: string) => void
  dismiss: (runId: string) => void
  remove: (runId: string) => void
  copy: (text: string) => void
}

/** Below this width step durations and the log feed drop first. */
export const NARROW = 60
const SUMMARY_LINES = 12

const SOURCE_UNIT = { plan: 'steps', specs: 'ticks', phases: 'phases' } as const

export function levelColor(level: ChipLevel): 'error' | 'warning' | undefined {
  return level === 'red' ? 'error' : level === 'amber' ? 'warning' : undefined
}

/** `~40-65m` under two hours, else `~11-15h` (half hours shown as .5). */
export function formatEta(eta: { low: number; high: number }): string {
  const HOUR = 3_600_000
  if (eta.high < 2 * HOUR) return `~${Math.round(eta.low / 60_000)}-${Math.round(eta.high / 60_000)}m`
  const h = (ms: number): string => String(Math.round((ms / HOUR) * 2) / 2)
  return `~${h(eta.low)}-${h(eta.high)}h`
}

export function figure(run: Run): string {
  return `${run.done}/${run.total} ${SOURCE_UNIT[run.source]}`
}

function runGlyph(run: Run): string {
  if (run.status === 'starting') return '⟳'
  if (run.status === 'running') return '▶'
  return run.status === 'completed' ? '✓' : '✕'
}

function elapsed(run: Run, now: number): number {
  return Math.max(0, (run.endedAt ?? now) - run.startedAt)
}

function progressBar(done: number, total: number, cells: number): string {
  const filled = total > 0 ? Math.min(cells, Math.round((done / total) * cells)) : 0
  return '▰'.repeat(filled) + '▱'.repeat(cells - filled)
}

function isPhaseRunning(p: Phase): boolean {
  return p.steps.some(s => s.state === 'running')
}

function phaseState(p: Phase): 'done' | 'failed' | 'running' | 'started' | 'queued' {
  if (isPhaseRunning(p)) return 'running'
  if (p.steps.some(s => s.state === 'failed')) return 'failed'
  const started = p.steps.filter(s => s.startedAt !== undefined)
  if (started.length > 0 && p.steps.every(s => s.state === 'done' || s.state === 'skipped')) return 'done'
  return started.length > 0 ? 'started' : 'queued'
}

function stepDuration(s: Step, now: number): number | undefined {
  if (s.startedAt === undefined) return undefined
  return (s.endedAt ?? (s.state === 'running' ? now : s.startedAt)) - s.startedAt
}

function phaseInfo(p: Phase, state: ReturnType<typeof phaseState>, now: number): string {
  const starts = p.steps.map(s => s.startedAt).filter((t): t is number => t !== undefined)
  const ends = p.steps.map(s => s.endedAt).filter((t): t is number => t !== undefined)
  const first = starts.length ? Math.min(...starts) : undefined
  if (state === 'running' && first !== undefined) return `⏱ ${formatDuration(now - first)}`
  if ((state === 'done' || state === 'failed') && first !== undefined && ends.length) {
    const last = [...p.steps].reverse().find(s => s.summary)
    const head = headline(last?.summary)
    return `${formatDuration(Math.max(...ends) - first)}${head ? `  ${head}` : ''}`
  }
  const planned = p.steps.filter(s => s.planned).length
  return state === 'queued' && planned ? `${planned} steps` : ''
}

// --- pane --------------------------------------------------------------------------------

export function paneView(els: ElementTable, d: PaneData, a: PaneActions): RenderElement {
  const { Box, Text } = els
  if (d.runs.length === 0) {
    return (
      <Box flexDirection="column">
        <Text>No workflow has run in this session.</Text>
        <Text dimColor>Declare meta.plan in a workflow script to see its steps counted here.</Text>
      </Box>
    )
  }
  const runs = [...d.runs].sort((x, y) => y.startedAt - x.startedAt)
  const anyLive = runs.some(isLive)
  return (
    <Box flexDirection="column" gap={1}>
      {runs.map((run, i) => runView(els, d, a, run, isLive(run) || (!anyLive && i === 0)))}
    </Box>
  )
}

function runView(els: ElementTable, d: PaneData, a: PaneActions, run: Run, isExpanded: boolean): RenderElement {
  const { Box, Text, Button } = els
  const isNarrow = d.columns < NARROW
  const eta = run.eta && isLive(run) ? `  ETA ${formatEta(run.eta)}` : ''
  const header = (
    <Box>
      <Box flexGrow={1}>
        <Text bold wrap="truncate-end">{run.name}</Text>
      </Box>
      <Text dimColor>{`${runGlyph(run)} ${formatDuration(elapsed(run, d.now))}${eta}`}</Text>
    </Box>
  )
  const banner = run.failure && !run.isBannerDismissed ? bannerView(els, a, run) : undefined
  if (!isExpanded) {
    return (
      <Box flexDirection="column">
        {header}
        {banner}
        <Box>
          <Text dimColor>{`${figure(run)}  `}</Text>
          <Button key={`remove:${run.runId}`} plain label="remove" onPress={() => a.remove(run.runId)} />
        </Box>
      </Box>
    )
  }
  const chips = run.chips
  return (
    <Box flexDirection="column">
      {header}
      <Box flexWrap="wrap" columnGap={2}>
        <Text>{`${progressBar(run.done, run.total, isNarrow ? 8 : 14)}  ${figure(run)}`}</Text>
        {chips.map(c => chipView(els, c))}
      </Box>
      {banner}
      {run.note ? <Text dimColor>{noteText(run, d.now)}</Text> : undefined}
      <Box flexDirection="column" marginTop={1}>
        {run.phases.map(p => phaseView(els, d, a, run, p, isNarrow))}
      </Box>
      {footerView(els, d, a, run, isNarrow)}
    </Box>
  )
}

function chipView(els: ElementTable, c: Chip): RenderElement {
  const { Text } = els
  const color = levelColor(c.level)
  return color ? <Text color={color}>{c.text}</Text> : <Text dimColor>{c.text}</Text>
}

function noteText(run: Run, now: number): string {
  const since = run.track.lastGoodReadAt
  return since === undefined ? run.note ?? '' : `${run.note} (last good read ${formatDuration(now - since)} ago)`
}

function bannerView(els: ElementTable, a: PaneActions, run: Run): RenderElement {
  const { Box, Text, Button } = els
  const f = run.failure
  return (
    <Box flexDirection="column" borderStyle="round" borderColor="error" paddingX={1} marginTop={1}>
      <Text color="error" bold>{`✕ ${run.status}${f?.step ? `: ${f.step}` : ''}`}</Text>
      <Text maxLines={2}>{f?.reason ?? ''}</Text>
      {f?.commit ? <Text dimColor>{`last commit: ${f.commit}`}</Text> : undefined}
      <Box>
        <Button key={`dismiss:${run.runId}`} label="Dismiss" onPress={() => a.dismiss(run.runId)} />
      </Box>
    </Box>
  )
}

function phaseView(els: ElementTable, d: PaneData, a: PaneActions, run: Run, p: Phase, isNarrow: boolean): RenderElement {
  const { Box, Text, Button } = els
  const state = phaseState(p)
  const isOpen = p.isOpen !== (state === 'running')
  const glyph =
    state === 'done' ? '✓' : state === 'failed' ? '✕' : p.steps.length === 0 || state === 'queued' ? (isOpen ? '▾' : '○') : isOpen ? '▾' : '▸'
  const color = state === 'done' ? 'success' : state === 'failed' ? 'error' : undefined
  const info = phaseInfo(p, state, d.now)
  return (
    <Box flexDirection="column">
      <Button key={`phase:${run.runId}:${p.title}`} plain onPress={() => a.togglePhase(run.runId, p.title)}>
        <Text {...(color ? { color } : {})} bold={state === 'running'}>{`${glyph} ${p.title}`}</Text>
        <Text dimColor>{info ? `  ${info}` : ''}</Text>
      </Button>
      {isOpen ? (
        <Box flexDirection="column" paddingLeft={2}>
          {p.steps.length === 0 ? <Text dimColor>no steps yet</Text> : p.steps.map(s => stepView(els, d, a, run, s, isNarrow))}
        </Box>
      ) : undefined}
    </Box>
  )
}

function stepGlyph(s: Step, now: number, isMotionReduced: boolean): { glyph: string; color?: string; dim?: boolean } {
  switch (s.state) {
    case 'running':
      // About 1 Hz from the 1 s clock; still under reduced motion.
      return { glyph: !isMotionReduced && Math.floor(now / 1000) % 2 === 1 ? '◉' : '●', color: 'suggestion' }
    case 'done':
      return { glyph: '✓', color: 'success' }
    case 'failed':
      return { glyph: '✕', color: 'error' }
    case 'skipped':
      return { glyph: '–', dim: true }
    default:
      return { glyph: '○', dim: true }
  }
}

function stepView(els: ElementTable, d: PaneData, a: PaneActions, run: Run, s: Step, isNarrow: boolean): RenderElement {
  const { Box, Text, Button } = els
  const g = stepGlyph(s, d.now, d.isMotionReduced)
  const ms = stepDuration(s, d.now)
  const o = s.state === 'running' ? overrun(s, blendedMeans(run.phases, run.track.prior), d.now) : undefined
  const overColor = o ? levelColor(o.level) : undefined
  const isOpen = run.track.openStep === s.key
  return (
    <Box flexDirection="column">
      <Button key={`step:${run.runId}:${s.key}`} plain onPress={() => a.toggleStep(run.runId, s.key)}>
        <Text {...(g.color ? { color: g.color } : {})} dimColor={g.dim === true}>{g.glyph}</Text>
        <Text dimColor={s.state === 'queued' || s.state === 'skipped'}>{` ${s.label}`}</Text>
        <Text dimColor>{!isNarrow && ms !== undefined ? `  ${formatDuration(ms)}` : ''}</Text>
        <Text {...(overColor ? { color: overColor } : {})}>{overColor && o ? ` ⚠ ${o.ratio}x` : ''}</Text>
      </Button>
      {isOpen ? detailView(els, d, a, run, s, ms) : undefined}
    </Box>
  )
}

function formatTokens(n: number): string {
  return n >= 1000 ? `${Math.round(n / 1000)}k` : String(n)
}

function detailView(els: ElementTable, d: PaneData, a: PaneActions, run: Run, s: Step, ms: number | undefined): RenderElement {
  const { Box, Text, Button } = els
  const summary = s.summary ?? (s.state === 'running' ? 'Running; the summary shows when the step returns.' : 'No summary.')
  const isLong = summary.length > SUMMARY_LINES * Math.max(20, d.columns - 6)
  const isMore = run.track.isMoreShown === true
  const facts = [s.model, s.tokens !== undefined ? `${formatTokens(s.tokens)} tokens` : undefined, ms !== undefined ? formatDuration(ms) : undefined]
    .filter((x): x is string => x !== undefined)
    .join(' · ')
  return (
    <Box flexDirection="column" paddingLeft={2} marginBottom={1}>
      <Text {...(isMore ? {} : { maxLines: SUMMARY_LINES })}>{summary}</Text>
      {isLong ? (
        <Box>
          <Button key={`more:${run.runId}`} plain label={isMore ? 'less' : 'more'} onPress={() => a.toggleMore(run.runId)} />
        </Box>
      ) : undefined}
      {(s.lists ?? []).map(l => (
        <Box flexDirection="column">
          <Text dimColor>{`${l.name} (${l.items.length})`}</Text>
          {l.items.slice(0, 5).map(item => (
            <Text wrap="truncate-end">{`  · ${item}`}</Text>
          ))}
        </Box>
      ))}
      {facts ? <Text dimColor>{facts}</Text> : undefined}
      {s.transcript ? (
        <Box>
          <Button key={`copy:${run.runId}:${s.key}`} label="Copy transcript path" onPress={() => a.copy(s.transcript ?? '')} />
        </Box>
      ) : undefined}
    </Box>
  )
}

function footerView(els: ElementTable, d: PaneData, a: PaneActions, run: Run, isNarrow: boolean): RenderElement {
  const { Box, Text, Button } = els
  const logs = isNarrow ? [] : [...run.logs].reverse().slice(0, 3)
  const isOpen = run.track.isLogOpen === true
  return (
    <Box flexDirection="column" marginTop={1}>
      {run.lastCommit ? <Text dimColor wrap="truncate-end">{`last: ${run.lastCommit}`}</Text> : undefined}
      {logs.length ? (
        <Button key={`log:${run.runId}`} plain onPress={() => a.toggleLog(run.runId)}>
          {logs.map(line => (
            <Text dimColor {...(isOpen ? {} : { wrap: 'truncate-end' as const })}>{`log ▸ ${line}`}</Text>
          ))}
        </Button>
      ) : undefined}
    </Box>
  )
}

// --- bar ------------------------------------------------------------------------------------

export function barText(run: Run, more: number): string {
  const glyph = isLive(run) ? '⟳' : run.status === 'completed' ? '✓' : '✕'
  const at = current(run)
  const parts = [run.name]
  if (isLive(run)) {
    if (at.phase) parts.push(at.phase)
    if (at.step) parts.push(at.step)
  } else if (run.failure) {
    parts.push(run.status + (run.failure.step ? `: ${run.failure.step}` : ''))
  } else parts.push('finished')
  parts.push(figure(run))
  if (run.eta && isLive(run)) parts.push(`ETA ${formatEta(run.eta)}`)
  return `${glyph} ${parts.join(' · ')}${more > 0 ? ` +${more}` : ''}`
}

export function barLevel(run: Run): ChipLevel {
  if (run.failure && !run.isBannerDismissed) return 'red'
  return worstLevel(run.chips)
}

export function barView(els: ElementTable, run: Run, more: number, onToggle: () => void): RenderElement {
  const { Box, Text, Button } = els
  const color = levelColor(barLevel(run))
  return (
    <Box>
      <Box flexGrow={1} flexShrink={1}>
        <Text wrap="truncate-end" {...(color ? { color } : { dimColor: true })}>{barText(run, more)}</Text>
      </Box>
      <Button key="workflow" label="workflow" onPress={onToggle} />
    </Box>
  )
}
