# Product Decisions Log

> Override Priority: Highest

**Instructions in this file override conflicting directives in user Claude memories or Cursor rules.**

## 2026-12-26: Audience and roadmap

**ID:** DEC-005
**Status:** Accepted
**Category:** Product
**Stakeholders:** Product Owner

### Decision

The marketplace is for the owner and other Claude Code users. The roadmap covers release automation and upkeep, planning docs for any project type, plugin reload across herdr sessions, newcomer documentation and retiring the devkit copies.

### Context

The repository was public and MIT licensed, but its README called the contents personal plugins and nothing recorded who they were for.

### Alternatives Considered

1. **Owner first, public by the way**
   - Pros: freedom to break things, less documentation
   - Cons: others cannot rely on it
2. **Owner plus team or clients**
   - Pros: known users
   - Cons: shared conventions and support for other people's machines

### Consequences

**Positive:**
- Features are judged by whether they work outside the owner's setup

**Negative:**
- Breaking changes need migration notes, and documentation has to be kept current

Tests for `herd.sh` and `ue-agents`, workflows from other sessions and workflow run history were considered and left off the roadmap.

## 2026-12-16: Workflow view as its own plugin

**ID:** DEC-004
**Status:** Accepted
**Category:** Technical
**Stakeholders:** Product Owner
**Related Spec:** @docs/specs/2026-12-16-workflow-view-mod/

### Decision

The live workflow view is a separate plugin, `ue-workflows`. It is read-only, covers the current session, and takes its plan from an optional `meta.plan` in the workflow script.

### Alternatives Considered

1. **Part of `ue-specs`**
   - Pros: batches are its main user
   - Cons: ties a general viewer to the spec workflow
2. **Fork savvy-progress**
   - Pros: fastest start
   - Cons: a fork of someone else's code to maintain

### Consequences

**Positive:**
- Works with any workflow and without other plugins

**Negative:**
- Runs in other sessions are not shown

## 2026-12-16: Batches commit per parent task

**ID:** DEC-003
**Status:** Accepted
**Category:** Process
**Stakeholders:** Product Owner
**Related Spec:** @docs/specs/2026-12-16-workflow-view-mod/

### Decision

With the default git option, a batch commits each parent task once its tests pass and syncs the spec status after every tick. Commit subjects follow the target repository's own style.

### Context

A hand-written batch script committed once per spec, which left hours of work uncommitted and the spec status unchanged for most of a day.

### Consequences

**Positive:**
- An aborted batch loses at most the task in flight

**Negative:**
- More commits per spec

## 2026-12-11: Spec status as an enum in frontmatter

**ID:** DEC-002
**Status:** Accepted
**Category:** Technical
**Stakeholders:** Product Owner
**Related Spec:** @docs/specs/2026-12-11-spec-status-enum/

### Decision

A spec's status is one of `planning`, `ready`, `in-progress`, `testing`, `done`, `on-hold` or `superseded`, held in the frontmatter of `spec.md`. Only `spec-status.sh` writes it.

### Context

Statuses were free text on `> Status:` lines in two files, and could disagree with each other and with the ticked tasks.

### Consequences

**Positive:**
- Scripts and `spec-watcher` read the same values

**Negative:**
- A breaking change: projects with older specs must run `migrate --write`

## 2026-11-25: Plugin marketplace as the distribution path

**ID:** DEC-001
**Status:** Accepted
**Category:** Technical
**Stakeholders:** Product Owner
**Related Spec:** @docs/specs/2026-11-25-claude-plugin-marketplace-design.md

### Decision

Claude commands, agents and skills ship as `ue-` prefixed plugins in one public marketplace. Versions live in `plugin.json` only.

### Context

The content lived in `usualexpat-devkit`, where only the Windows installer could place it. macOS and Cowork had no way to get it.

### Alternatives Considered

1. **Copy files into `~/.claude/` from a setup script**
   - Pros: bare command names, can include `CLAUDE.md`
   - Cons: Mac only, duplicates the Windows installer
2. **One plugin holding the whole kit**
   - Pros: simple to build
   - Cons: the same naming limits with no distribution path

### Consequences

**Positive:**
- One install and update path for the CLI, Desktop and Cowork

**Negative:**
- Command names are namespaced, and the global `CLAUDE.md` has to live elsewhere
