#!/usr/bin/env bash
# Read and write the status of ue-specs specs. A spec's status lives in the YAML frontmatter
# of its spec.md, and this script is the only thing that should write it:
#
#   ---
#   status: in-progress
#   status_note: "QA pass on the docking HUD still to run"
#   status_updated: 2026-12-11
#   ---
#
# Usage:
#   spec-status.sh [survey] [dir]               one tab-separated row per spec
#   spec-status.sh get <spec> [key]             print the status, or one frontmatter key
#   spec-status.sh set <spec> <status> [--note "..."] [--keep-note] [--by <folder>] [--force]
#   spec-status.sh set <spec> resume            leave on-hold for the status it was paused from
#   spec-status.sh sync <spec> | --all [dir]    move statuses to match the ticks in tasks.md
#   spec-status.sh check [dir]                  report missing, invalid and drifted statuses
#
# <spec> is a spec folder path, a folder name under the specs dir, or a unique part of one.
# [dir] and the specs dir default to docs/specs, or $SPEC_STATUS_DIR when set.
#
# Statuses: planning, ready, in-progress, testing, done, on-hold, superseded.
# Legal moves (anything else needs --force --note):
#   none -> planning                planning -> ready (tasks.md has a parent task)
#   ready -> planning (no ticks)    ready -> in-progress (tasks.md exists)
#   in-progress -> testing (every parent task ticked)
#   testing -> done (every parent ticked, spec folder committed)
#   testing -> in-progress (a parent unticked, or --note)
#   done -> in-progress (a parent unticked)
#   planning|ready|in-progress|testing -> on-hold (--note)     on-hold -> resume
#   anything but superseded -> superseded (--by or --note)
#
# Survey columns:
#   spec        folder name (YYYY-MM-DD-name)
#   status      frontmatter status | legacy (only a "> Status:" line) | invalid | none
#   drift       - or the first problem `check` would report
#   progress    no-tasks | none | some | all              (from ticks in tasks.md)
#   tasks       parent tasks done/total                    ("- [x] 1. ...")
#   subtasks    sub-tasks done/total                       ("  - [x] 1.2 ...")
#   blocked     lines marked ⚠️ in tasks.md
#   parked      lines marked ⏸ in tasks.md (waiting on an assumption review)
#   open_asm    open assumptions in assumptions.md         ("## A3 · open · high")
#   high_asm    of those, how many are high risk
#   waiting_on  depends_on entries that are not done, or -
#   last_change date of the last commit touching the folder (or "uncommitted")
#
# Exit codes: 0 ok, 1 findings or a file problem, 2 invalid status or illegal move,
#             3 no status to get, 4 usage error or spec not found.
set -euo pipefail

FM_ORDER="status status_note status_updated approved started completed held_from superseded_by depends_on"
SPECS_DIR="${SPEC_STATUS_DIR:-docs/specs}"
CR="$(printf '\r')"
NL='
'
LEGACY_RE='^>[[:space:]]*[Ss][Tt][Aa][Tt][Uu][Ss][[:space:]]*:'

die() { local code="$1"; shift; echo "spec-status: $*" >&2; exit "$code"; }
today() { echo "${SPEC_STATUS_TODAY:-$(date +%F)}"; }
usage() { awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next } NR > 1 { exit }' "$0"; }

is_status() {
  case "$1" in planning|ready|in-progress|testing|done|on-hold|superseded) return 0 ;; esac
  return 1
}

# normalise <text>: print the status it names, or fail
normalise() {
  local v
  v="$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]' \
    | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/[[:space:]_][[:space:]_]*/-/g' -e 's/--*/-/g')"
  case "$v" in
    planning|ready|in-progress|testing|done|on-hold|superseded) echo "$v" ;;
    inprogress|wip|started) echo in-progress ;;
    complete|completed|implemented|shipped) echo done ;;
    draft|drafting) echo planning ;;
    qa|verifying) echo testing ;;
    hold|onhold|paused) echo on-hold ;;
    replaced) echo superseded ;;
    *) return 1 ;;
  esac
}

legal_targets() {
  case "$1" in
    none) echo "planning" ;;
    planning) echo "ready on-hold superseded" ;;
    ready) echo "planning in-progress on-hold superseded" ;;
    in-progress) echo "testing on-hold superseded" ;;
    testing) echo "done in-progress on-hold superseded" ;;
    done) echo "in-progress superseded" ;;
    on-hold) echo "resume superseded" ;;
    *) echo "" ;;
  esac
}

# ---- files ---------------------------------------------------------------------------------

# fm_get <file> <key>: print a frontmatter value, unquoted; nothing when absent
fm_get() {
  [ -f "$1" ] || return 0
  tr -d '\r' < "$1" | awk -v k="$2" '
    NR == 1 { if ($0 != "---") exit; next }
    $0 == "---" { exit }
    {
      c = index($0, ":")
      if (c > 1 && substr($0, 1, c - 1) == k) {
        v = substr($0, c + 1); sub(/^[ \t]+/, "", v); sub(/[ \t]+$/, "", v)
        if (length(v) >= 2 && substr(v, 1, 1) == "\"" && substr(v, length(v), 1) == "\"") {
          v = substr(v, 2, length(v) - 2); out = ""
          for (i = 1; i <= length(v); i++) {
            ch = substr(v, i, 1)
            if (ch == "\\" && i < length(v)) { i++; ch = substr(v, i, 1) }
            out = out ch
          }
          v = out
        }
        print v; exit
      }
    }'
}

has_legacy() { [ -f "$1" ] && grep -qE "$LEGACY_RE" "$1"; }

# rewrite <file> <filter command...>: pipe the file (CR stripped) through the filter and write
# the result back atomically, keeping the file's mode and its line endings
rewrite() {
  local file="$1" crlf=0 tmp; shift
  if grep -q "$CR" "$file"; then crlf=1; fi
  tmp="$(mktemp "$(dirname "$file")/.spec-status.XXXXXX")"
  cp -p "$file" "$tmp"
  if tr -d '\r' < "$file" | "$@" | if [ "$crlf" = 1 ]; then awk '{ printf "%s\r\n", $0 }'; else cat; fi > "$tmp"
  then mv "$tmp" "$file"
  else rm -f "$tmp"; die 1 "could not rewrite $file"
  fi
}

# Frontmatter writer: keys in FM_KEYS are set to ENVIRON["FMV_<key>"], or removed when that is
# empty. Other keys stay where they are; new keys go after the nearest earlier key in FM_ORDER.
FM_AWK='
BEGIN {
  nk = split(ENVIRON["FM_KEYS"], ks, " "); for (i = 1; i <= nk; i++) managed[ks[i]] = 1
  no = split(ENVIRON["FM_ORDER"], order, " "); for (i = 1; i <= no; i++) rank[order[i]] = i
}
{ L[NR] = $0 }
END {
  fmend = 0
  if (NR >= 1 && L[1] == "---") for (i = 2; i <= NR; i++) if (L[i] == "---") { fmend = i; break }
  m = 0
  if (fmend) for (i = 2; i < fmend; i++) {
    line = L[i]; c = index(line, ":"); key = (c > 1) ? substr(line, 1, c - 1) : ""
    if (key in managed) {
      seen[key] = 1; v = ENVIRON["FMV_" key]
      if (v != "") { m++; O[m] = key ": " v; K[m] = key }
    } else { m++; O[m] = line; K[m] = key }
  }
  for (j = 1; j <= no; j++) {
    key = order[j]
    if (!(key in managed) || (key in seen)) continue
    v = ENVIRON["FMV_" key]; if (v == "") continue
    pos = 0
    for (i = 1; i <= m; i++) if ((K[i] in rank) && rank[K[i]] < rank[key]) pos = i
    for (i = m; i > pos; i--) { O[i + 1] = O[i]; K[i + 1] = K[i] }
    O[pos + 1] = key ": " v; K[pos + 1] = key; m++
  }
  print "---"; for (i = 1; i <= m; i++) print O[i]; print "---"
  for (i = (fmend ? fmend + 1 : 1); i <= NR; i++) print L[i]
}'

# fm_write <file> key=value...: set frontmatter keys; an empty value removes the key
fm_write() {
  local file="$1" keys="" kv; shift
  local envs=()
  for kv in "$@"; do keys="$keys ${kv%%=*}"; envs+=("FMV_$kv"); done
  rewrite "$file" env FM_KEYS="$keys" FM_ORDER="$FM_ORDER" "${envs[@]}" awk "$FM_AWK"
}

# remove_legacy <file>: drop "> Status:" lines, and the blank line a removal would double up
remove_legacy() {
  has_legacy "$1" || return 0
  rewrite "$1" awk '
    { l = tolower($0) }
    l ~ /^>[ \t]*status[ \t]*:/ { skipblank = (prev == ""); next }
    skipblank && $0 == "" { skipblank = 0; next }
    { skipblank = 0; print; prev = $0 }'
}

quote() {
  printf '"%s"' "$(printf '%s' "$1" | tr '\n\r' '  ' | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g')"
}

# ---- specs ---------------------------------------------------------------------------------

resolve_spec() {
  local arg="${1%/}" d name matches="" count=0 found=""
  [ -n "$arg" ] || die 4 "no spec given"
  if [ -f "$arg" ] && [ "$(basename "$arg")" = spec.md ]; then arg="$(dirname "$arg")"; fi
  if [ -f "$arg/spec.md" ]; then echo "$arg"; return; fi
  if [ -f "$SPECS_DIR/$arg/spec.md" ]; then echo "$SPECS_DIR/$arg"; return; fi
  for d in "$SPECS_DIR"/*/; do
    [ -f "$d/spec.md" ] || continue
    name="$(basename "$d")"
    case "$name" in
      *"$arg"*) matches="$matches${matches:+, }$name"; count=$((count + 1)); found="${d%/}" ;;
    esac
  done
  [ "$count" -eq 1 ] && { echo "$found"; return; }
  [ "$count" -eq 0 ] && die 4 "no spec matches '$1' (looked in $SPECS_DIR)"
  die 4 "'$1' matches $count specs: $matches"
}

# count_ticks <spec>: sets PD PT (parents done/total), SD ST (sub-tasks), BL PK, HAS_TASKS
count_ticks() {
  PD=0 PT=0 SD=0 ST=0 BL=0 PK=0 HAS_TASKS=0
  [ -f "$1/tasks.md" ] || return 0
  HAS_TASKS=1
  read -r PD PT SD ST BL PK < <(tr -d '\r' < "$1/tasks.md" | awk '
    /^- \[[ xX]\] [0-9]+\./             { pt++; if ($0 ~ /^- \[[xX]\]/) pd++ }
    /^[ \t]+- \[[ xX]\] [0-9]+\.[0-9]+/ { st++; if ($0 ~ /\[[xX]\]/) sd++ }
    /⚠️/ { bl++ }
    /⏸/  { pk++ }
    END { printf "%d %d %d %d %d %d\n", pd, pt, sd, st, bl, pk }')
}

deps_of() {
  fm_get "$1/spec.md" depends_on | sed -e 's/^\[//' -e 's/\]$//' | tr ',' '\n' \
    | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/^["'\'']//' -e 's/["'\'']$//' \
    | grep -v '^$' || true
}

# findings <spec>: one line per problem `check` reports
findings() {
  local spec="$1" st dep parent
  parent="$(dirname "$spec")"
  st="$(fm_get "$spec/spec.md" status)"
  count_ticks "$spec"
  if [ -z "$st" ]; then
    if has_legacy "$spec/spec.md" || has_legacy "$spec/tasks.md"; then
      echo "legacy status line, run migrate"
    else
      echo "no status"
    fi
    return 0
  fi
  if ! is_status "$st"; then echo "invalid status '$st'"; return 0; fi
  if has_legacy "$spec/spec.md"; then echo "legacy line in spec.md"; fi
  if has_legacy "$spec/tasks.md"; then echo "legacy line in tasks.md"; fi
  case "$st" in
    planning) if [ "$PD" -gt 0 ] || [ "$SD" -gt 0 ]; then echo "ticks say work has started"; fi ;;
    ready) if [ "$PD" -gt 0 ] || [ "$SD" -gt 0 ]; then echo "ticks say in-progress"; fi ;;
    in-progress) if [ "$PT" -gt 0 ] && [ "$PD" -eq "$PT" ]; then echo "ticks say testing"; fi ;;
    testing|done) if [ "$PD" -lt "$PT" ]; then echo "ticks say in-progress"; fi ;;
  esac
  case "$st" in
    ready|in-progress|testing|done) if [ "$HAS_TASKS" -eq 0 ]; then echo "no tasks.md"; fi ;;
  esac
  for dep in $(deps_of "$spec"); do
    [ -f "$parent/$dep/spec.md" ] || echo "depends_on: $dep not found"
  done
}

each_spec() {
  local dir="$1" spec name
  for spec in "$dir"/*/; do
    [ -d "$spec" ] || continue
    spec="${spec%/}"
    name="$(basename "$spec")"
    case "$name" in _*|.*) continue ;; esac
    echo "$spec"
  done
}

# ---- commands ------------------------------------------------------------------------------

cmd_survey() {
  local dir="${1:-$SPECS_DIR}" spec name st drift progress oa ha waiting dep last
  [ -d "$dir" ] || { echo "no specs folder at $dir" >&2; exit 1; }

  printf 'spec\tstatus\tdrift\tprogress\ttasks\tsubtasks\tblocked\tparked\topen_asm\thigh_asm\twaiting_on\tlast_change\n'

  while IFS= read -r spec; do
    name="$(basename "$spec")"
    st="$(fm_get "$spec/spec.md" status)"
    if [ -z "$st" ]; then
      if has_legacy "$spec/spec.md" || has_legacy "$spec/tasks.md"; then st=legacy; else st=none; fi
    elif ! is_status "$st"; then
      st=invalid
    fi
    drift="$(findings "$spec")"
    drift="${drift%%"$NL"*}"
    [ -n "$drift" ] || drift="-"

    count_ticks "$spec"
    if [ "$PT" -eq 0 ]; then progress="no-tasks"
    elif [ "$PD" -eq "$PT" ]; then progress="all"
    elif [ "$PD" -gt 0 ] || [ "$SD" -gt 0 ]; then progress="some"
    else progress="none"
    fi

    oa=0 ha=0
    if [ -f "$spec/assumptions.md" ]; then
      oa="$(grep -cE '^## A[0-9]+ · open' "$spec/assumptions.md" || true)"
      ha="$(grep -cE '^## A[0-9]+ · open · high' "$spec/assumptions.md" || true)"
    fi

    waiting=""
    for dep in $(deps_of "$spec"); do
      [ "$(fm_get "$dir/$dep/spec.md" status)" = done ] || waiting="$waiting${waiting:+,}$dep"
    done
    [ -n "$waiting" ] || waiting="-"

    last="$(git log -1 --format=%cs -- "$spec" 2>/dev/null || true)"
    [ -n "$(git status --porcelain -- "$spec" 2>/dev/null || true)" ] && last="uncommitted"
    [ -n "$last" ] || last="uncommitted"

    printf '%s\t%s\t%s\t%s\t%s/%s\t%s/%s\t%s\t%s\t%s\t%s\t%s\t%s\n' \
      "$name" "$st" "$drift" "$progress" "$PD" "$PT" "$SD" "$ST" "$BL" "$PK" "$oa" "$ha" "$waiting" "$last"
  done < <(each_spec "$dir")
}

cmd_get() {
  local spec st
  [ $# -ge 1 ] || die 4 "usage: get <spec> [key]"
  spec="$(resolve_spec "$1")"
  if [ $# -ge 2 ]; then fm_get "$spec/spec.md" "$2"; return 0; fi
  st="$(fm_get "$spec/spec.md" status)"
  [ -n "$st" ] || die 3 "$(basename "$spec") has no status in its frontmatter"
  echo "$st"
}

# guard <spec> <from> <to> <has_note> <by>: print why the move is not allowed, or nothing
guard() {
  local spec="$1" from="$2" to="$3" has_note="$4" by="$5"
  count_ticks "$spec"
  case "$to" in
    planning)
      if [ "$from" = ready ] && { [ "$PD" -gt 0 ] || [ "$SD" -gt 0 ]; }; then
        echo "work has started: $PD parent and $SD sub-tasks ticked"
      fi ;;
    ready)
      if [ "$HAS_TASKS" -eq 0 ]; then echo "no tasks.md yet: write the tasks first"
      elif [ "$PT" -eq 0 ]; then echo "tasks.md has no parent tasks"
      fi ;;
    in-progress)
      if [ "$HAS_TASKS" -eq 0 ]; then echo "no tasks.md"
      elif [ "$from" = testing ] && [ "$PD" -eq "$PT" ] && [ "$has_note" = 0 ]; then
        echo "every parent task is ticked: give --note with what failed"
      elif [ "$from" = done ] && [ "$PD" -eq "$PT" ]; then
        echo "every parent task is ticked: add the follow-up tasks first"
      fi ;;
    testing|done)
      if [ "$PT" -eq 0 ] || [ "$PD" -lt "$PT" ]; then
        echo "only $PD of $PT parent tasks ticked"
      elif [ "$to" = done ] && git -C "$spec" rev-parse --is-inside-work-tree >/dev/null 2>&1 \
        && [ -n "$(git -C "$spec" status --porcelain -- . 2>/dev/null)" ]; then
        echo "the spec folder has uncommitted changes: commit the work first"
      fi ;;
    on-hold)
      [ "$has_note" = 1 ] || echo "--note is required: say why it is on hold" ;;
    superseded)
      if [ -z "$by" ] && [ "$has_note" = 0 ]; then echo "--by <folder> or --note is required"; fi ;;
  esac
}

# write_status <spec> <from> <to> <has_note> <note> <keep_note> <by>
write_status() {
  local spec="$1" from="$2" to="$3" has_note="$4" note="$5" keep="$6" by="$7" file
  file="$spec/spec.md"
  local updates=("status=$to" "status_updated=$(today)")
  if [ "$has_note" = 1 ]; then updates+=("status_note=$(quote "$note")")
  elif [ "$keep" = 0 ]; then updates+=("status_note=")
  fi
  case "$to" in
    ready) updates+=("approved=$(today)") ;;
    in-progress)
      [ -n "$(fm_get "$file" started)" ] || updates+=("started=$(today)")
      updates+=("completed=") ;;
    done) updates+=("completed=$(today)") ;;
    on-hold) is_status "$from" && updates+=("held_from=$from") ;;
    superseded) [ -z "$by" ] || updates+=("superseded_by=$by") ;;
  esac
  [ "$from" != on-hold ] || updates+=("held_from=")
  fm_write "$file" "${updates[@]}"
  echo "$(basename "$spec"): $from -> $to"
}

cmd_set() {
  local spec_arg="" value="" note="" has_note=0 keep=0 by="" force=0 got_value=0
  while [ $# -gt 0 ]; do
    case "$1" in
      --note) [ $# -ge 2 ] || die 4 "--note needs a value"; note="$2"; has_note=1; shift 2 ;;
      --keep-note) keep=1; shift ;;
      --by) [ $# -ge 2 ] || die 4 "--by needs a spec folder"; by="$2"; shift 2 ;;
      --force) force=1; shift ;;
      *)
        if [ -z "$spec_arg" ]; then spec_arg="$1"
        elif [ "$got_value" = 0 ]; then value="$1"; got_value=1
        else die 4 "unexpected argument '$1'"
        fi
        shift ;;
    esac
  done
  [ -n "$spec_arg" ] && [ "$got_value" = 1 ] || die 4 "usage: set <spec> <status> [--note ...] [--keep-note] [--by <folder>] [--force]"

  local spec file folder from to legacy=0 why
  spec="$(resolve_spec "$spec_arg")"
  file="$spec/spec.md"
  folder="$(basename "$spec")"
  from="$(fm_get "$file" status)"
  if [ -z "$from" ]; then
    from=none
    if has_legacy "$file" || has_legacy "$spec/tasks.md"; then legacy=1; fi
  elif ! is_status "$from"; then
    [ "$force" = 1 ] || die 2 "$folder: current status '$from' is not valid; repair it with --force --note"
  fi

  if [ "$value" = resume ]; then
    [ "$from" = on-hold ] || die 2 "$folder: cannot resume: status is $from, not on-hold"
    to="$(fm_get "$file" held_from)"
    is_status "$to" || die 2 "$folder: no valid held_from to resume to; use set with a status"
  elif ! to="$(normalise "$value")"; then
    die 2 "'$value' is not a status.${NL}Valid: planning, ready, in-progress, testing, done, on-hold, superseded.${NL}Put detail in --note."
  fi

  if [ "$force" = 1 ] && [ "$has_note" = 0 ]; then
    die 2 "$folder: --force needs --note saying why"
  fi
  if [ "$legacy" = 1 ] && [ "$force" = 0 ]; then
    die 2 "$folder still has a legacy '> Status:' line: run 'spec-status.sh migrate' first, or use --force --note"
  fi

  if [ "$to" = "$from" ]; then
    if [ "$has_note" = 1 ]; then
      fm_write "$file" "status_note=$(quote "$note")" "status_updated=$(today)"
      echo "$folder: $from (unchanged, note updated)"
    else
      echo "$folder: $from (unchanged)"
    fi
    return 0
  fi

  if [ "$force" = 0 ]; then
    if [ "$value" != resume ]; then
      case " $(legal_targets "$from") " in
        *" $to "*) ;;
        *) die 2 "$folder: cannot move from $from to $to. From $from: $(legal_targets "$from" | sed 's/ /, /g'). Use --force --note to override." ;;
      esac
    fi
    why="$(guard "$spec" "$from" "$to" "$has_note" "$by")"
    [ -z "$why" ] || die 2 "$folder: cannot set $to: $why"
  fi

  if [ "$legacy" = 1 ]; then remove_legacy "$file"; remove_legacy "$spec/tasks.md"; fi
  write_status "$spec" "$from" "$to" "$has_note" "$note" "$keep" "$by"
}

# sync_one <spec> <quiet>: apply the tick rules until the status settles
sync_one() {
  local spec="$1" quiet="$2" cur next changed=0 folder
  folder="$(basename "$spec")"
  cur="$(fm_get "$spec/spec.md" status)"
  if [ -z "$cur" ] || ! is_status "$cur"; then
    [ "$quiet" = 1 ] || echo "$folder: skipped (no valid status; run check)"
    return 0
  fi
  while :; do
    count_ticks "$spec"
    next=""
    case "$cur" in
      ready) if [ "$PD" -gt 0 ] || [ "$SD" -gt 0 ]; then next=in-progress; fi ;;
      in-progress) if [ "$PT" -gt 0 ] && [ "$PD" -eq "$PT" ]; then next=testing; fi ;;
      testing|done) if [ "$PD" -lt "$PT" ]; then next=in-progress; fi ;;
    esac
    [ -n "$next" ] || break
    write_status "$spec" "$cur" "$next" 0 "" 0 ""
    cur="$next" changed=1
  done
  if [ "$changed" = 0 ] && [ "$quiet" = 0 ]; then echo "$folder: $cur (no change)"; fi
  return 0
}

cmd_sync() {
  local spec
  [ $# -ge 1 ] || die 4 "usage: sync <spec> | --all [dir]"
  if [ "$1" = --all ]; then
    local dir="${2:-$SPECS_DIR}"
    [ -d "$dir" ] || die 1 "no specs folder at $dir"
    while IFS= read -r spec; do sync_one "$spec" 1; done < <(each_spec "$dir")
  else
    sync_one "$(resolve_spec "$1")" 0
  fi
}

cmd_check() {
  local dir="${1:-$SPECS_DIR}" spec name f n=0 total=0 out
  [ -d "$dir" ] || die 1 "no specs folder at $dir"
  while IFS= read -r spec; do
    n=$((n + 1))
    name="$(basename "$spec")"
    out="$(findings "$spec")"
    [ -n "$out" ] || continue
    while IFS= read -r f; do
      printf '%s\t%s\n' "$name" "$f"
      total=$((total + 1))
    done <<EOF
$out
EOF
  done < <(each_spec "$dir")
  echo "checked $n specs, $total findings"
  [ "$total" -eq 0 ]
}

case "${1:-}" in
  survey) shift; cmd_survey "$@" ;;
  get) shift; cmd_get "$@" ;;
  set) shift; cmd_set "$@" ;;
  sync) shift; cmd_sync "$@" ;;
  check) shift; cmd_check "$@" ;;
  -h|--help|help) usage ;;
  "") cmd_survey ;;
  *)
    if [ $# -eq 1 ]; then cmd_survey "$1"; else die 4 "unknown command '$1' (try --help)"; fi ;;
esac
