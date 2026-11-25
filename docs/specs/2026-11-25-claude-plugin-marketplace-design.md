# Claude plugin marketplace and devbox registration

## Why

The Claude skills, agents and commands live in `usualexpat-devkit/configuration/claude/`,
and only the Windows installer knows how to place them. The Mac toolkit (devbox) has no
way to get them, and Cowork has no way at all. Moving them into a Claude Code plugin
marketplace gives one distribution path for the CLI, Claude Code on Desktop and Cowork,
on any OS.

## Goals

- A public GitHub repo, `mgpeter/usualexpat-claude-plugins`, that is a Claude Code
  marketplace named `usualexpat`.
- The devkit's Claude content grouped into plugins with a short `ue-` prefix.
- CI that validates the marketplace and builds one zip per plugin for Cowork upload;
  tagged releases attach the zip to a GitHub Release.
- A devbox onboard step that lets a person pick marketplaces, a branch for each, and
  the plugins to install, and registers them with the Claude Code CLI.

## Non-goals

- Global `CLAUDE.md`: plugins cannot carry it. It stays in the devkit.
- The herdr SessionStart hook: herdr installs its own (`herdr integration`).
- Removing the content from the devkit or switching its Windows installer to the
  marketplace. Follow-up, once this works.
- Writing `~/.claude/settings.json` from devbox. Registration goes through the
  `claude plugin` CLI only; `statusLine` stays the one key devbox writes.

## Anti-goals

- devbox naming this repo, `usualexpat` or any owner. The step is generic.
- devbox touching a marketplace or plugin it did not register (the official ones,
  anything added by hand).
- Removing a plugin or marketplace without a yes: removal deletes plugin data.

## Plugins

| Plugin | Contents | Notes |
|---|---|---|
| `ue-specs` | commands `plan-product`, `analyze-product`, `create-spec`, `execute-tasks`; agents `context-fetcher`, `test-runner` | Agent references inside the commands become `ue-specs:context-fetcher` / `ue-specs:test-runner`. |
| `ue-agents` | agents `architect`, `code-reviewer`, `debugger`, `research`, `context-manager`, `terraform-specialist`, `test-automator` | General-purpose subagents. |
| `ue-herdr` | skills `herdr`, `spin-up-herd` (+ `scripts/herd.sh`) | Rewritten to work on macOS and Windows. Needs herdr in a terminal, so it does nothing in Cowork. |

Commands run as `/<plugin>:<command>` and agents as `<plugin>:<agent>`. The `ue-` prefix
keeps those from colliding with other people's plugins (a plugin's name is its runtime
namespace, whatever marketplace it came from).

## Approaches considered

1. Copy items per file into `~/.claude/` from a devbox step. Keeps bare names, covers
   CLAUDE.md, but is Mac-only and duplicates the Windows installer.
2. **Plugin marketplace (chosen).** One mechanism for CLI, Desktop and Cowork; updates
   through Claude Code. Costs: namespaced names, no CLAUDE.md.
3. Copy the kit as one `skills-dir` plugin. Same costs as 2 without the distribution.

## Marketplace repo

```
.claude-plugin/marketplace.json     name "usualexpat", relative sources ./plugins/<name>
plugins/<name>/.claude-plugin/plugin.json
plugins/<name>/{commands,agents,skills}/
scripts/package.sh                  zips one or all plugins into dist/
scripts/check.sh                    layout checks; fails when a plugin changed without a version bump
.github/workflows/ci.yml            push + PR: validate, checks, build zips as artifacts
.github/workflows/release.yml       tag <plugin>--v<version>: release with that zip
```

- `version` lives in `plugin.json` only (not the marketplace entry), so Claude Code
  sees an update exactly when it is bumped. CI enforces the bump.
- No plugin may have a top-level `bin/` (Cowork refuses the install).
- Zip layout: the plugin folder's contents at the zip root, `.claude-plugin/plugin.json`
  included. Name: `<plugin>-<version>.zip`.
- Tags follow `claude plugin tag`: `<plugin>--v<version>`. The release job checks the
  tag's version matches `plugin.json`.

## devbox step: `claude-plugins`

Onboard-only (identity-dependent), plus doctor and uninstall. Requires `claude-cli`.

Config (four places each, as the toolkit requires):

- `DEVBOX_CLAUDE_MARKETPLACES`: array of `<source>#<branch>`, where source is
  `owner/repo` or a git URL. Empty by default.
- `DEVBOX_CLAUDE_PLUGINS`: array of `<plugin>@<marketplace>`. Empty by default.

Onboard flow:

1. Candidates: clones under `$REPOS_ROOT` (known in `repos.conf`) that contain
   `.claude-plugin/marketplace.json`, plus the marketplaces already in config. A
   person may type another `owner/repo`. Picker ticks the configured ones.
2. For each picked marketplace, a branch picker from `git ls-remote --heads`
   (default: current config, else the remote's default branch).
3. Register with `claude plugin marketplace add <ssh-url>#<branch> --scope user`.
   The SSH URL reuses the GitHub key devbox already set up, so private repos work.
   A changed branch is remove + add + reinstall of the recorded plugins, after a yes.
4. Plugin picker per marketplace, from its `marketplace.json`; install with
   `claude plugin install <p>@<m> --scope user`. Unticked and previously recorded:
   uninstall on a yes (default no).
5. A marketplace unticked that devbox registered: remove on a yes (default no).

State is read from `claude plugin marketplace list --json` and
`claude plugin list --json`; devbox keeps no shadow copy. Doctor compares them with
config and is read-only.

## Claude Code on Desktop and Cowork

- Desktop's Code tab reads the same `~/.claude/settings.json` as the CLI; a user-scope
  registration should cover both. Not documented outright: verify on a machine.
- Cowork syncs plugins from the claude.ai account. Upload the release zip
  (Customize > Plugins > Add > Upload plugin), or add the GitHub repo as a marketplace
  there (no branch pinning in Cowork).

## Left to the builder

- Wording of prompts and README sections.
- Test shim for `claude` in devbox's harness (stateful JSON files).
- Exact rewrite of the herdr skills, keeping their content and rules.
