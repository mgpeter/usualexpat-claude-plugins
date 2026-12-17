# Assumptions

## A1 · overridden · low
- **Batch:** 2026-12-17-workflow-view
- **Task:** 2.1
- **Question:** How do the replay tests read the fixture files, when a plugin test's `$` has no `fs` noun and a module can import only script files?
- **Assumed:** The trimmed copies live as plain files in `tests/fixtures/orbital-operator/`, and `tests/fixtures/embed.py` writes `tests/fixtures/orbital-operator.ts`, which embeds them as strings for the tests. Personal paths are replaced with `/Users/owner`, prompts and long result fields are cut, and the shapes are kept.
- **Why:** Checked with a probe test: `$.fs` is undefined in `claude plugin test`. Keeping the raw files makes the fixture readable and easy to refresh.
- **Touches:** plugins/ue-workflows/tests/fixtures/
- **If wrong:** Drop the raw copies and keep only the generated module (small).
- **Answer:** Keep only the generated test module; remove the raw fixture copies and the embed script.

## A2 · accepted · low
- **Batch:** 2026-12-17-workflow-view
- **Task:** 2.3, 2.4, 2.5, 3.2
- **Question:** Where does the mod keep what it needs between ticks (journal key map, partial line, probe counts, transcript sizes, toast times), which the section 10 contract does not list?
- **Assumed:** `Run` gains a `track: Track` field and the plugin state an `isMotionReduced` flag, both declared in `types/index.d.ts`. Everything lives in `$.state`, so a hot reload resumes a live run instead of losing it.
- **Why:** Module variables are lost on reload; the contract is the mod's own and has no other readers.
- **Touches:** plugins/ue-workflows/types/index.d.ts, hooks/run.ts, hooks/register.tsx
- **If wrong:** Move the fields to module variables (small).

## A3 · accepted · low
- **Batch:** 2026-12-17-workflow-view
- **Task:** 3.2
- **Question:** How does a pane learn that the person asked for reduced motion? Only a `Client` element sees `isMotionReduced`.
- **Assumed:** Read the `prefersReducedMotion` setting (and screen reader mode from `$.session.info()`) at session start and on each 60 s tick; either one turns the pulse off.
- **Why:** That is Claude Code's own reduce-motion setting; a `Client` just for this would be heavier.
- **Touches:** plugins/ue-workflows/hooks/register.tsx
- **If wrong:** Draw the running glyph in a small `Client` that reads `surface.isMotionReduced` (medium).

## A4 · accepted · low
- **Batch:** 2026-12-17-workflow-view
- **Task:** 2.4
- **Question:** A step's summary when the journal result has no `summary` field (the release gate returns `committed`, `sha`, `subject`, test strings): "the first string field" would be the sha alone.
- **Assumed:** Use `summary` when present, else join every top-level string field with ` · `. The headline search reads that text, so the gate's `2072 of 2073 passed` still shows.
- **Why:** The first field alone loses the headline for the most common last step of a phase.
- **Touches:** plugins/ue-workflows/hooks/run.ts
- **If wrong:** Take the first string field only (one line).

## A5 · accepted · low
- **Batch:** 2026-12-17-workflow-view
- **Task:** 2.4
- **Question:** The journal shows two `started` lines with the same call key (a retried QA agent whose first attempt never returned). Are they parallel voters or a retry?
- **Assumed:** Agents that share a journal key are one call: its `result` line finishes every agent started for that key. Agents with different keys that match one planned step are parallel voters, as section 4 says.
- **Why:** The fixture's first QA attempt has no result; counting it would leave the step running for ever.
- **Touches:** plugins/ue-workflows/hooks/run.ts, tests/replay.test.ts
- **If wrong:** Treat a same-key start as a voter (small).

## A6 · accepted · low
- **Batch:** 2026-12-17-workflow-view
- **Task:** 3.4
- **Question:** How does the bar read savvy-progress's `flow` "as an optional dependency", when a `dependencies` entry in plugin.json would make savvy-progress required?
- **Assumed:** The ue-workflows contract declares only the field it reads, `'savvy-progress': { flow: { isFinished: boolean } | null }`, and takes no dependency. The bar hides while `flow` is set and not finished; when the read fails or savvy-progress is absent, the bar shows.
- **Why:** The manifest has no optional-dependency form; `claude plugin validate --strict` accepts the declaration.
- **Touches:** plugins/ue-workflows/types/index.d.ts, hooks/register.tsx
- **If wrong:** List savvy-progress under `dependencies` and drop the local declaration (small, but it makes savvy-progress a required install).

## A7 · accepted · low
- **Batch:** 2026-12-17-workflow-view
- **Task:** 3.2
- **Question:** The section 7 mockup shows a step row as plan name plus the agent's own words (`build 3  traffic ctl`); the Step contract carries only one label.
- **Assumed:** A planned step shows its plan name, an unplanned step the agent's label after the phase prefix. The agent's full words are in the expanded detail's summary.
- **Why:** Keeps the contract as section 10 has it; the row stays short at 44 columns.
- **Touches:** plugins/ue-workflows/hooks/view.tsx
- **If wrong:** Add the agent's label to Step and draw it dim after the name (small).
