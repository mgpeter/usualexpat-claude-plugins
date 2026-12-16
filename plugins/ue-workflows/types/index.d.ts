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
}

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
}

declare module 'claude-code' {
  interface PluginState {
    'ue-workflows': {
      runs: Run[]
      now: number
    }
  }
}
