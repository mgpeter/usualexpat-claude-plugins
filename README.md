# usualexpat Claude plugins

A Claude Code plugin marketplace named `usualexpat`, with my personal plugins.

| Plugin | What it gives you | Works in |
|---|---|---|
| [`ue-specs`](plugins/ue-specs) | `/ue-specs:plan-product`, `/ue-specs:analyze-product`, `/ue-specs:create-spec`, `/ue-specs:execute-tasks`, `/ue-specs:batch`, and the agents they use | Claude Code, Cowork |
| [`ue-agents`](plugins/ue-agents) | Subagents: `architect`, `code-reviewer`, `debugger`, `research`, `context-manager`, `terraform-specialist`, `test-automator` | Claude Code, Cowork |
| [`ue-herdr`](plugins/ue-herdr) | Skills for driving [herdr](https://herdr.dev): `herdr`, `spin-up-herd` | Claude Code (needs herdr in a terminal) |
| [`ue-workflows`](plugins/ue-workflows) | A mod: a live pane and a bar above the prompt for the dynamic workflows of the session, `/workflow-info` | Claude Code |

Every command, skill and agent is namespaced by its plugin: `/ue-specs:create-spec`,
`ue-agents:architect`.

## Install

### Claude Code (CLI, and Claude Code on Desktop)

```sh
claude plugin marketplace add mgpeter/usualexpat-claude-plugins
claude plugin install ue-specs@usualexpat
claude plugin install ue-agents@usualexpat
claude plugin install ue-herdr@usualexpat
claude plugin install ue-workflows@usualexpat
```

Pin a branch with `#`: `claude plugin marketplace add mgpeter/usualexpat-claude-plugins#my-branch`.
To switch an existing install to another branch, remove the marketplace and add it again
(removing it uninstalls its plugins, so install them again afterwards).

Inside Claude Code the same works with `/plugin marketplace add ...` and `/plugin install ...`.
Claude Code on Desktop reads the same user settings, so plugins installed from the CLI show up
there too.

On a Mac set up with the devbox toolkit, the `claude-plugins` onboard step does all of this:
it offers this repo once it is cloned under your repos folder, asks for a branch, and installs
the plugins you tick.

### Cowork (Claude Desktop)

Either add this repo as a marketplace (Customize > Plugins > Add > Add marketplace, then the
repo URL), or upload a zip: take `<plugin>-<version>.zip` from the
[Releases](https://github.com/mgpeter/usualexpat-claude-plugins/releases) page and use
Customize > Plugins > Add > Upload plugin. `ue-herdr` installs in Cowork but does nothing there.

## Layout

```
.claude-plugin/marketplace.json   the marketplace; every plugin is ./plugins/<name>
plugins/<name>/.claude-plugin/plugin.json
plugins/<name>/{commands,agents,skills}/
scripts/check.sh                  layout and version-bump checks
scripts/package.sh                builds dist/<plugin>-<version>.zip
docs/product/                     mission, tech stack, roadmap and decisions
docs/specs/                       design notes and feature specs
```

## Making a change

1. Edit the plugin, then bump `version` in its `plugin.json`. CI fails when a plugin changes
   without a bump, because Claude Code only offers an update when the version changes.
   Versions live in `plugin.json` only, never in `marketplace.json`.
2. Check locally:

   ```sh
   claude plugin validate . --strict
   for d in plugins/*/; do claude plugin validate "$d" --strict; done
   claude plugin test plugins/ue-workflows
   bash tests/ue-specs/spec-status.test.sh && bash tests/ue-specs/batch-docs.test.sh
   scripts/check.sh origin/main
   ```

3. Push. CI validates everything and attaches one zip per plugin to the run as an artifact.

### Releasing a plugin for Cowork

```sh
claude plugin tag plugins/ue-specs     # creates ue-specs--v<version>
git push origin ue-specs--v1.0.0
```

The Release workflow checks the tag matches `plugin.json`, validates, and publishes a GitHub
Release with `ue-specs-1.0.0.zip` attached.

### Adding a plugin

Create `plugins/<name>/` with a `.claude-plugin/plugin.json` (name, version, description) and
a `README.md`, add an entry to `.claude-plugin/marketplace.json` with `"source": "./plugins/<name>"`,
and add its upload step to `.github/workflows/ci.yml`. Use the `ue-` prefix: the plugin name
is the namespace every command and agent runs under, so a generic name would clash with other
people's plugins. No top-level `bin/` folder: Cowork refuses plugins that have one.
