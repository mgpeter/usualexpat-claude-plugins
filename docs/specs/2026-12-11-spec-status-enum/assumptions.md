# Assumptions

## A1 · open · low
- **Batch:** 2026-12-12-spec-status-enum
- **Task:** 2.4
- **Question:** How should the parser treat text outside the parenthesis, and an item that starts with a date followed by a comma? Real values: `Implemented (2026-12-11), QA fixes 2026-12-12` and `Complete (2026-12-09, with the QA follow-ups below)`.
- **Assumed:** Text after the closing parenthesis (leading `,` `;` and spaces stripped) is split on `;` into more items. An item of the form `<date>, <text>` splits into the bare date and `<text>`.
- **Why:** Section 6 only defines the parenthesis split on `;`; without this the first value loses "QA fixes 2026-12-12" and the second keeps a date inside the note instead of in `completed`.
- **Touches:** plugins/ue-specs/skills/spec-status/scripts/spec-status.sh, tests/ue-specs/spec-status.test.sh
- **If wrong:** Drop the two extra rules in the legacy awk parser and their two tests (small).

## A2 · open · low
- **Batch:** 2026-12-12-spec-status-enum
- **Task:** 2.4, 2.5
- **Question:** What happens to a date item that cannot be used: a bare date for a status with no date key (`planning`, `testing`, `on-hold`, `superseded`), a date whose key is already filled with a different date, or a key that does not fit the final status (for example `completed` when spec.md says `Ready` and tasks.md says `Complete (2026-12-10)`)?
- **Assumed:** Its original text goes into `status_note`, so no information is lost. A date item that repeats a value already set is dropped. A bare date in tasks.md is read against tasks.md's own head status. `approved` fits every status but `planning`, `started` fits `in-progress` and later, `completed` fits `done` only.
- **Why:** The spec's user story says migration "loses no information"; writing `completed` on a `ready` spec would contradict the frontmatter rules in section 2.
- **Touches:** plugins/ue-specs/skills/spec-status/scripts/spec-status.sh, tests/ue-specs/spec-status.test.sh
- **If wrong:** Drop such items instead of noting them: one branch in `migrate_one` (small).

## A3 · open · low
- **Batch:** 2026-12-12-spec-status-enum
- **Task:** 2.5
- **Question:** What does `migrate` do with a spec that has no status line anywhere, with a spec whose only line is in tasks.md, and with entries in the specs folder that are not spec folders?
- **Assumed:** No frontmatter status and no `> Status:` line in either file counts as unmapped ("no status line"), so the run exits 1 and the owner sets it with `set`. When only tasks.md has a line, its head decides. Loose files (such as `2026-11-25-claude-plugin-marketplace-design.md` in this repo) and folders without a spec.md are skipped by `migrate` and `index`; `check` and `survey` already only look at folders.
- **Why:** Every spec should leave migration with a status, and the exit code is the visible signal. The loose design note is not a spec.
- **Touches:** plugins/ue-specs/skills/spec-status/scripts/spec-status.sh, tests/ue-specs/spec-status.test.sh
- **If wrong:** Count a status-less spec as skipped instead of unmapped: one counter and one test (small).

## A4 · open · low
- **Batch:** 2026-12-12-spec-status-enum
- **Task:** 2.6
- **Question:** Section 7 leaves some index details open: links when the table is only printed, the cells for a spec without a frontmatter status or without tasks.md, and `|` inside a title or note.
- **Assumed:** A printed table links relative to the current directory. A spec without a frontmatter status shows `legacy`, `none` or `invalid` as the survey does. A spec without tasks.md shows `-` in the Tasks column. `|` in a title or note is escaped as `\|`.
- **Why:** Matches the survey's vocabulary and keeps the table valid Markdown.
- **Touches:** plugins/ue-specs/skills/spec-status/scripts/spec-status.sh, tests/ue-specs/spec-status.test.sh
- **If wrong:** Change the cell values in `index_table` (small).

## A5 · open · low
- **Batch:** 2026-12-12-spec-status-enum
- **Task:** 3.2, 3.4
- **Question:** Does Claude Code substitute `${CLAUDE_PLUGIN_ROOT}` in plugin command files, so commands can call the script directly?
- **Assumed:** Yes. The plugins reference (https://code.claude.com/docs/en/plugins-reference) says `${...}` references in "skill, command, and agent content" are substituted inline when the content loads, and that the variables are not in the Bash tool's environment. Commands therefore write the path as `${CLAUDE_PLUGIN_ROOT}/skills/spec-status/scripts/spec-status.sh` in their Markdown body. Skills keep `$BASE/../spec-status/scripts/spec-status.sh` as the technical spec says. Checked against the docs only, not by loading the plugin in a live session.
- **Why:** Section 4 picks the direct call when substitution works; it is documented.
- **Touches:** plugins/ue-specs/commands/create-spec.md, plugins/ue-specs/commands/execute-tasks.md
- **If wrong:** Replace the script calls in the two commands with "invoke the `ue-specs:spec-status` skill with `set <spec> ...`" (small).
