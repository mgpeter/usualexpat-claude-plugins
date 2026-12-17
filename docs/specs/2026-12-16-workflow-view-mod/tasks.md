# Spec Tasks

## Tasks

- [x] 1. Plugin skeleton and the pure plan model
  - [x] 1.1 Scaffold `plugins/ue-workflows` (plugin.json 0.1.0 with `types`, hooks.json, an empty `register.tsx`, `types/index.d.ts` with the section 10 contract) and confirm `claude plugin validate --strict` and `claude plugin test` run on it
  - [x] 1.2 Write tests for `model.ts`: the meta literal parser (quote styles, comments, trailing commas, parse failure), label-to-step matching with phase prefixes, parallel voters and unplanned steps, step kinds
  - [x] 1.3 Write tests for progress from each source (plan, specs, phases) with source labels, the ETA blend, range and rounding, overrun levels, and headline extraction from step summaries
  - [x] 1.4 Implement the meta literal parser
  - [x] 1.5 Implement the plan builder and step matching
  - [x] 1.6 Implement progress, ETA and overrun levels
  - [x] 1.7 Verify all tests pass

- [x] 2. Run tracking from events and files
  - [x] 2.1 Copy the killed Orbital Operator run (journal, run record, agent meta files, script, args) into `tests/fixtures/` and write a replay test that feeds it tick by tick with a fake clock and checks the run state at chosen moments (assumed: A1)
  - [x] 2.2 Write tests for the journal reader (ranged reads, partial last line, offsets), the run record reader (each status, missing file), the stalled check, and the read-only guard
  - [x] 2.3 Implement the `tool.call` hook for Workflow: create the run from the input, take run id, transcript dir and script path from the result (assumed: A2)
  - [x] 2.4 Implement the `agent.spawn` and `turn.complete` mapping and the 5 s journal and run-record poll, started only while a run is live (assumed: A2, A4, A5)
  - [x] 2.5 Implement the side sources: spec-status survey for the specs source, `pmset` power and sleep, `git log` last commit, `meta.probes` runner (assumed: A2)
  - [x] 2.6 Write the ETA priors to `$.store` at a run's end and read them at its start
  - [x] 2.7 Verify all tests pass

- [x] 3. Pane, bar and attention
  - [x] 3.1 Write render tests: empty state, a live run, a failed run with its banner, several runs, narrow width, reduced motion (no pulse), savvy-progress flow active (bar hidden), unreadable file note
  - [x] 3.2 Implement the pane: header, progress line and chips, folding plan tree, step rows, summary-first expansion with copy-path button, footer with last commit and log lines (assumed: A3, A7)
  - [x] 3.3 Implement the pinned failure banner and its dismissal
  - [x] 3.4 Implement the bar above the prompt with its colours, `+N` and the savvy-progress check (assumed: A6)
  - [x] 3.5 Implement `/workflow-info`, auto-open after 5 minutes when wide enough, and toasts with the bundled sound under the rate limits
  - [x] 3.6 Load the mod in a live session (`claude --plugin-dir plugins/ue-workflows`), run a small sample workflow with `meta.plan` and a probe, and capture what the bar and pane show
  - [x] 3.7 Verify all tests pass

- [x] 4. Packaging, ue-specs integration and CI
  - [x] 4.1 Write tests that the batch skill, the batch runner and execute-tasks sync after every tick and commit per parent task, that the batch workflow guide exists and names `meta.plan`, `args.specs[].dir`, per-task commits and the gate, and that marketplace.json lists ue-workflows
  - [x] 4.2 Add ue-workflows to `.claude-plugin/marketplace.json` and the root README
  - [x] 4.3 Write the ue-workflows README: what it shows, `/workflow-info`, the `meta.plan` and `meta.probes` conventions with the Orbital Operator batch as the worked example, and what it never does
  - [x] 4.4 Update ue-specs: batch workflows emit `meta.plan`, matching `meta.phases` and `args.specs[].dir`; the batch runner and `commands/execute-tasks.md` sync after every tick; per-parent-task commits stated in the runner and the batch skill
  - [x] 4.5 Write `skills/batch/references/batch-workflow.md` (technical-spec section 11) with a skeleton script, link it from the batch skill, and bump ue-specs to 2.1.0
  - [x] 4.6 Add `claude plugin validate --strict` and `claude plugin test plugins/ue-workflows` to CI
  - [x] 4.7 Verify all tests pass, and `scripts/check.sh main` and `claude plugin validate --strict` pass

## Follow-ups from batch review

- [x] 5. Rework A1: keep only the generated fixture module
  - [x] 5.1 Make the replay and source tests read only `tests/fixtures/orbital-operator.ts`
  - [x] 5.2 Remove `tests/fixtures/orbital-operator/` and `tests/fixtures/embed.py`
  - [x] 5.3 Verify all tests pass
