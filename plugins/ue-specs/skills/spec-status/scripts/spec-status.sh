#!/usr/bin/env bash
# Summarise every spec under docs/specs/ as one tab-separated row.
#
# Usage: bash spec-status.sh [specs-dir]        (default: docs/specs)
#
# Columns:
#   spec        folder name (YYYY-MM-DD-name)
#   state       no-tasks | not-started | in-progress | done
#   tasks       parent tasks done/total            ("- [x] 1. ...")
#   subtasks    sub-tasks done/total               ("  - [x] 1.2 ...")
#   blocked     lines marked ⚠️ in tasks.md
#   parked      lines marked ⏸ in tasks.md (waiting on an assumption review)
#   open_asm    open assumptions in assumptions.md ("## A3 · open · high")
#   high_asm    of those, how many are high risk
#   last_change date of the last commit touching the folder (or "uncommitted")
set -euo pipefail

dir="${1:-docs/specs}"
[ -d "$dir" ] || { echo "no specs folder at $dir" >&2; exit 1; }

printf 'spec\tstate\ttasks\tsubtasks\tblocked\tparked\topen_asm\thigh_asm\tlast_change\n'

for spec in "$dir"/*/; do
  spec="${spec%/}"
  name="$(basename "$spec")"
  case "$name" in _*|.*) continue ;; esac

  tasks="$spec/tasks.md"
  if [ -f "$tasks" ]; then
    read -r pd pt sd st bl pk < <(awk '
      /^- \[[ xX]\] [0-9]+\./            { pt++; if ($0 ~ /^- \[[xX]\]/) pd++ }
      /^[ \t]+- \[[ xX]\] [0-9]+\.[0-9]+/ { st++; if ($0 ~ /\[[xX]\]/) sd++ }
      /⚠️/ { bl++ }
      /⏸/  { pk++ }
      END { printf "%d %d %d %d %d %d\n", pd, pt, sd, st, bl, pk }' "$tasks")
    if   [ "$pt" -eq 0 ];   then state="no-tasks"
    elif [ "$pd" -eq "$pt" ]; then state="done"
    elif [ "$pd" -gt 0 ] || [ "$sd" -gt 0 ]; then state="in-progress"
    else state="not-started"
    fi
  else
    pd=0 pt=0 sd=0 st=0 bl=0 pk=0 state="no-tasks"
  fi

  oa=0 ha=0
  if [ -f "$spec/assumptions.md" ]; then
    oa="$(grep -cE '^## A[0-9]+ · open' "$spec/assumptions.md" || true)"
    ha="$(grep -cE '^## A[0-9]+ · open · high' "$spec/assumptions.md" || true)"
  fi

  last="$(git log -1 --format=%cs -- "$spec" 2>/dev/null || true)"
  [ -n "$(git status --porcelain -- "$spec" 2>/dev/null || true)" ] && last="uncommitted"
  [ -n "$last" ] || last="uncommitted"

  printf '%s\t%s\t%s/%s\t%s/%s\t%s\t%s\t%s\t%s\t%s\n' \
    "$name" "$state" "$pd" "$pt" "$sd" "$st" "$bl" "$pk" "$oa" "$ha" "$last"
done
