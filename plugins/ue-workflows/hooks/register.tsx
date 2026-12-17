// Hook wiring: follows the Workflow runs of this session (read-only) and keeps them in $.state.
// The model lives in model.ts and run.ts, the readers in sources.ts.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { Run } from '../types'
import * as R from './run'
import * as S from './sources'
import { barView, paneView, type PaneActions } from './view'

export const PANE = 'ue-workflows'
const PANE_TITLE = 'Workflows'
const SOUND = 'sounds/chime.wav'

// Change the tag when Run changes shape: it declines what an earlier version stored.
const runsAtom = atom({ plugin: 'ue-workflows', key: 'runs' } as const, [], { shape: 'runs-1' })
const nowAtom = atom({ plugin: 'ue-workflows', key: 'now' } as const, 0)
const motionAtom = atom({ plugin: 'ue-workflows', key: 'isMotionReduced' } as const, false)

type $ = EngineInterface

function ioOf($: $): S.Io {
  return {
    stat: path => $.fs.stat(path),
    read: (path, range) => (range ? $.fs.read(path, range) : $.fs.read(path)),
    list: async path => (await $.fs.list(path)).map(entry => entry.name),
    run: (argv, init) => $.process.run(argv, init),
  }
}

// Module state: lost on reload, rebuilt from $.state at session.start.
let ticker: Timer | undefined
let ticks = 0
let isBusy = false
let cwd = ''
let specScript: string | null | undefined
// Agent meta files read so far, by agent: a missing one is tried a few times, not every tick.
const triedMeta = new Map<string, number>()

async function mutate($: $, match: (r: Run) => boolean, fn: (r: Run) => Run): Promise<void> {
  await update($, runsAtom, list => list.map(r => (match(r) ? fn(r) : r)))
}

async function withScriptFile($: $, run: Run, path: string): Promise<Run> {
  try {
    return R.withScript(run, await $.fs.read(path))
  } catch {
    return { ...run, note: `The script at ${path} could not be read.` }
  }
}

async function withPrior($: $, run: Run): Promise<Run> {
  try {
    const prior = R.priorFrom(await $.store.get(R.priorKey(run.name)))
    return prior ? { ...run, track: { ...run.track, prior } } : run
  } catch {
    return run
  }
}

async function readMotion($: $): Promise<void> {
  let isReduced = false
  try {
    const info = await $.session.info()
    const setting = await $.settings.read({ key: 'prefersReducedMotion' })
    isReduced = info.isScreenReader === true || setting === true
  } catch {
    // keep the pulse
  }
  await update($, motionAtom, () => isReduced)
}

function startTicker($: $): void {
  if (ticker) return
  ticks = 0
  ticker = $.clock.every(1000, () => void tick($))
}

function stopTicker($: $): void {
  ticker?.cancel()
  ticker = undefined
  // Let the bar of a finished run go away once its minute is up.
  $.clock.after(R.BAR_LINGER_MS + 1000, () => void $.clock.now().then(now => update($, nowAtom, () => now)))
}

/** One stat and at most one ranged read per file: journal, record, running transcripts. */
async function pollFiles($: $, runId: string, now: number): Promise<void> {
  const io = ioOf($)
  const run = (await read($, runsAtom)).find(r => r.runId === runId)
  if (!run?.transcriptDir) return
  const journalPath = `${run.transcriptDir}/journal.jsonl`
  const journal = await S.readJournal(io, journalPath, run.readOffset)
  const record = run.recordPath ? await S.readRecord(io, run.recordPath, run.track.recordMtime) : undefined
  const sizes: Array<[string, number]> = []
  for (const id of R.runningAgents(run)) {
    const size = await S.transcriptSize(io, `${run.transcriptDir}/agent-${id}.jsonl`)
    if (size !== undefined) sizes.push([id, size])
  }
  const models: Array<[string, string]> = []
  const known = new Set(Object.values(run.track.keys).flat())
  if ('text' in journal) {
    for (const line of journal.text.split('\n')) {
      const id = /"type":"started"[^\n]*"agentId":"([^"]+)"/.exec(line)?.[1]
      if (id) known.add(id)
    }
  }
  for (const id of known) {
    const tries = triedMeta.get(id) ?? 0
    if (tries < 0 || tries >= 3) continue
    const model = await S.agentModel(io, `${run.transcriptDir}/agent-${id}.meta.json`)
    triedMeta.set(id, model ? -1 : tries + 1)
    if (model) models.push([id, model])
  }
  await mutate($, r => r.runId === runId, r => {
    let upd = r
    if ('text' in journal) {
      upd = { ...R.applyJournal(upd, journal.text, now), readOffset: journal.offset }
      upd = { ...upd, track: { ...upd.track, lastGoodReadAt: now } }
      if (upd.note?.startsWith('Cannot read journal')) delete upd.note
    } else {
      upd = { ...upd, note: `Cannot read journal.jsonl: ${journal.error}` }
    }
    for (const [id, model] of models) upd = R.applyAgentModel(upd, id, model)
    for (const [id, size] of sizes) upd = R.applyTranscriptSize(upd, id, size, now)
    if (record?.mtimeMs !== undefined) upd = { ...upd, track: { ...upd.track, recordMtime: record.mtimeMs } }
    if (record?.record) upd = R.applyRecord(upd, record.record, now)
    if (record?.error) upd = { ...upd, note: `Cannot read the run record: ${record.error}` }
    return upd
  })
}

/** Every 60 s: power, the last commit, spec ticks. */
async function pollSide($: $): Promise<void> {
  const io = ioOf($)
  const runs = (await read($, runsAtom)).filter(R.isLive)
  if (runs.length === 0) return
  let power: Awaited<ReturnType<typeof S.readPower>>
  try {
    if ((await $.session.info()).platform === 'macos') power = await S.readPower(io)
  } catch {
    // no power chip
  }
  const commits = new Map<string, string>()
  const ticksOf = new Map<string, { done: number; total: number }>()
  for (const run of runs) {
    if (cwd) {
      const commit = await S.lastCommit(io, cwd, run.startedAt)
      if (commit) commits.set(run.runId, commit)
    }
    if (!run.track.hasPlan && run.track.specDirs.length > 0 && cwd) {
      if (specScript === undefined) specScript = (await S.findSpecStatus(io, R.homeFrom(run.transcriptDir), cwd)) ?? null
      if (specScript) {
        const found = await S.specTicks(io, specScript, cwd, run.track.specDirs)
        if (found) ticksOf.set(run.runId, found)
      }
    }
  }
  await mutate($, R.isLive, r => {
    const track = { ...r.track }
    if (power) track.power = power
    const ticksNow = ticksOf.get(r.runId)
    if (ticksNow) track.specTicks = ticksNow
    const commit = commits.get(r.runId)
    return { ...r, ...(commit ? { lastCommit: commit } : {}), track }
  })
}

async function runProbes($: $, now: number): Promise<void> {
  const io = ioOf($)
  for (const run of (await read($, runsAtom)).filter(R.isLive)) {
    for (const probe of R.dueProbes(run, now)) {
      const ok = await S.runProbe(io, probe.argv)
      await mutate($, r => r.runId === run.runId, r => R.applyProbe(r, probe.name, ok, now))
    }
  }
}

/** Recomputes each run; raises the toasts, opens the pane, stores the priors of ended runs. */
async function settle($: $, now: number): Promise<void> {
  let toasts: string[] = []
  let opens = 0
  let ended: Run[] = []
  await update($, runsAtom, list => {
    toasts = []
    opens = 0
    ended = []
    return list.map(r => {
      let upd = R.refresh(r, now)
      const isEnding = !R.isLive(upd) && !upd.track.isSettled
      const prev = isEnding ? { ...upd, status: 'running' as const } : upd
      const seen = R.attention(prev, upd, now)
      upd = seen.run
      if (seen.toast) toasts.push(seen.toast)
      if (isEnding) {
        ended.push(upd)
        upd = { ...upd, track: { ...upd.track, isSettled: true } }
      }
      if (R.shouldAutoOpen(upd, now)) {
        if (!upd.track.wasPaneClosed) opens++
        upd = { ...upd, wasAutoOpened: true }
      }
      return upd
    })
  })
  for (const text of toasts) {
    $.ui.toast(text)
    void $.audio.play({ asset: SOUND }).catch(() => undefined)
  }
  if (opens > 0) void $.ui.open({ id: PANE, title: PANE_TITLE }).catch(() => undefined)
  for (const run of ended) {
    if (run.status !== 'completed') continue
    try {
      const key = R.priorKey(run.name)
      await $.store.set(key, R.priorsAfter(await $.store.get(key), run))
    } catch {
      // priors are a nicety
    }
  }
}

/** Pane presses: each writes $.state from the handler, never while drawing. */
function paneActions($: $, surface: string): PaneActions {
  const byId = (runId: string, fn: (r: Run) => Run) => void mutate($, r => r.runId === runId, fn)
  return {
    togglePhase: (runId, title) =>
      byId(runId, r => ({ ...r, phases: r.phases.map(p => (p.title === title ? { ...p, isOpen: !p.isOpen } : p)) })),
    toggleStep: (runId, key) =>
      byId(runId, r => ({ ...r, track: { ...r.track, openStep: r.track.openStep === key ? undefined : key, isMoreShown: false } })),
    toggleMore: runId => byId(runId, r => ({ ...r, track: { ...r.track, isMoreShown: !r.track.isMoreShown } })),
    toggleLog: runId => byId(runId, r => ({ ...r, track: { ...r.track, isLogOpen: !r.track.isLogOpen } })),
    dismiss: runId => byId(runId, r => ({ ...r, isBannerDismissed: true })),
    remove: runId => void update($, runsAtom, list => list.filter(r => r.runId !== runId)),
    copy: text => void $.ui.copy({ text, surface: surface as 'terminal' }).catch(() => undefined),
  }
}

async function togglePane($: $): Promise<void> {
  const panes = await $.ui.panes()
  if (panes.some(p => p.id === PANE)) await $.ui.close({ id: PANE })
  else await $.ui.open({ id: PANE, title: PANE_TITLE })
}

/** True while savvy-progress's flow is showing its own bar; unreadable reads as false. */
async function isSavvyFlowActive($: $): Promise<boolean> {
  try {
    const { value } = await $.state.get({ plugin: 'savvy-progress', key: 'flow' } as const)
    return !!value && value.isFinished !== true
  } catch {
    return false
  }
}

async function tick($: $): Promise<void> {
  if (isBusy) return
  isBusy = true
  try {
    const now = await $.clock.now()
    const n = ticks++
    await update($, nowAtom, () => now)
    const live = (await read($, runsAtom)).filter(R.isLive)
    if (n % 5 === 0) for (const run of live) await pollFiles($, run.runId, now)
    if (n % 60 === 0) {
      await pollSide($)
      await readMotion($)
    }
    await runProbes($, now)
    await settle($, now)
    if (!(await read($, runsAtom)).some(R.isLive)) stopTicker($)
  } finally {
    isBusy = false
  }
}

export const register: Register = on => {
  ticker = undefined
  ticks = 0
  isBusy = false
  specScript = undefined
  triedMeta.clear()

  on('session.start', async ($, e, next) => {
    cwd = e.cwd
    await $.command.register({ name: 'workflow-info', description: 'Show or hide the workflow pane' })
    await readMotion($)
    try {
      for (const key of await $.store.keys()) if (R.isLegacyPriorKey(key)) await $.store.delete(key)
    } catch {
      // priors are a nicety
    }
    if ((await read($, runsAtom)).some(R.isLive)) startTicker($)
    return next(e)
  })

  on('tool.call', { tool: 'Workflow' }, async ($, e, next) => {
    const now = await $.clock.now()
    const id = e.tool_use_id ?? `workflow-${now}`
    let run = R.newRun(id, { script: e.script, scriptPath: e.scriptPath, name: e.name, args: e.args }, now)
    if (e.script === undefined && e.scriptPath) run = await withScriptFile($, run, e.scriptPath)
    run = R.refresh(await withPrior($, run), now)
    await update($, runsAtom, list => [...list.filter(r => r.track.toolUseId !== id), run])
    startTicker($)

    const ran = await next(e)
    const at = await $.clock.now()
    const isThis = (r: Run): boolean => r.track.toolUseId === id
    if (ran.deny !== undefined) {
      // The call never ran: there is no run to follow.
      await update($, runsAtom, list => list.filter(r => !isThis(r)))
    } else if (ran.isError) {
      await mutate($, isThis, r => R.endRun(r, 'failed', at, ran.text ?? 'The Workflow call failed.'))
    } else {
      const res = ran.result
      const launch: R.WorkflowLaunch = {}
      if (res.runId) launch.runId = res.runId
      if (res.transcriptDir) launch.transcriptDir = res.transcriptDir
      if (res.scriptPath) launch.scriptPath = res.scriptPath
      if (res.workflowName) launch.workflowName = res.workflowName
      if (res.error) launch.error = res.error
      const current = (await read($, runsAtom)).find(isThis)
      let script: string | undefined
      if (current && current.phases.length === 0 && !current.note && res.scriptPath && !res.error) {
        try {
          script = await $.fs.read(res.scriptPath)
        } catch {
          // phases will come from the run record
        }
      }
      let prior: Run['track']['prior']
      if (current && current.track.prior === undefined && (script || res.workflowName)) {
        const named = script ? R.withScript(current, script).name : (res.workflowName ?? current.name)
        prior = (await withPrior($, { ...current, name: named })).track.prior
      }
      await update($, runsAtom, list =>
        list
          // A resumed run reuses its id: the new call replaces the old entry.
          .filter(r => isThis(r) || !launch.runId || r.runId !== launch.runId)
          .map(r => {
            if (!isThis(r)) return r
            let upd = script !== undefined ? R.withScript(r, script) : r
            if (prior) upd = { ...upd, track: { ...upd.track, prior } }
            return R.refresh(R.applyLaunch(upd, launch, at), at)
          }),
      )
    }
    return ran
  })

  on('agent.spawn', async ($, e, next) => {
    const ran = await next(e)
    const workflow = e.workflow
    const agentId = ran.agentId
    if (workflow && agentId) {
      const now = await $.clock.now()
      await update($, runsAtom, list => {
        const run = R.findRun(list, workflow.runId, e.tool_use_id)
        return run ? list.map(r => (r === run ? R.refresh(R.applySpawn(r, agentId, e.description, now), now) : r)) : list
      })
    }
    return ran
  })

  on('turn.complete', async ($, e, next) => {
    const agentId = e.agentId
    if (agentId && R.runOfAgent(await read($, runsAtom), agentId)) {
      const now = await $.clock.now()
      const tokens = e.usage ? e.usage.input_tokens + e.usage.output_tokens : undefined
      await mutate(
        $,
        r => R.runOfAgent([r], agentId) !== undefined,
        r => R.refresh(R.applyAgentEnd(r, agentId, now, { ...(tokens !== undefined ? { tokens } : {}), failed: e.reason === 'error' }), now),
      )
    }
    return next(e)
  })

  on('command.run', { command: 'workflow-info' }, async $ => {
    const wasOpen = (await $.ui.panes()).some(p => p.id === PANE)
    await togglePane($)
    return { text: wasOpen ? 'Workflow pane closed.' : 'Workflow pane opened.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const els = $.ui.resolve(e)
    const data = {
      runs: await read($, runsAtom),
      now: await read($, nowAtom),
      isMotionReduced: await read($, motionAtom),
      columns: e.props.bodyColumns,
    }
    return paneView(els, data, paneActions($, e.surface))
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const pick = R.barRun(await read($, runsAtom), await read($, nowAtom))
    if (!pick || (await isSavvyFlowActive($))) return next(e)
    return barView($.ui.resolve(e), pick.run, pick.more, () => void togglePane($))
  })

  on('ui.close', async ($, e, next) => {
    if (e.id === PANE && e.origin.kind === 'person') {
      await mutate($, R.isLive, r => ({ ...r, track: { ...r.track, wasPaneClosed: true } }))
    }
    return next(e)
  })
}
