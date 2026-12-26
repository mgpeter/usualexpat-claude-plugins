# Technical Stack

This repository ships Claude Code plugins. It has no application server, database, CSS or web hosting.

## Plugins

- Platform: Claude Code plugins and marketplace (`.claude-plugin/marketplace.json`)
- Commands, skills and agents: Markdown with YAML frontmatter
- Mod (`ue-workflows`): TypeScript and TSX hooks modules on the Claude Code mod API, with no npm dependencies
- Scripts shipped to users: Bash, compatible with macOS `/bin/bash` 3.2 and bash 5, and with BSD, GNU and mawk tools
- `ue-herdr` requirements: herdr 0.9 or later, `python3` for `herd.sh`

## Where each plugin runs

- `ue-specs`, `ue-agents`: Claude Code and Cowork
- `ue-herdr`: Claude Code in a terminal; installs in Cowork but does nothing there
- `ue-workflows`: Claude Code

## Tests

- `ue-workflows`: `claude plugin test`
- `ue-specs`: Bash test scripts in `tests/ue-specs/`
- `ue-agents`, `ue-herdr`: manifest validation only
- All plugins: `claude plugin validate --strict` and `scripts/check.sh`

## Build and release

- Repository: https://github.com/mgpeter/usualexpat-claude-plugins (public, MIT)
- CI: GitHub Actions on Ubuntu with Node 22, plus the spec status tests on macOS
- Repository tools: `jq`, `zip`, `gh`
- Packaging: `scripts/package.sh` builds `dist/<plugin>-<version>.zip`
- Versions: `plugin.json` only; CI fails when a plugin changes without a bump
- Release: a `<plugin>--v<version>` tag publishes a GitHub Release with the plugin's zip
- Distribution: Claude Code installs from the `main` branch; Cowork uses the marketplace or a release zip

## Related repositories

- `spec-watcher`: reads the spec status frontmatter that `ue-specs` writes
- `usualexpat-devkit`: the plugins' original home; still holds older copies used by its Windows installer
