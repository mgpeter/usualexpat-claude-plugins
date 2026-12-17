export type StepState = 'queued' | 'running' | 'done' | 'failed' | 'skipped'

export type Step = {
  key: string
  label: string
  kind: string
  planned: boolean
  state: StepState
  agentIds: string[]
  /** Agents of this step that have finished; the step is done when every agent has. */
  doneAgentIds: string[]
  startedAt?: number
  endedAt?: number
  summary?: string
  model?: string
  tokens?: number
  transcript?: string
  /** Lists in the step's result named like tests, commits, files or findings. */
  lists?: StepList[]
}

export type StepList = { name: string; items: string[] }

export type Phase = {
  title: string
  detail?: string
  steps: Step[]
  isOpen: boolean
}

export type ChipKind = 'overrun' | 'power' | 'stalled' | 'probe'
export type ChipLevel = 'ok' | 'amber' | 'red'

export type Chip = {
  kind: ChipKind
  level: ChipLevel
  text: string
}

export type ProgressSource = 'plan' | 'specs' | 'phases'
export type RunStatus = 'starting' | 'running' | 'completed' | 'failed' | 'killed'

export type Run = {
  runId: string
  name: string
  status: RunStatus
  startedAt: number
  endedAt?: number
  transcriptDir?: string
  recordPath?: string
  phases: Phase[]
  source: ProgressSource
  done: number
  total: number
  eta?: { low: number; high: number }
  chips: Chip[]
  logs: string[]
  lastCommit?: string
  failure?: { step?: string; reason: string; commit?: string }
  isBannerDismissed: boolean
  wasAutoOpened: boolean
  readOffset: number
  note?: string
  /** What the mod keeps to follow the run between ticks; never drawn as is. */
  track: Track
}

export type Probe = {
  name: string
  argv: string[]
  everyMin: number
  /** Failures in a row; 0 after a pass. */
  fails: number
  lastAt?: number
}

export type Track = {
  /** The Workflow tool call that started the run; its agents carry it too. */
  toolUseId: string
  scriptPath?: string
  hasPlan: boolean
  specDirs: string[]
  specTicks?: { done: number; total: number }
  probes: Probe[]
  /** An incomplete last journal line, kept for the next read. */
  partial: string
  /** Spawned agents the journal has not yet placed in a phase, with their spawn time. */
  pending?: Record<string, { label: string; at: number }>
  /** When each agent spawned, so a step moved between phases keeps its own start. */
  spawnedAt?: Record<string, number>
  /** Journal call key to the agents started for it (a retry shares the key). */
  keys: Record<string, string[]>
  /** Per running agent: its transcript's last size and when that last changed. */
  sizes: Record<string, { size: number; changedAt: number }>
  power?: Chip
  /** Per-kind mean step durations from earlier runs of the same workflow. */
  prior?: Record<string, { mean: number; n: number }>
  lastToastAt?: number
  /** Chip kind to when it last turned red, so a flapping chip toasts once. */
  redAt: Record<string, number>
  /** A chip kind to whether it is red now. */
  isRed: Record<string, boolean>
  lastGoodReadAt?: number
  /** The run record's mtime at its last read, so it is parsed only when it changes. */
  recordMtime?: number
  /** Set once the run's end has been handled (priors written, toast raised). */
  isSettled: boolean
  /** The step whose detail is expanded in the pane, by key. */
  openStep?: string
  isMoreShown?: boolean
  isLogOpen?: boolean
  /** The person closed the pane while this run was live: never open it again for it. */
  wasPaneClosed?: boolean
}

declare module 'claude-code' {
  interface PluginState {
    /**
     * Read only, when savvy-progress is installed: its bar steps in while a flow runs.
     * Only the field this mod reads is declared; no dependency is taken (A6).
     */
    'savvy-progress': {
      flow: { isFinished: boolean } | null
    }
    'ue-workflows': {
      runs: Shaped<Run[]>
      now: number
      /** The person asked for less motion: the running step does not pulse. */
      isMotionReduced: boolean
    }
  }
}
