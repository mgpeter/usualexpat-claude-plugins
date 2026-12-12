# Spec Tasks

## Tasks

- [ ] 1. Script core: frontmatter, enum, `get`, `set`, `sync`, `check` and survey columns
  - [x] 1.1 Write tests in `tests/ue-specs/spec-status.test.sh` (assert helper, `mktemp -d` fixtures) for `set`: the seven values, case and separator variants, aliases, invalid values with exit 2 and the message, legal and illegal transitions, each guard, `--force` needing a note, date stamping, note clearing and `--keep-note`, `resume`, `--by`, unknown keys kept, CRLF kept, frontmatter created above the first heading
  - [x] 1.2 Write tests for `get`, `sync` (each rule, never writes `done`, leaves `planning`, `on-hold` and `superseded` alone), `check` (each finding, exit codes) and the survey's new columns
  - [x] 1.3 Move the script to `plugins/ue-specs/skills/spec-status/scripts/spec-status.sh` and add subcommand dispatch, keeping the bare `spec-status.sh [dir]` form as `survey`
  - [x] 1.4 Implement frontmatter read and write: flat keys, quoted `status_note`, empty keys omitted, unknown keys kept, CRLF preserved, temp file then `mv`
  - [x] 1.5 Implement value normalisation, `get` and `set` with the transition table, guards, date stamping, note rules, `resume`, `--by` and `--force`
  - [x] 1.6 Implement `sync` and `check`
  - [x] 1.7 Extend the survey with `status`, `drift`, `progress` (renamed from `state`) and `waiting_on`
  - [ ] 1.8 Verify all tests pass under bash 5 and macOS `/bin/bash` 3.2

- [x] 2. Migration and index tables
  - [x] 2.1 Write tests for `migrate`: the 15 cases in technical-spec section 6, dry run writes nothing, a second `--write` run reports everything as already migrated, exit 1 when anything is unmapped
  - [x] 2.2 Write tests for `index`: printed table, `--write` between markers, `--check` passing and failing, missing markers
  - [x] 2.3 Add a fixture copied from solar-system-operator's docs/specs (headers and tick lines only) and an end-to-end test: `migrate --write`, `sync --all`, then `check` reports nothing
  - [x] 2.4 Implement the legacy parser: head table, item split, date and approval items, notes, dependency hints (assumed: A1, A2)
  - [x] 2.5 Implement `migrate`: merge the spec.md and tasks.md lines, report conflicts and drift, dry-run output, `--write` (assumed: A2, A3)
  - [x] 2.6 Implement `index` with `--write` and `--check` (assumed: A4)
  - [x] 2.7 Verify all tests pass

- [x] 3. Wire every touchpoint to the script
  - [x] 3.1 Write a test that fails if any ue-specs command, skill or agent still writes a `> Status:` line or names the old script path, and that every script path they name exists
  - [x] 3.2 Check whether Claude Code substitutes `${CLAUDE_PLUGIN_ROOT}` in command files and pick the call form for commands (assumed: A5)
  - [x] 3.3 Add `skills/spec-status/SKILL.md`: the enum, the transition table, the subcommands and how external callers use it
  - [x] 3.4 Update `commands/create-spec.md` and `commands/execute-tasks.md` (templates, `set` and `sync` calls, the new first and final steps) (assumed: A5)
  - [x] 3.5 Update `skills/batch/SKILL.md` and `agents/batch-runner.md` (script path, survey columns, proposal order, brief line, verification and review transitions, runner report)
  - [x] 3.6 Update the ue-specs README, bump `plugin.json` to 2.0.0, and add CI steps for the script tests on ubuntu-latest and on macos-latest under `/bin/bash`
  - [x] 3.7 Migrate this repo's own spec folder with the script
  - [x] 3.8 Verify all tests pass, and `scripts/check.sh` and `claude plugin validate --strict` pass

- [x] 4. spec-watcher reads the enum (in `~/repos/usualexpat/spec-watcher`, its own commits and release)
  - [x] 4.1 Write xUnit tests for frontmatter parsing, blockquote fallback, CRLF, the new drift rules, editor writes, `--fail-on` tokens and JSON status values
  - [x] 4.2 Extend `SpecStatus` to the seven values plus `Unknown` and extend `NormaliseStatus` with the legacy head table (assumed: A7)
  - [x] 4.3 Read the frontmatter in `SpecParser`, keeping the all-ticked inference for legacy specs only (assumed: A7)
  - [x] 4.4 Update `DriftAnalyzer` rules
  - [x] 4.5 Change the status editor to a seven-value picker that writes frontmatter for migrated specs (assumed: A6, A10)
  - [x] 4.6 Update `--fail-on`, `BoardJson`, `MarkdownBoard` and the README (assumed: A8, A10)
  - [x] 4.7 Bump the version and note the changed JSON status values in the release notes (assumed: A8, A9)
  - [x] 4.8 Verify all tests pass (`dotnet test`)
