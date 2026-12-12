# Assumptions

## A1 · accepted · low
- **Batch:** 2026-12-12-spec-status-enum
- **Task:** 2.4
- **Question:** How should the parser treat text outside the parenthesis, and an item that starts with a date followed by a comma? Real values: `Implemented (2026-12-11), QA fixes 2026-12-12` and `Complete (2026-12-09, with the QA follow-ups below)`.
- **Assumed:** Text after the closing parenthesis (leading `,` `;` and spaces stripped) is split on `;` into more items. An item of the form `<date>, <text>` splits into the bare date and `<text>`.
- **Why:** Section 6 only defines the parenthesis split on `;`; without this the first value loses "QA fixes 2026-12-12" and the second keeps a date inside the note instead of in `completed`.
- **Touches:** plugins/ue-specs/skills/spec-status/scripts/spec-status.sh, tests/ue-specs/spec-status.test.sh
- **If wrong:** Drop the two extra rules in the legacy awk parser and their two tests (small).

## A2 · accepted · low
- **Batch:** 2026-12-12-spec-status-enum
- **Task:** 2.4, 2.5
- **Question:** What happens to a date item that cannot be used: a bare date for a status with no date key (`planning`, `testing`, `on-hold`, `superseded`), a date whose key is already filled with a different date, or a key that does not fit the final status (for example `completed` when spec.md says `Ready` and tasks.md says `Complete (2026-12-10)`)?
- **Assumed:** Its original text goes into `status_note`, so no information is lost. A date item that repeats a value already set is dropped. A bare date in tasks.md is read against tasks.md's own head status. `approved` fits every status but `planning`, `started` fits `in-progress` and later, `completed` fits `done` only.
- **Why:** The spec's user story says migration "loses no information"; writing `completed` on a `ready` spec would contradict the frontmatter rules in section 2.
- **Touches:** plugins/ue-specs/skills/spec-status/scripts/spec-status.sh, tests/ue-specs/spec-status.test.sh
- **If wrong:** Drop such items instead of noting them: one branch in `migrate_one` (small).

## A3 · accepted · low
- **Batch:** 2026-12-12-spec-status-enum
- **Task:** 2.5
- **Question:** What does `migrate` do with a spec that has no status line anywhere, with a spec whose only line is in tasks.md, and with entries in the specs folder that are not spec folders?
- **Assumed:** No frontmatter status and no `> Status:` line in either file counts as unmapped ("no status line"), so the run exits 1 and the owner sets it with `set`. When only tasks.md has a line, its head decides. Loose files (such as `2026-11-25-claude-plugin-marketplace-design.md` in this repo) and folders without a spec.md are skipped by `migrate` and `index`; `check` and `survey` already only look at folders.
- **Why:** Every spec should leave migration with a status, and the exit code is the visible signal. The loose design note is not a spec.
- **Touches:** plugins/ue-specs/skills/spec-status/scripts/spec-status.sh, tests/ue-specs/spec-status.test.sh
- **If wrong:** Count a status-less spec as skipped instead of unmapped: one counter and one test (small).

## A4 · accepted · low
- **Batch:** 2026-12-12-spec-status-enum
- **Task:** 2.6
- **Question:** Section 7 leaves some index details open: links when the table is only printed, the cells for a spec without a frontmatter status or without tasks.md, and `|` inside a title or note.
- **Assumed:** A printed table links relative to the current directory. A spec without a frontmatter status shows `legacy`, `none` or `invalid` as the survey does. A spec without tasks.md shows `-` in the Tasks column. `|` in a title or note is escaped as `\|`.
- **Why:** Matches the survey's vocabulary and keeps the table valid Markdown.
- **Touches:** plugins/ue-specs/skills/spec-status/scripts/spec-status.sh, tests/ue-specs/spec-status.test.sh
- **If wrong:** Change the cell values in `index_table` (small).

## A5 · accepted · low
- **Batch:** 2026-12-12-spec-status-enum
- **Task:** 3.2, 3.4
- **Question:** Does Claude Code substitute `${CLAUDE_PLUGIN_ROOT}` in plugin command files, so commands can call the script directly?
- **Assumed:** Yes. The plugins reference (https://code.claude.com/docs/en/plugins-reference) says `${...}` references in "skill, command, and agent content" are substituted inline when the content loads, and that the variables are not in the Bash tool's environment. Commands therefore write the path as `${CLAUDE_PLUGIN_ROOT}/skills/spec-status/scripts/spec-status.sh` in their Markdown body. Skills keep `$BASE/../spec-status/scripts/spec-status.sh` as the technical spec says. Checked against the docs only, not by loading the plugin in a live session.
- **Why:** Section 4 picks the direct call when substitution works; it is documented.
- **Touches:** plugins/ue-specs/commands/create-spec.md, plugins/ue-specs/commands/execute-tasks.md
- **If wrong:** Replace the script calls in the two commands with "invoke the `ue-specs:spec-status` skill with `set <spec> ...`" (small).

## A6 · accepted · medium
- **Batch:** 2026-12-12-spec-status-enum
- **Task:** 4.5
- **Question:** Section 8 says the spec-watcher editor writes `status` and `status_updated` and clears `status_note`. Should it also stamp the lifecycle dates (`approved`, `started`, `completed`, `held_from`) the way `spec-status.sh set --force` does?
- **Assumed:** Yes. The editor mirrors the script's `write_status`: `approved` on entering `ready`, `started` on entering `in-progress` when absent and `completed` removed, `completed` on `done`, `held_from` on entering `on-hold`, `held_from` removed on leaving it. Picking the current value writes nothing. Transitions are not enforced.
- **Why:** Section 8 calls the editor "the `--force` case", and the script's `--force` stamps these dates. Without them a spec set to `done` in spec-watcher would have no `completed`, and a reopened one would keep a stale `completed`, against the rules in section 2.
- **Touches:** SpecWatcher.CLI/SpecEditor.cs, SpecWatcher.Tests/FrontmatterEditorTests.cs (spec-watcher repo)
- **If wrong:** Drop the date branch in `SpecEditor.SetFrontmatterStatus` and its tests (small).

## A7 · accepted · low
- **Batch:** 2026-12-12-spec-status-enum
- **Task:** 4.2, 4.3
- **Question:** How strict should spec-watcher be when reading statuses: the legacy `> Status:` line, and a frontmatter value outside the enum?
- **Assumed:** Legacy lines map through the section 6 head table first (head = text before the first `(` or `;`), then fall back to spec-watcher's old prefix rules (`complete`, `done`, `shipped`, `in progress`, `wip`, `started`, `planning`, `planned`, `proposed`, `draft`) so values it read before still read the same. A frontmatter `status` must be one of the seven lowercase values (quotes and surrounding spaces stripped, as `fm_get` does); anything else reads as `Unknown`, and the board shows the raw value instead of `status_note` so the bad value is visible. A spec with frontmatter but no `status` key falls back to the blockquote line.
- **Why:** The brief asks `NormaliseStatus` to mirror the head table; the prefix fallback keeps the viewer from regressing on legacy specs the script would call unmapped. Strict frontmatter matching agrees with `check`, which reports any other value as invalid.
- **Touches:** SpecWatcher.CLI/SpecParser.cs, SpecWatcher.Tests/SpecParserStatusTests.cs (spec-watcher repo)
- **If wrong:** Remove the prefix fallback in `NormaliseStatus`, or loosen `ParseEnumValue` (small).

## A8 · accepted · medium
- **Batch:** 2026-12-12-spec-status-enum
- **Task:** 4.6, 4.7
- **Question:** The README documents the `--format json` schema as stable and additive-only. How should the breaking status change show up in the JSON and the version?
- **Assumed:** `schemaVersion` goes from 1 to 2. `status` uses the seven kebab values plus `unknown` (`complete` becomes `done`). `summary` becomes `planning, ready, inProgress, testing, done, onHold, superseded, unknown` (the `complete` field is gone). The project version goes from 1.2.0 to 2.0.0, and the JSON `version` field now comes from the assembly version instead of the stale `1.0.0` constant. Markdown output uses the kebab values too.
- **Why:** Section 8 says to bump the major version when the JSON shape is documented as stable, which it is; a schema consumer can branch on `schemaVersion`.
- **Touches:** SpecWatcher.CLI/BoardJson.cs, SpecWatcher.CLI/MarkdownBoard.cs, SpecWatcher.CLI/SpecWatcher.Console.csproj, README.md, CHANGELOG.md (spec-watcher repo)
- **If wrong:** Keep `schemaVersion: 1` and add `complete` back to `summary` as an alias of `done`, then release as 1.3.0 (small).

## A9 · accepted · low
- **Batch:** 2026-12-12-spec-status-enum
- **Task:** 4.7
- **Question:** spec-watcher has no CHANGELOG or release-notes file: the release workflow uses GitHub's generated release notes. Where do the notes on the changed JSON values go?
- **Assumed:** A new `CHANGELOG.md` at the spec-watcher repo root, with a 2.0.0 entry. The release workflow is unchanged, so whoever cuts the release copies the entry into the GitHub release body (or switches the workflow to `body_path` later).
- **Why:** Keeps the note in the repo next to the version bump without changing how releases are published.
- **Touches:** CHANGELOG.md (spec-watcher repo)
- **If wrong:** Move the text into the GitHub release body or `docs/`, and delete CHANGELOG.md (small).

## A10 · accepted · low
- **Batch:** 2026-12-12-spec-status-enum
- **Task:** 4.5, 4.6
- **Question:** How should the TUI show and offer the seven values?
- **Assumed:** Labels and glyphs: `◐ Planning`, `◇ Ready`, `● In progress`, `◑ Testing`, `✔ Done`, `◌ On hold`, `✕ Superseded`, coloured with the existing theme slots (Ready uses Accent, Testing Highlight, On hold Muted, Superseded Faint). The picker for a migrated spec lists the kebab values in enum order and opens on the current one. The legacy picker keeps Planning, In progress and Complete, and still offers the current value as a keep-as-is entry when it maps to none of those three (for example `Ready for implementation`). The list footer shows the five lifecycle counts, and on-hold and superseded only when non-zero.
- **Why:** Reuses the theme slots so no theme needs new colours, and the picker shows exactly what gets written to the frontmatter.
- **Touches:** SpecWatcher.CLI/WatchCommand.cs (spec-watcher repo)
- **If wrong:** Change the label, glyph and colour switches in WatchCommand (small).
