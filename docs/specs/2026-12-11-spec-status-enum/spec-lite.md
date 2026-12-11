# Spec Summary (Lite)

Replace the free-text `> Status:` lines in spec.md and tasks.md with a seven-value status enum in spec.md's YAML frontmatter (`planning`, `ready`, `in-progress`, `testing`, `done`, `on-hold`, `superseded`), written only through `spec-status.sh`, which validates values, enforces legal transitions against the ticked tasks and stamps dates. create-spec, execute-tasks, the batch skill and the batch-runner call it at fixed lifecycle points, a normaliser migrates legacy statuses, and spec-watcher reads the new field.
