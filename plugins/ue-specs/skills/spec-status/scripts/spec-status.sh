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
#   spec-status.sh migrate [dir] [--write]      convert legacy "> Status:" lines (dry run by default)
#   spec-status.sh index [dir] [--write FILE | --check FILE]
#                                               spec table; --write fills the block between
#                                               <!-- spec-index:start --> and <!-- spec-index:end -->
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
# Exit codes: 0 ok, 1 findings, unmapped legacy statuses, a stale index or a file problem,
#             2 invalid status or illegal move,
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
  status_drift "$st"
  for dep in $(deps_of "$spec"); do
    [ -f "$parent/$dep/spec.md" ] || echo "depends_on: $dep not found"
  done
}

# status_drift <status>: where the ticks counted by count_ticks disagree with the status
status_drift() {
  case "$1" in
    planning) if [ "$PD" -gt 0 ] || [ "$SD" -gt 0 ]; then echo "ticks say work has started"; fi ;;
    ready) if [ "$PD" -gt 0 ] || [ "$SD" -gt 0 ]; then echo "ticks say in-progress"; fi ;;
    in-progress) if [ "$PT" -gt 0 ] && [ "$PD" -eq "$PT" ]; then echo "ticks say testing"; fi ;;
    testing|done) if [ "$PD" -lt "$PT" ]; then echo "ticks say in-progress"; fi ;;
  esac
  case "$1" in
    ready|in-progress|testing|done) if [ "$HAS_TASKS" -eq 0 ]; then echo "no tasks.md"; fi ;;
  esac
}

# status_label <spec>: the frontmatter status, or legacy, invalid or none
status_label() {
  local st
  st="$(fm_get "$1/spec.md" status)"
  if [ -z "$st" ]; then
    if has_legacy "$1/spec.md" || has_legacy "$1/tasks.md"; then st=legacy; else st=none; fi
  elif ! is_status "$st"; then
    st=invalid
  fi
  echo "$st"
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
    st="$(status_label "$spec")"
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

# ---- migrate -------------------------------------------------------------------------------

US="$(printf '\037')"

# legacy_value <file>: the text after the first "> Status:", CR and outer spaces stripped
legacy_value() {
  [ -f "$1" ] || return 0
  tr -d '\r' < "$1" | awk '
    tolower($0) ~ /^>[ \t]*status[ \t]*:/ { sub(/^[^:]*:[ \t]*/, ""); sub(/[ \t]+$/, ""); print; exit }'
}

# parse_legacy <value>: split a legacy status into its head and items. Prints, separated by \037:
#   head <head, lowercased>
#   item date|approved|completed <date> <original text>
#   item note hint|- <text>
# The head is the text before the first "(" or ";". The parenthesis, and any text after it,
# splits on ";" into items; "<date>, <text>" splits into the date and the text.
LEGACY_AWK='
function emit(kind, value, text) { print "item" S kind S value S text }
function item(t,   l, d) {
  sub(/^[ \t]+/, "", t); sub(/[ \t]+$/, "", t)
  if (t == "") return
  l = tolower(t)
  if (l ~ ("^" D "$")) { emit("date", t, t); return }
  if (l ~ ("^" D ",")) { d = substr(t, 1, 10); emit("date", d, d); item(substr(t, 12)); return }
  if (l ~ ("^(reviewed|approved)( by [^0-9]*)? " D "$")) { emit("approved", substr(t, length(t) - 9), t); return }
  if (l ~ ("^implemented " D "$")) { emit("completed", substr(t, length(t) - 9), t); return }
  emit("note", (l ~ /(^|[^a-z])(after|before) / || l ~ /queued/) ? "hint" : "-", t)
}
function items(s,   parts, k, m) { m = split(s, parts, ";"); for (k = 1; k <= m; k++) item(parts[k]) }
BEGIN {
  S = "\037"; D = "[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]"
  v = ENVIRON["LEGACY"]
  p = index(v, "("); q = index(v, ";"); cut = p
  if (q && (!cut || q < cut)) cut = q
  head = cut ? substr(v, 1, cut - 1) : v
  head = tolower(head); gsub(/[ \t]+/, " ", head); sub(/^ /, "", head); sub(/ $/, "", head)
  print "head" S head
  if (!cut) exit
  rest = substr(v, cut)
  if (substr(rest, 1, 1) != "(") { items(substr(rest, 2)); exit }
  depth = 0; cl = 0
  for (i = 1; i <= length(rest); i++) {
    ch = substr(rest, i, 1)
    if (ch == "(") depth++
    else if (ch == ")" && --depth == 0) { cl = i; break }
  }
  if (cl) { items(substr(rest, 2, cl - 2)); after = substr(rest, cl + 1) }
  else { items(substr(rest, 2)); after = "" }
  sub(/^[ \t,;]+/, "", after)
  items(after)
}'

parse_legacy() { LEGACY="$1" awk "$LEGACY_AWK" < /dev/null; }

legacy_head() { parse_legacy "$1" | awk -F "$US" '$1 == "head" { print $2; exit }'; }

map_head() {
  case "$1" in
    planning|planned|draft|proposed) echo planning ;;
    ready|"ready for implementation"|approved) echo ready ;;
    "in progress"|in-progress|wip|started) echo in-progress ;;
    testing|qa|verifying|"in review") echo testing ;;
    implemented|complete|completed|done|shipped) echo done ;;
    "on hold"|on-hold|paused|parked) echo on-hold ;;
    superseded|replaced|obsolete|cancelled|dropped) echo superseded ;;
    *) return 1 ;;
  esac
}

# date_key <status>: the date key a bare date fills for that status, or nothing
date_key() {
  case "$1" in done) echo completed ;; ready) echo approved ;; in-progress) echo started ;; esac
}

# date_fits <key> <status>: whether the key belongs on a spec with that status
date_fits() {
  case "$1:$2" in
    approved:planning) return 1 ;;
    approved:*) return 0 ;;
    started:in-progress|started:testing|started:done|started:on-hold|started:superseded) return 0 ;;
    completed:done) return 0 ;;
  esac
  return 1
}

m_get() { case "$1" in approved) echo "$M_APPROVED" ;; started) echo "$M_STARTED" ;; completed) echo "$M_COMPLETED" ;; esac; }
m_set() { case "$1" in approved) M_APPROVED="$2" ;; started) M_STARTED="$2" ;; completed) M_COMPLETED="$2" ;; esac; }

m_note() {
  case "$NL$M_NOTES$NL" in *"$NL$1$NL"*) return 0 ;; esac
  M_NOTES="$M_NOTES${M_NOTES:+$NL}$1"
}

# m_date <key> <date> <text> <final status>: fill a date key, or keep the text as a note
m_date() {
  local cur
  if [ -z "$1" ] || ! date_fits "$1" "$4"; then m_note "$3"; return 0; fi
  cur="$(m_get "$1")"
  if [ -z "$cur" ]; then m_set "$1" "$2"
  elif [ "$cur" != "$2" ]; then m_note "$3"
  fi
}

# m_items <legacy value> <the line's own status> <final status>
m_items() {
  local kind a b c
  while IFS="$US" read -r kind a b c; do
    [ "$kind" = item ] || continue
    case "$a" in
      note) m_note "$c"; [ "$b" != hint ] || M_HINT=1 ;;
      date) m_date "$(date_key "$2")" "$b" "$c" "$3" ;;
      approved|completed) m_date "$a" "$b" "$c" "$3" ;;
    esac
  done < <(parse_legacy "$1")
}

# migrate_one <spec> <write>: print the spec's block and bump MIG_* counters
migrate_one() {
  local spec="$1" write="$2" name sline tline shead thead final tstat note line f
  name="$(basename "$spec")"
  sline="$(legacy_value "$spec/spec.md")"
  tline="$(legacy_value "$spec/tasks.md")"

  if [ -n "$(fm_get "$spec/spec.md" status)" ]; then
    MIG_DONE=$((MIG_DONE + 1))
    if has_legacy "$spec/spec.md" || has_legacy "$spec/tasks.md"; then
      echo "$name"
      for f in spec.md tasks.md; do
        if has_legacy "$spec/$f"; then
          printf '  cleanup   leftover > Status: line in %s\n' "$f"
          [ "$write" = 0 ] || remove_legacy "$spec/$f"
        fi
      done
    fi
    return 0
  fi

  echo "$name"
  [ -z "$sline" ] || printf '  spec.md   %s\n' "$sline"
  [ -z "$tline" ] || printf '  tasks.md  %s\n' "$tline"
  if [ -z "$sline" ] && [ -z "$tline" ]; then
    echo "  unmapped  no > Status: line in spec.md or tasks.md"
    MIG_UNMAPPED=$((MIG_UNMAPPED + 1))
    return 0
  fi

  if [ -n "$sline" ]; then shead="$(legacy_head "$sline")"; else shead="$(legacy_head "$tline")"; fi
  if ! final="$(map_head "$shead")"; then
    echo "  unmapped  '$shead' is not a known status: files left alone"
    MIG_UNMAPPED=$((MIG_UNMAPPED + 1))
    return 0
  fi

  M_APPROVED="" M_STARTED="" M_COMPLETED="" M_NOTES="" M_HINT=0
  if [ -n "$sline" ]; then
    m_items "$sline" "$final" "$final"
    if [ -n "$tline" ]; then
      thead="$(legacy_head "$tline")"
      tstat="$(map_head "$thead" || true)"
      m_items "$tline" "${tstat:-$final}" "$final"
    fi
  else
    m_items "$tline" "$final" "$final"
  fi
  note="$(printf '%s\n' "$M_NOTES" | awk 'NF { printf "%s%s", (n++ ? "; " : ""), $0 }')"

  line="status: $final"
  [ -z "$M_APPROVED" ] || line="$line  approved: $M_APPROVED"
  [ -z "$M_STARTED" ] || line="$line  started: $M_STARTED"
  [ -z "$M_COMPLETED" ] || line="$line  completed: $M_COMPLETED"
  printf '  ->        %s\n' "$line"
  [ -z "$note" ] || printf '            note: %s\n' "$(quote "$note")"
  if [ -n "$sline" ] && [ -n "$tline" ]; then
    if [ -z "$tstat" ]; then
      echo "  conflict  tasks.md head '$thead' is not a known status (spec.md wins)"
    elif [ "$tstat" != "$final" ]; then
      echo "  conflict  spec.md says $final, tasks.md says $tstat (spec.md wins)"
    fi
  fi
  [ "$M_HINT" = 0 ] || echo "  hint      possible dependency: set depends_on by hand"
  count_ticks "$spec"
  status_drift "$final" | while IFS= read -r f; do printf '  drift     %s\n' "$f"; done
  MIG_MAPPED=$((MIG_MAPPED + 1))

  if [ "$write" = 1 ]; then
    local updates=("status=$final" "status_updated=$(today)")
    [ -z "$note" ] || updates+=("status_note=$(quote "$note")")
    [ -z "$M_APPROVED" ] || updates+=("approved=$M_APPROVED")
    [ -z "$M_STARTED" ] || updates+=("started=$M_STARTED")
    [ -z "$M_COMPLETED" ] || updates+=("completed=$M_COMPLETED")
    fm_write "$spec/spec.md" "${updates[@]}"
    remove_legacy "$spec/spec.md"
    remove_legacy "$spec/tasks.md"
  fi
}

cmd_migrate() {
  local dir="" write=0 spec n=0
  while [ $# -gt 0 ]; do
    case "$1" in
      --write) write=1 ;;
      -*) die 4 "unknown option '$1' for migrate" ;;
      *) [ -z "$dir" ] || die 4 "unexpected argument '$1'"; dir="$1" ;;
    esac
    shift
  done
  dir="${dir:-$SPECS_DIR}"
  [ -d "$dir" ] || die 1 "no specs folder at $dir"
  MIG_MAPPED=0 MIG_UNMAPPED=0 MIG_DONE=0
  while IFS= read -r spec; do
    [ -f "$spec/spec.md" ] || continue
    n=$((n + 1))
    migrate_one "$spec" "$write"
  done < <(each_spec "$dir")
  printf '%s specs: %s mapped, %s unmapped, %s already migrated.' "$n" "$MIG_MAPPED" "$MIG_UNMAPPED" "$MIG_DONE"
  if [ "$write" = 1 ]; then echo " Changes written."; else echo " Dry run: nothing written (use --write)."; fi
  [ "$MIG_UNMAPPED" -eq 0 ]
}

# ---- index ---------------------------------------------------------------------------------

INDEX_START="<!-- spec-index:start -->"
INDEX_END="<!-- spec-index:end -->"

abs_dir() { (cd "$1" && pwd -P); }

# relpath <from dir> <to dir>, both absolute: the relative path from one to the other
relpath() {
  local from="$1" to="$2" up="" rest
  while [ "$from" != / ]; do
    case "$to/" in "$from/"*) break ;; esac
    from="$(dirname "$from")"
    up="$up../"
  done
  if [ "$from" = / ]; then rest="${to#/}"; else rest="${to#"$from"}"; rest="${rest#/}"; fi
  rest="$up$rest"
  rest="${rest%/}"
  echo "${rest:-.}"
}

md_cell() { printf '%s' "$1" | sed 's/|/\\|/g'; }

spec_title() {
  tr -d '\r' < "$1/spec.md" | awk '
    /^>[ \t]*Spec[ \t]*:/ { sub(/^>[ \t]*Spec[ \t]*:[ \t]*/, ""); sub(/[ \t]+$/, ""); print; exit }'
}

# index_table <dir> <absolute dir the links start from>
index_table() {
  local dir="$1" from="$2" spec title cell note tasks link
  echo "| Spec | Status | Tasks |"
  echo "|---|---|---|"
  while IFS= read -r spec; do
    [ -f "$spec/spec.md" ] || continue
    title="$(spec_title "$spec")"
    [ -n "$title" ] || title="$(basename "$spec")"
    cell="$(status_label "$spec")"
    note="$(fm_get "$spec/spec.md" status_note)"
    [ -z "$note" ] || cell="$cell ($note)"
    count_ticks "$spec"
    if [ "$HAS_TASKS" = 1 ]; then tasks="$PD/$PT"; else tasks="-"; fi
    link="$(relpath "$from" "$(abs_dir "$spec")")/spec.md"
    printf '| [%s](%s) | %s | %s |\n' "$(md_cell "$title")" "$link" "$(md_cell "$cell")" "$tasks"
  done < <(each_spec "$dir")
}

# index_block <file>: the lines between the markers, CR stripped
index_block() {
  tr -d '\r' < "$1" | awk -v s="$INDEX_START" -v e="$INDEX_END" '
    index($0, s) { inside = 1; next }
    inside && index($0, e) { exit }
    inside { print }'
}

has_markers() {
  tr -d '\r' < "$1" | awk -v s="$INDEX_START" -v e="$INDEX_END" '
    !st && index($0, s) { st = 1; next }
    st && index($0, e) { ok = 1; exit }
    END { exit ok ? 0 : 1 }'
}

cmd_index() {
  local dir="" mode=print file="" table
  while [ $# -gt 0 ]; do
    case "$1" in
      --write|--check)
        [ $# -ge 2 ] || die 4 "$1 needs a file"
        mode="${1#--}"; file="$2"; shift 2 ;;
      -*) die 4 "unknown option '$1' for index" ;;
      *) [ -z "$dir" ] || die 4 "unexpected argument '$1'"; dir="$1"; shift ;;
    esac
  done
  dir="${dir:-$SPECS_DIR}"
  [ -d "$dir" ] || die 1 "no specs folder at $dir"

  if [ "$mode" = print ]; then
    index_table "$dir" "$(pwd -P)"
    return 0
  fi

  [ -f "$file" ] || die 1 "$file not found"
  has_markers "$file" || die 1 "$file has no $INDEX_START ... $INDEX_END block: add the two marker lines once where the table should go"
  table="$(index_table "$dir" "$(abs_dir "$(dirname "$file")")")"

  if [ "$mode" = write ]; then
    rewrite "$file" env INDEX_TABLE="$table" awk -v s="$INDEX_START" -v e="$INDEX_END" '
      !done && index($0, s) { print; print ENVIRON["INDEX_TABLE"]; inside = 1; next }
      inside && index($0, e) { inside = 0; done = 1; print; next }
      inside { next }
      { print }'
    echo "spec index written to $file"
  elif [ "$(index_block "$file")" = "$table" ]; then
    echo "spec index in $file is up to date"
  else
    echo "spec index in $file is out of date: run spec-status.sh index --write $file"
    return 1
  fi
}

case "${1:-}" in
  survey) shift; cmd_survey "$@" ;;
  get) shift; cmd_get "$@" ;;
  set) shift; cmd_set "$@" ;;
  sync) shift; cmd_sync "$@" ;;
  check) shift; cmd_check "$@" ;;
  migrate) shift; cmd_migrate "$@" ;;
  index) shift; cmd_index "$@" ;;
  -h|--help|help) usage ;;
  "") cmd_survey ;;
  *)
    if [ $# -eq 1 ]; then cmd_survey "$1"; else die 4 "unknown command '$1' (try --help)"; fi ;;
esac
