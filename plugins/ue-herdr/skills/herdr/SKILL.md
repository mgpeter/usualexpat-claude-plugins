---
name: herdr
description: "Operate the herdr terminal agent multiplexer: launch Claude agents in panes, read them, brief or message an agent already running in a pane, lay a herd out as an even grid in a new tab, and coordinate. Load this BEFORE running any `herdr` command so you don't have to re-derive the CLI. Pairs with the `ue-herdr:spin-up-herd` skill (planning and briefs). Works on macOS, Linux and Windows."
---

# Herdr operations

Herdr is a Rust terminal agent multiplexer (like tmux for AI agents). Each agent gets its own
real pane with its own `--cwd`; a coordinator can drive the others over a Unix socket. This skill
is the baked-in reference so you never need to re-read the docs.

**The helper script** is `scripts/herd.sh` in this skill's base directory (shown when the skill
loads). Below, `H` stands for its full path:

```bash
H="<this skill's base directory>/scripts/herd.sh"
```

## Platform notes

- **macOS / Linux:** call `herdr` directly from the `Bash` tool. New panes start in the user's
  login shell (zsh on macOS), so commands sent with `pane run` must be POSIX-shell safe.
- **Windows:** herdr needs a bash/MSYS console. The `Bash` tool runs Git Bash, so call `herdr`
  there. Never spawn `herdr` from a python subprocess (even via `bash -lc`): it throws
  `WinError 232 "pipe is being closed"`, which is why the helper is `herd.sh`, not a python
  script. Tell the *user* to run herdr from Git Bash, not the PowerShell pane (pwsh
  intermittently 232s too). New panes start in pwsh, so `pane run` commands must be pwsh-safe.

## Golden rules (read first)

1. **Drive herdr from bash.** On every OS, all herdr calls go through the `Bash` tool or `herd.sh`.
   - On Windows, mutating calls (`tab create`, `pane split`) also 232 *intermittently* even from bash - retry
     with a short backoff (`herd.sh`'s `h()` wrapper does this). Success = exit code 0; do NOT treat
     empty stdout as failure (split/run/rename return empty on success).
2. **A herd goes in its OWN tab.** Always create a new tab for a multi-agent herd (keeps the grid
   clean and navigable). If the user wants to reuse an existing tab, ask which one by label/id.
3. **Even grid layout.** When launching multiple agents, tile the panes into a near-square,
   balanced grid (equal widths; row counts balanced to within one). Use `scripts/herd.sh` - it does
   the math and the splits for you. Never leave agents as a lopsided stack.
4. **You cannot pass `--dangerously-skip-permissions` yourself** - the safety classifier blocks the
   assistant from spawning skip-permission agents. Either (a) launch without it and have the user
   approve the first prompt per pane (pick "allow for this project" to stop re-prompting), or
   (b) give the user the ready commands to run themselves with the flag for fully-unattended runs.
5. **Keep bootstrap prompts short.** Don't paste an 800-char brief into `pane run`/`agent start`
   (it can wedge the pipe). Write each brief to a file and launch with a one-liner:
   `claude "Read <brief-file> and carry out the task it describes."`

## The mechanical helper: `scripts/herd.sh` (bash)

Prefer this over hand-rolling splits. Run it with bash (Git Bash on Windows). It needs `python3`
(or `python`) for JSON parsing:

```bash
bash "$H" grid-plan 5              # preview the grid (cols + balanced row counts)
bash "$H" spinup herd.json         # new tab + even grid + launch each agent's brief
bash "$H" status w4:t3             # agent statuses in a tab
bash "$H" read <pane_id> 150       # read a pane
bash "$H" collect herd.json        # print the findings file
```

`spinup` creates a new tab (or reuses `reuse_tab_id`), builds an even grid of N panes (verified even:
N=4→2×2, N=5→3 cols with rows balanced [2,2,1]), renames each pane, and launches each agent with a
short "read your brief" bootstrap. Config schema is at the top of `herd.sh`. Minimal example:

```json
{
  "tab_label": "auth-investigation",
  "findings_file": "/Users/me/work/_auth/findings.md",
  "skip_permissions": false,
  "agents": [
    {"name": "api", "cwd": "/Users/me/repos/shop/api", "brief_file": "/Users/me/work/_auth/brief-api.md"},
    {"name": "web", "cwd": "/Users/me/repos/shop/web", "brief_file": "/Users/me/work/_auth/brief-web.md"}
  ]
}
```

On Windows, use Windows paths in the config (`D:/repos/...` for files, `D:\\repos\\...` for `cwd`).

## CLI cheat-sheet (herdr 0.9.x)

**The installed binary is the authority.** If a command below fails with a syntax error (exit 2),
run the group without a subcommand (`herdr agent`, `herdr pane`, `herdr tab`) and follow its
help; `herdr --skill` prints herdr's own up-to-date agent reference. Never run bare `herdr`
(it opens the TUI), and never probe a mutating command by leaving out its arguments. Server
errors come back as JSON on stderr with exit 1.

IDs are opaque: workspace `w1`, tab `w1:t1`, pane `w1:p1`. Read them from JSON responses, never
guess them. Inside a herdr pane, `$HERDR_WORKSPACE_ID`, `$HERDR_TAB_ID` and `$HERDR_PANE_ID` hold
the caller's own.

Session / layout:
- `herdr status` - client and server versions and health. `herdr workspace list` /
  `herdr tab list [--workspace <ws>]` / `herdr pane list [--workspace <ws>]` - inventory (JSON).
- `herdr tab create --workspace <ws> --label <t> [--cwd PATH] --no-focus` - **new tab**. Returns
  `result.tab.tab_id` + `result.root_pane.pane_id`. **Pass `--workspace`** or it may land in the
  wrong workspace. `herdr tab focus|rename|close <tab_id>`.
- `herdr pane split [<pane> | --current] --direction right|down [--ratio R] [--cwd PATH] --no-focus`
  - split. **`--ratio` is the fraction kept by the ORIGINAL (left/top) pane**; the new pane gets
  `(1-R)`. The new pane id is at `result.pane.pane_id` (herd.sh reads it there).
- `herdr pane layout --pane <p>` (or `--current`) - geometry (`rect{x,y,width,height}`) for evenness checks.
- `herdr pane rename <pane> <label>` · `herdr pane close <pane>` · `herdr pane focus --direction left|right|up|down`.

Agents (a target is a pane id or the agent's unique name):
- `herdr agent list` - all agents + `agent_status` (idle | working | blocked | done | unknown).
  `herdr agent get <target>` - one agent.
- `herdr agent read <target> [--source visible|recent|recent-unwrapped|detection] [--lines N]` -
  read output. `recent-unwrapped` is best for transcripts.
- `herdr agent prompt <target> "<text>" [--wait [--until <state>] --timeout MS]` - **type the
  text and submit it in one step.** This is how you brief, nudge or message a running agent.
  It refuses an agent that is `blocked` (`agent_blocked`) before sending anything: read the pane
  and ask the user. `--wait` blocks until the agent settles (idle/done/blocked), so leave it off
  for long tasks and poll instead. A timeout does not prove the prompt was lost: read the pane
  before re-sending. (`agent send` no longer exists, and there is no need to press Enter after.)
- `herdr agent send-keys <target> esc|ctrl+c|enter|...` - key presses to an agent's UI.
- `herdr agent wait <target> [--until <state>] [--timeout MS]` - block until a state (default:
  idle, done or blocked).
- `herdr agent start <name> --kind claude --pane <pane> [--timeout MS] [-- <claude args...>]` -
  start claude in an **existing** pane that sits at its shell prompt (it never creates panes).
  Returns once claude is detected and ready; `agent_not_ready` if it is blocked at startup.
  Names match `[a-z][a-z0-9_-]{0,31}` and must be unique.
- `herdr agent rename|focus <target>` · `herdr agent explain <target>` - why herdr classifies it as it does.

Panes (raw terminals; use these for shells, tests, servers):
- `herdr pane run <pane> <command>` - send `<command>`+Enter to the pane's shell (zsh on macOS,
  pwsh on Windows). Use this to start `claude` in a pre-built grid pane. Keep `<command>` short
  and free of `$`/backticks; macOS rejects a line longer than the terminal's input limit.
- `herdr pane send-text <pane> <text>` (no Enter) · `herdr pane send-keys <pane> enter|esc|ctrl+c`.
- `herdr pane read <pane> [--source ...] [--lines N]`.
- `herdr pane wait-output <pane> --match <text> | --regex <re> [--timeout MS]` - block until output appears.
  (The old top-level `herdr wait ...` commands are gone: use `agent wait` and `pane wait-output`.)

Socket API (if scripting raw, e.g. `herdr api ...`): `pane.split`, `pane.run`, `pane.read`,
`pane.send_text`, `pane.send_keys`, `events.subscribe {pane.agent_status_changed}`.

## Launching a Claude investigator/worker into a pane

Read-only bootstrap into a pane at its shell prompt (short prompt → agent reads its full brief
from a file). This is what `herd.sh spinup` does:
```bash
herdr pane run <pane> 'claude "Read /Users/me/work/_auth/brief-api.md and carry out the task it describes. This is read-only: do not modify code. Append findings to /Users/me/work/_auth/findings.md under a ## api heading."'
```
- Fully unattended (user runs it): add `--dangerously-skip-permissions` after `claude`.

One agent, started and briefed with readiness checks instead:
```bash
P=$(herdr pane split --current --direction right --cwd /Users/me/repos/shop/api --no-focus | jq -r .result.pane.pane_id)
herdr agent start api --kind claude --pane "$P"
herdr agent prompt api "Read /Users/me/work/_auth/brief-api.md and carry out the task it describes."
```

## Messaging an agent that is already running

No herd.sh or spin-up needed. Find it, check it is free, send:
```bash
herdr agent list                                  # find its pane / name and status
herdr agent read <pane> --source recent --lines 40   # confirm it sits at an empty prompt
herdr agent prompt <pane> "Read /path/to/brief.md and carry out the task it describes."
```
- Only prompt an agent that is `idle` or `done`. `working`: wait (`herdr agent wait <pane>`) or
  ask the user. `blocked`: it is showing an approval or question; show the user, don't answer it.
- Nudging a stalled/idle agent: `herdr agent prompt <pane> "Proceed and finish the task."`.
- Reclaiming a wedged claude pane: `herdr agent send-keys <pane> esc`, then `... ctrl+c ctrl+c`,
  or `herdr pane close <pane>` and recreate.

## Coordinator pattern

1. Spin up the herd (herd.sh) in a new tab; confirm each pane got its brief (`agent read`).
2. Poll `herdr agent list` (or `bash herd.sh status <t>`); a pane in `blocked` needs the user to
   approve a prompt - surface which one. Nudge any pane stuck `idle` right after reading its brief.
3. Have each agent append to ONE shared findings file (durable) AND read panes live.
4. When all `done`, dedup, cross-examine conflicts (`agent prompt` an agent with a rival's
   finding to challenge it), and write a single synthesis into the findings file.

## Gotchas
- `herdr tab create` without `--workspace` lands in a default (often the first) workspace.
- Client and server versions can differ after `herdr update`: check `herdr status` before relying on a new command.
- Agents launched in "manual mode" prompt on each read/Bash until the user picks "allow for project".
- `tab create` and `pane split` inherit the default pane shell (zsh on macOS, pwsh on Windows),
  which is why bootstrap commands must be safe in both.
