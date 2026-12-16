# Spec Summary (Lite)

A new usualexpat mod, `ue-workflows`, follows Workflow-tool runs in the current session and shows them in a calm plan-tree side pane and a one-line bar above the prompt. Progress is honest (a declared `meta.plan`, else ue-specs ticks, else phases), with an ETA range, health chips (overrunning step, power, stalled agent, declared probes), the last commit and a pinned failure banner; it reads run files only and never changes a run.
