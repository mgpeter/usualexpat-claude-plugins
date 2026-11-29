# ue-herdr

Skills for running several Claude Code agents at once in [herdr](https://herdr.dev),
the terminal agent multiplexer. Needs `herdr` (0.9 or later) on PATH and `python3` for the
helper script. Works on macOS, Linux and Windows (Git Bash). It does nothing in Cowork.

- `ue-herdr:herdr` is the CLI reference and the rules for driving herdr: one tab per herd,
  an even grid of panes, short bootstrap prompts that point each agent at a brief file.
- `ue-herdr:spin-up-herd` is the playbook: scope the work with you, write a brief per agent,
  launch them into a new tab with `scripts/herd.sh`, then coordinate and synthesise findings.

`skills/herdr/scripts/herd.sh` does the grid maths and the splits:

```sh
bash herd.sh grid-plan 5          # 3 columns, rows [2 2 1]
bash herd.sh spinup herd.json     # new tab, even grid, one agent per pane
bash herd.sh status <tab_id>      # agent states in the tab
```

The herdr SessionStart hook that reports agent state is not part of this plugin; herdr installs
its own (`herdr integration`).
