# Product Mission

## Pitch

usualexpat is a public Claude Code plugin marketplace that helps developers run longer pieces of work with Claude by providing a spec-driven workflow, ready-made subagents, herdr orchestration and a live view of running workflows.

## Users

### Primary Customers

- The owner: uses the plugins across several projects and sets the direction.
- Other Claude Code users: install one or more plugins from GitHub and need them to work without knowing the owner's setup.

### User Personas

**Solo developer with many projects**
- **Role:** Developer working on several repositories at once, with Claude Code sessions open in each
- **Context:** Hands whole features or batches of features to Claude and comes back later
- **Pain Points:** Losing track of what each spec's state is, not seeing how far a long run has got, repeating the same setup in each project
- **Goals:** Leave a batch running unattended, review the assumptions it made, keep specs and code in step

**Claude Code user trying a plugin**
- **Role:** Developer who found the marketplace on GitHub
- **Context:** Wants one plugin, perhaps only `ue-specs`
- **Pain Points:** Docs that assume the author's tools, updates that break existing files
- **Goals:** Install, run a first command and upgrade later without surprises

## The Problem

### Feature work loses its context

Requirements given in a chat are gone when the session ends, and the next session starts from the code alone.

**Our Solution:** `ue-specs` keeps product context in `docs/product/` and one dated folder per feature in `docs/specs/`.

### Unattended runs stop at every question

A batch that waits for answers cannot run overnight, and one that guesses silently cannot be trusted.

**Our Solution:** `/ue-specs:batch` assumes an answer, logs it with its risk and how to undo it, and asks for a review at the end.

### Status drifts away from the work

Free-text status lines disagree with the ticked tasks, so nobody knows which specs are finished.

**Our Solution:** Seven allowed status values, written by one script that checks them against the ticks.

### Long workflows are hard to follow

A dynamic workflow can run for most of a day, and a stalled or overrunning step is easy to miss.

**Our Solution:** `ue-workflows` shows the plan, progress, ETA and health of each run beside the chat.

## Differentiators

### State lives in the repository

Unlike plans kept in a chat or an external tracker, specs, assumptions and batch records are Markdown files under `docs/`. Any session, tool or person can read them, and a batch resumes from a new session.

### Autonomy with a record

Unlike agents that either ask or guess, a batch logs each question it answered itself. A switched assumption becomes a rework task in the same spec.

### Parts that work alone

Unlike a single all-in-one kit, each plugin installs and is versioned separately. `ue-workflows` follows any workflow and shows more when a `ue-specs` batch declares its plan.

## Key Features

### Core Features

- **Product planning:** `/ue-specs:plan-product` and `/ue-specs:analyze-product` write the mission, stack, roadmap and decisions that later sessions read.
- **Feature specs:** `/ue-specs:create-spec` turns an idea into a reviewed spec and a task list.
- **Task execution:** `/ue-specs:execute-tasks` implements a spec's tasks with tests first.
- **Batches:** `/ue-specs:batch` runs many specs unattended and collects the assumptions for review.
- **Spec status:** `/ue-specs:spec-status` surveys, changes, checks and migrates spec statuses.
- **Workflow view:** `ue-workflows` adds a side pane and a bar above the prompt with progress, ETA and health.

### Collaboration Features

- **Subagents:** `ue-agents` covers architecture, review, debugging, research, context, Terraform and testing.
- **Agent herds:** `ue-herdr` plans, launches and coordinates several Claude agents in herdr panes.
- **Cowork support:** each release has a zip that installs in Claude Desktop.
