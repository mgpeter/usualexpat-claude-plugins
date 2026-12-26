# Product Roadmap

Sizes (`S`, `M`, `L`) compare items with each other. They are not calendar estimates.

## Phase 0: Already Completed

- [x] Plugin marketplace - `ue-specs`, `ue-agents` and `ue-herdr` moved out of the devkit into one public repository
- [x] CI and releases - strict validation, version-bump check, zips per plugin and tagged GitHub Releases
- [x] Product and spec commands - plan, analyse, create a spec and execute its tasks
- [x] Unattended batches - a queue of specs, logged assumptions, a review step and resume
- [x] Spec status - seven values in frontmatter, one validating script, and a migrator for older specs (`ue-specs` 2.0.0)
- [x] Batch workflow guide - commit per parent task, sync after every tick, declared plan (`ue-specs` 2.1.0)
- [x] Herdr skills - CLI reference updated for herdr 0.9, and the herd playbook
- [x] Workflow view - pane, bar, ETA, health checks and alerts (`ue-workflows` 0.1.1)

## Phase 1: Release and upkeep

**Goal:** Make a release one step, and let CI catch what is now noticed by hand.
**Success Criteria:** A plugin goes from a finished branch to an updated local install with one command, and no plugin on `main` has an untagged version.

### Features

- [ ] Release `ue-herdr` 1.0.1 - the version was bumped for herdr 0.9 but never tagged, so its Cowork zip is still 1.0.0 `S`
- [ ] GitHub Actions update - move `checkout`, `setup-node` and `upload-artifact` off v4, which runs on the deprecated Node 20 `S`
- [ ] Spec status check in CI - run `spec-status.sh check` on this repository's own specs `S`
- [ ] One-step release - pull request, CI, rebase-merge, tag, release and local update in one command, with a warning for bumped but untagged plugins `M`

### Dependencies

- The one-step release needs an authenticated `gh` and rights to push tags

## Phase 2: Fit more projects and people

**Goal:** Make the plugins work well outside the owner's own setup.
**Success Criteria:** `/ue-specs:analyze-product` documents a game, a CLI and a plugin repository without asking for web-only details, and a new user can go from install to a first spec using the README alone.

### Features

- [ ] Planning docs for any project type - replace the fixed web-app fields in `plan-product` (CSS framework, fonts provider, database hosting) with fields that suit the detected project `M`
- [ ] Reload plugins across herdr sessions - run `/reload-plugins` in every idle Claude pane, skip busy panes and unsent text, and report each result `M`
- [ ] Newcomer documentation - a first-run walkthrough, the interfaces that stay stable, and upgrade notes for each major version `M`

### Dependencies

- The herdr reload needs herdr 0.9 or later

## Phase 3: One source for the Claude content

**Goal:** Keep each command, agent and skill in one repository.
**Success Criteria:** `usualexpat-devkit` holds no copy of anything this marketplace ships, and its Windows installer sets the plugins up from here.

### Features

- [ ] Compare the devkit copies - confirm nothing useful exists only in the devkit's commands, agents and skills `S`
- [ ] Windows installer - register this marketplace and install its plugins from `usualexpat-devkit` `M`
- [ ] Remove the devkit copies - delete the superseded files, keeping the global `CLAUDE.md`, which plugins cannot carry `S`

### Dependencies

- Changes are made in `usualexpat-devkit`, and need a Windows machine to test
