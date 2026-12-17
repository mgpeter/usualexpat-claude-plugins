---
status: done
status_updated: 2026-12-17
approved: 2026-12-16
started: 2026-12-16
completed: 2026-12-17
---
# Spec Requirements Document

> Spec: A live workflow view beside the chat (ue-workflows)
> Created: 2026-12-16

## Overview

Add a new usualexpat plugin, `ue-workflows`: a Claude Code mod that follows dynamic workflows run with the Workflow tool in the current session and shows them in a calm, plan-aware side pane and a one-line bar above the prompt. It replaces "status?" questions with an honest "done out of planned" figure, the running step and how long it has taken, an ETA range, health warnings and the last commit.

## User Stories

### Glance at a day-long batch

As the owner running a 20-hour unattended batch, I want to glance at the terminal and see which phase and step is running, for how long, how much of the plan is done and roughly when it will finish, so that I stop interrupting the session with "status?".

The pane opens by itself once a run passes 5 minutes. A plan tree shows each phase from the script's meta with its steps; finished phases fold to one line with their duration and headline result (for example `2070/2070`), the running phase stays open, and the running step pulses gently. The bar above the prompt carries the same title, phase, `9/24 steps` and ETA in one line.

### Notice trouble early

As the owner, I want the view to warn me when something is going wrong, so that I can step in before hours are lost.

Health chips turn amber or red when a step runs past 2x or 4x its usual time, when the Mac is on battery or allowed to sleep, when the running agent's transcript has stopped growing, or when a probe the workflow declares (such as "Unity Editor answering") fails. A red chip, a failure or the end of a run raises a toast and a sound; routine step changes do not. A failed or killed run pins a red banner naming the failed step, its reason and the last commit before it, until dismissed.

### Short runs stay out of the way

As the owner running a 5-minute review workflow, I want it to show only in the bar, so that the pane does not pop up for something that will be done before I look.

## Spec Scope

1. **Run tracking** - Follow every Workflow run started in this session from its tool call, its agents' spawn events and its run files on disk, read-only and on a timer, with no change to how runs execute.
2. **Plan model** - Build each run's plan from the script's `meta.phases` and an optional `meta.plan`, fall back to ue-specs ticks or phase counts, and give an honest progress figure labelled with its source.
3. **Workflow pane** - A plan-tree pane (`/workflow-info` toggles it) with folding phases, step rows, summary-first expansion, ETA range, health chips, last commit, the latest log lines and a pinned failure banner, in a calm monochrome style that respects reduced motion.
4. **Prompt bar and attention** - A one-line bar above the prompt that steps aside when a savvy-progress bar is showing, auto-opening the pane after 5 minutes, and toasts with sound for finish, failure and red health.
5. **Plugin packaging** - Ship `plugins/ue-workflows` in this marketplace with its README, a `meta.plan` convention documented for script authors, ue-specs batch runs emitting `meta.plan`, committing per parent task and syncing spec status after every tick (with a guide for hand-written batch workflows), tests and CI.

## Out of Scope

- Workflows running in other sessions or projects (the owner chose this session only)
- History of earlier runs from previous sessions
- Writing to, pausing, resuming or killing a run from the pane
- Feeding savvy-progress's own bar or panel, or depending on that plugin
- Live transcript tailing of the running agent
- Desktop, VS Code and mobile layouts beyond what the shared elements draw by default

## Expected Deliverable

1. Starting a Workflow with `meta.phases` and `meta.plan` in a session with the mod loaded shows a bar at once and, after 5 minutes, a pane whose step count, running step, elapsed times and ETA range match the run's journal.
2. A workflow without `meta.plan` that works through ue-specs specs shows progress from spec ticks; one with neither shows phases done out of total, each labelled with its source.
3. Killing a run, a step passing 2x its usual time and unplugging power each show the matching banner or chip, with a toast and a sound for the red cases.

## Spec Documentation

- Technical Specification: @docs/specs/2026-12-16-workflow-view-mod/sub-specs/technical-spec.md
- Tasks: @docs/specs/2026-12-16-workflow-view-mod/tasks.md
