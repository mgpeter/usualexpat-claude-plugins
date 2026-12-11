#!/usr/bin/env bash
# Tests for plugins/ue-specs/skills/spec-status/scripts/spec-status.sh
#
# Usage: bash tests/ue-specs/spec-status.test.sh
#        TEST_BASH=/bin/bash bash tests/ue-specs/spec-status.test.sh   (run the script under bash 3.2)
set -u

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SCRIPT="$ROOT/plugins/ue-specs/skills/spec-status/scripts/spec-status.sh"
export SPEC_STATUS_TODAY=2026-12-11
unset SPEC_STATUS_DIR
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
PASS=0 FAILED=0 N=0 CURRENT="" OUT="" CODE=0
CR="$(printf '\r')"

ss()   { "${TEST_BASH:-bash}" "$SCRIPT" "$@"; }
run()  { OUT="$(ss "$@" 2>&1)"; CODE=$?; }
ok()   { PASS=$((PASS + 1)); }
bad()  { FAILED=$((FAILED + 1)); printf 'FAIL [%s] %s\n' "$CURRENT" "$*"; }
eq()   { if [ "$2" = "$3" ]; then ok; else bad "$1: expected '$2', got '$3'"; fi; }
code() { if [ "$CODE" = "$1" ]; then ok; else bad "exit $CODE, expected $1. Output: $OUT"; fi; }
has()  { case "$OUT" in *"$1"*) ok ;; *) bad "output lacks '$1'. Output: $OUT" ;; esac; }
lacks() { case "$OUT" in *"$1"*) bad "output has '$1'. Output: $OUT" ;; *) ok ;; esac; }
fm()   { ss get "$1" "$2" 2>/dev/null; }
file_has()   { if grep -qF -- "$2" "$1"; then ok; else bad "$1 lacks '$2'"; fi; }
file_lacks() { if grep -qF -- "$2" "$1"; then bad "$1 has '$2'"; else ok; fi; }

# t <name>: start a test in a fresh project folder
t() { CURRENT="$1"; N=$((N + 1)); R="$WORK/$N"; mkdir -p "$R/docs/specs"; cd "$R" || exit 1; }

# spec <name> [frontmatter line...]: spec.md with a blockquote header, frontmatter only when lines are given
spec() {
  local name="$1"; shift
  mkdir -p "docs/specs/$name"
  {
    if [ $# -gt 0 ]; then echo ---; printf '%s\n' "$@"; echo ---; fi
    printf '# Spec Requirements Document\n\n> Spec: %s\n> Created: 2026-12-01\n\n## Overview\n\nText.\n' "$name"
  } > "docs/specs/$name/spec.md"
}

# legacy_spec <name> <status text>: spec.md with a "> Status:" line and no frontmatter
legacy_spec() {
  mkdir -p "docs/specs/$1"
  printf '# Spec Requirements Document\n\n> Spec: %s\n> Created: 2026-12-01\n> Status: %s\n\n## Overview\n' "$1" "$2" \
    > "docs/specs/$1/spec.md"
}

# tasks <name> <x|o|s>...: one parent task per argument with one sub-task.
#   x = both ticked, o = neither ticked, s = sub-task ticked, parent not
tasks() {
  local name="$1" i=0 m p s; shift
  {
    printf '# Spec Tasks\n\n## Tasks\n\n'
    for m in "$@"; do
      i=$((i + 1))
      case "$m" in x) p=x s=x ;; s) p=' ' s=x ;; *) p=' ' s=' ' ;; esac
      printf -- '- [%s] %s. Task %s\n  - [%s] %s.1 Sub-task\n\n' "$p" "$i" "$i" "$s" "$i"
    done
  } > "docs/specs/$name/tasks.md"
}

# ---------------------------------------------------------------------------------------------
# set: values, normalisation, errors

t "set planning on a spec with no frontmatter creates it at the top"
spec a
run set a planning
code 0
has "a: none -> planning"
eq "first line" "---" "$(head -n1 docs/specs/a/spec.md)"
eq "status" "planning" "$(fm a status)"
eq "status_updated" "2026-12-11" "$(fm a status_updated)"
file_has docs/specs/a/spec.md "# Spec Requirements Document"
file_has docs/specs/a/spec.md "> Created: 2026-12-01"

for pair in "Planning:planning" "PLANNING:planning" " planning :planning" "Draft:planning" "drafting:planning" \
  "Ready:ready" "IN PROGRESS:in-progress" "in_progress:in-progress" "In-Progress:in-progress" \
  "inprogress:in-progress" "wip:in-progress" "started:in-progress" "Testing:testing" "QA:testing" \
  "verifying:testing" "Done:done" "complete:done" "Completed:done" "implemented:done" "shipped:done" \
  "On Hold:on-hold" "on_hold:on-hold" "hold:on-hold" "onhold:on-hold" "paused:on-hold" \
  "Superseded:superseded" "replaced:superseded"; do
  t "set normalises '${pair%%:*}'"
  spec a
  run set a "${pair%%:*}" --force --note "test"
  code 0
  eq "status" "${pair#*:}" "$(fm a status)"
done

for value in "Implemented (2026-12-10)" "finished" "" "in progress now" "ready!"; do
  t "set rejects '$value'"
  spec a "status: ready" "status_updated: 2026-12-01"
  tasks a o
  before="$(cat docs/specs/a/spec.md)"
  run set a "$value"
  code 2
  has "is not a status"
  has "Valid: planning, ready, in-progress, testing, done, on-hold, superseded."
  has "Put detail in --note."
  eq "file unchanged" "$before" "$(cat docs/specs/a/spec.md)"
done

# ---------------------------------------------------------------------------------------------
# set: legal transitions and their guards

t "planning -> ready stamps approved"
spec a "status: planning"
tasks a o o
run set a ready
code 0
has "a: planning -> ready"
eq "status" "ready" "$(fm a status)"
eq "approved" "2026-12-11" "$(fm a approved)"

t "planning -> ready needs tasks.md"
spec a "status: planning"
run set a ready
code 2
has "tasks.md"
eq "status" "planning" "$(fm a status)"

t "planning -> ready needs a parent task"
spec a "status: planning"
printf '# Spec Tasks\n\nNothing yet.\n' > docs/specs/a/tasks.md
run set a ready
code 2
has "no parent tasks"

t "ready -> planning when nothing is ticked"
spec a "status: ready" "approved: 2026-12-01"
tasks a o o
run set a planning
code 0
eq "status" "planning" "$(fm a status)"

t "ready -> planning refused once work started"
spec a "status: ready"
tasks a s o
run set a planning
code 2
has "ticked"

t "ready -> in-progress stamps started"
spec a "status: ready"
tasks a o o
run set a in-progress
code 0
eq "status" "in-progress" "$(fm a status)"
eq "started" "2026-12-11" "$(fm a started)"

t "ready -> in-progress needs tasks.md"
spec a "status: ready"
run set a in-progress
code 2
has "no tasks.md"

t "in-progress -> testing when every parent is ticked"
spec a "status: in-progress" "started: 2026-12-01"
tasks a x x
run set a testing
code 0
eq "status" "testing" "$(fm a status)"

t "in-progress -> testing refused with an unticked parent"
spec a "status: in-progress"
tasks a x o
run set a testing
code 2
has "1 of 2 parent tasks ticked"

t "testing -> done stamps completed (no git)"
spec a "status: testing"
tasks a x x
run set a done
code 0
eq "status" "done" "$(fm a status)"
eq "completed" "2026-12-11" "$(fm a completed)"

t "testing -> done refused with an unticked parent"
spec a "status: testing"
tasks a x o
run set a done
code 2
has "1 of 2 parent tasks ticked"

t "testing -> done refused with uncommitted changes, allowed once committed"
spec a "status: testing"
tasks a x x
git init -q . && git add -A && git -c user.name=t -c user.email=t@t commit -qm init
echo "change" >> docs/specs/a/tasks.md
run set a done
code 2
has "uncommitted"
git add -A && git -c user.name=t -c user.email=t@t commit -qm change
run set a done
code 0
eq "status" "done" "$(fm a status)"

t "testing -> in-progress when a parent is unticked"
spec a "status: testing" "started: 2026-12-01"
tasks a x o
run set a in-progress
code 0
eq "status" "in-progress" "$(fm a status)"
eq "started kept" "2026-12-01" "$(fm a started)"

t "testing -> in-progress with every parent ticked needs a note"
spec a "status: testing"
tasks a x x
run set a in-progress
code 2
has "--note"
run set a in-progress --note "suite failed: 2 tests"
code 0
eq "status" "in-progress" "$(fm a status)"
eq "note" "suite failed: 2 tests" "$(fm a status_note)"

t "done -> in-progress reopens and removes completed"
spec a "status: done" "completed: 2026-12-05"
tasks a x x o
run set a in-progress
code 0
eq "status" "in-progress" "$(fm a status)"
eq "completed" "" "$(fm a completed)"

t "done -> in-progress refused with every parent ticked"
spec a "status: done"
tasks a x x
run set a in-progress
code 2

for from in planning ready in-progress testing; do
  t "$from -> on-hold with a note records held_from"
  spec a "status: $from"
  tasks a s o
  run set a on-hold --note "waiting on the contract board"
  code 0
  eq "status" "on-hold" "$(fm a status)"
  eq "held_from" "$from" "$(fm a held_from)"
  eq "note" "waiting on the contract board" "$(fm a status_note)"
done

t "on-hold needs a note"
spec a "status: ready"
tasks a o
run set a on-hold
code 2
has "--note"

t "on-hold refused from done"
spec a "status: done"
tasks a x
run set a on-hold --note "x"
code 2
has "cannot move from done to on-hold"

t "resume returns to held_from"
spec a "status: on-hold" "status_note: \"waiting\"" "held_from: ready"
tasks a o
run set a resume
code 0
has "a: on-hold -> ready"
eq "status" "ready" "$(fm a status)"
eq "held_from" "" "$(fm a held_from)"
eq "note cleared" "" "$(fm a status_note)"

t "resume refused when not on hold"
spec a "status: ready"
tasks a o
run set a resume
code 2

t "superseded with --by"
spec a "status: ready"
spec b "status: planning"
tasks a o
run set a superseded --by b
code 0
eq "status" "superseded" "$(fm a status)"
eq "superseded_by" "b" "$(fm a superseded_by)"

t "superseded with a note only"
spec a "status: in-progress"
run set a superseded --note "dropped: out of scope"
code 0
eq "status" "superseded" "$(fm a status)"

t "superseded needs --by or --note"
spec a "status: ready"
run set a superseded
code 2

t "nothing leaves superseded without --force"
spec a "status: superseded"
run set a planning
code 2

for pair in "none:ready" "planning:in-progress" "planning:done" "ready:testing" "ready:done" \
  "in-progress:done" "in-progress:ready" "done:testing"; do
  from="${pair%%:*}" to="${pair#*:}"
  t "illegal: $from -> $to"
  if [ "$from" = none ]; then spec a; else spec a "status: $from"; fi
  tasks a x x
  run set a "$to"
  code 2
  has "cannot move from $from to $to"
  has "--force"
done

t "--force needs a note"
spec a "status: planning"
run set a done --force
code 2
has "--note"

t "--force --note allows any move"
spec a "status: planning"
run set a done --force --note "repaired by hand"
code 0
eq "status" "done" "$(fm a status)"
eq "completed" "2026-12-11" "$(fm a completed)"

# ---------------------------------------------------------------------------------------------
# set: notes, unknown keys, formatting

t "a note is cleared on the next change unless kept"
spec a "status: planning"
tasks a o
run set a ready --note "approved by the owner"
eq "note" "approved by the owner" "$(fm a status_note)"
file_has docs/specs/a/spec.md 'status_note: "approved by the owner"'
run set a in-progress --keep-note
eq "note kept" "approved by the owner" "$(fm a status_note)"
run set a on-hold --note "paused"
run set a resume
eq "note cleared" "" "$(fm a status_note)"
file_lacks docs/specs/a/spec.md "status_note"

t "a note with quotes and backslashes round-trips"
spec a "status: planning"
tasks a o
run set a ready --note 'said "go" at C:\repo'
code 0
eq "note" 'said "go" at C:\repo' "$(fm a status_note)"

t "setting the same status updates the note only"
spec a "status: ready" "status_updated: 2026-12-01" "approved: 2026-12-01"
tasks a o
run set a ready --note "queued next"
code 0
has "unchanged"
eq "note" "queued next" "$(fm a status_note)"
eq "approved kept" "2026-12-01" "$(fm a approved)"

t "unknown keys stay where they were"
spec a "title: Alpha" "status: planning" "owner: piotr"
tasks a o
run set a ready
code 0
eq "frontmatter" "---|title: Alpha|status: ready|status_updated: 2026-12-11|approved: 2026-12-11|owner: piotr|---" \
  "$(sed -n '1,7p' docs/specs/a/spec.md | tr '\n' '|' | sed 's/|$//')"

t "new keys go in canonical order"
spec a "status: ready" "depends_on: [b]"
tasks a o
run set a in-progress
eq "frontmatter" "---|status: in-progress|status_updated: 2026-12-11|started: 2026-12-11|depends_on: [b]|---" \
  "$(sed -n '1,6p' docs/specs/a/spec.md | tr '\n' '|' | sed 's/|$//')"

t "CRLF files stay CRLF"
spec a "status: planning"
tasks a o
awk '{ printf "%s\r\n", $0 }' docs/specs/a/spec.md > x && mv x docs/specs/a/spec.md
run set a ready
code 0
eq "status" "ready" "$(fm a status)"
eq "every line CRLF" "$(wc -l < docs/specs/a/spec.md | tr -d ' ')" "$(grep -c "$CR\$" docs/specs/a/spec.md)"

t "file mode is kept"
spec a "status: planning"
tasks a o
chmod 644 docs/specs/a/spec.md
run set a ready
eq "mode" "-rw-r--r--" "$(ls -l docs/specs/a/spec.md | cut -c1-10)"
eq "no temp files left" "" "$(ls -A docs/specs/a | grep spec-status || true)"

t "set refuses a legacy spec without --force"
legacy_spec a "Ready for implementation"
tasks a s
run set a in-progress
code 2
has "migrate"

t "set --force on a legacy spec writes frontmatter and drops the old lines"
legacy_spec a "Ready for implementation"
tasks a s
printf '# Spec Tasks\n\n> Status: Ready\n\n## Tasks\n\n- [ ] 1. One\n' > docs/specs/a/tasks.md
run set a in-progress --force --note "fixed by hand"
code 0
eq "status" "in-progress" "$(fm a status)"
file_lacks docs/specs/a/spec.md "> Status:"
file_lacks docs/specs/a/tasks.md "> Status:"
eq "tasks.md" "# Spec Tasks||## Tasks||- [ ] 1. One" "$(tr '\n' '|' < docs/specs/a/tasks.md | sed 's/|$//')"

t "spec names resolve by path, folder name or unique part"
spec 2026-12-11-station-hulls "status: planning"
spec 2026-12-11-station-cargo "status: planning"
tasks 2026-12-11-station-hulls o
run set hulls ready
code 0
eq "status" "ready" "$(fm hulls status)"
run get docs/specs/2026-12-11-station-hulls/
code 0
run get docs/specs/2026-12-11-station-hulls/spec.md
code 0
run get station
code 4
has "matches 2 specs"
run get nothing-like-it
code 4
SPEC_STATUS_DIR=docs/specs run get hulls
code 0

# ---------------------------------------------------------------------------------------------
# get

t "get prints the status or a key"
spec a "status: testing" 'status_note: "QA left"'
run get a
code 0
eq "status" "testing" "$OUT"
run get a status_note
eq "note" "QA left" "$OUT"
run get a approved
code 0
eq "missing key" "" "$OUT"

t "get exits 3 without a frontmatter status"
legacy_spec a "Planning"
run get a
code 3

# ---------------------------------------------------------------------------------------------
# sync

t "sync: ready with a ticked sub-task -> in-progress"
spec a "status: ready"
tasks a s o
run sync a
code 0
has "a: ready -> in-progress"
eq "status" "in-progress" "$(fm a status)"

t "sync: ready with everything ticked -> testing in two steps"
spec a "status: ready"
tasks a x x
run sync a
has "a: ready -> in-progress"
has "a: in-progress -> testing"
eq "status" "testing" "$(fm a status)"

t "sync: in-progress with every parent ticked -> testing"
spec a "status: in-progress"
tasks a x x
run sync a
eq "status" "testing" "$(fm a status)"

t "sync: testing with an unticked parent -> in-progress"
spec a "status: testing"
tasks a x o
run sync a
eq "status" "in-progress" "$(fm a status)"

t "sync: done with a follow-up task -> in-progress"
spec a "status: done" "completed: 2026-12-05"
tasks a x x o
run sync a
eq "status" "in-progress" "$(fm a status)"
eq "completed" "" "$(fm a completed)"

t "sync never writes done"
spec a "status: testing"
tasks a x x
run sync a
code 0
eq "status" "testing" "$(fm a status)"
has "no change"

for from in planning on-hold superseded; do
  t "sync leaves $from alone"
  spec a "status: $from"
  tasks a x o
  run sync a
  code 0
  eq "status" "$from" "$(fm a status)"
done

t "sync --all moves every spec and skips legacy ones"
spec a "status: ready"
tasks a s
spec b "status: in-progress"
tasks b x
legacy_spec c "Ready"
tasks c x
run sync --all
code 0
has "a: ready -> in-progress"
has "b: in-progress -> testing"
eq "a" "in-progress" "$(fm a status)"
eq "b" "testing" "$(fm b status)"
file_has docs/specs/c/spec.md "> Status: Ready"

# ---------------------------------------------------------------------------------------------
# check

t "check passes a clean folder"
spec a "status: ready"
tasks a o
spec b "status: in-progress"
tasks b x o
spec c "status: done"
tasks c x
spec d "status: planning"
run check
code 0
has "checked 4 specs, 0 findings"

t "check reports each finding"
legacy_spec legacy "Implemented"
spec nostatus
spec invalid "status: finished"
spec planned "status: planning"
tasks planned s
spec ready "status: ready"
tasks ready s
spec progress "status: in-progress"
tasks progress x x
spec testing "status: testing"
tasks testing x o
spec doneopen "status: done"
tasks doneopen x o
spec oldline "status: ready"
tasks oldline o
printf '> Status: Ready\n' >> docs/specs/oldline/spec.md
spec oldtasks "status: ready"
printf '# Spec Tasks\n\n> Status: Ready\n\n- [ ] 1. One\n' > docs/specs/oldtasks/tasks.md
spec notasks "status: in-progress"
spec deps "status: ready" "depends_on: [planned, missing-spec]"
tasks deps o
run check
code 1
has "legacy	legacy status line, run migrate"
has "nostatus	no status"
has "invalid	invalid status 'finished'"
has "planned	ticks say work has started"
has "ready	ticks say in-progress"
has "progress	ticks say testing"
has "testing	ticks say in-progress"
has "doneopen	ticks say in-progress"
has "oldline	legacy line in spec.md"
has "oldtasks	legacy line in tasks.md"
has "notasks	no tasks.md"
has "deps	depends_on: missing-spec not found"
lacks "deps	depends_on: planned"
has "checked 12 specs, 12 findings"

t "check takes a folder argument"
mkdir -p other/specs
spec a "status: planning"
mv docs/specs/a other/specs/
run check other/specs
code 0
has "checked 1 specs, 0 findings"

# ---------------------------------------------------------------------------------------------
# survey

t "survey columns, legacy and drifted specs, waiting_on"
spec 2026-12-01-base "status: done"
tasks 2026-12-01-base x
spec 2026-12-02-next "status: ready" "depends_on: [2026-12-01-base, 2026-12-03-legacy]"
tasks 2026-12-02-next s o
legacy_spec 2026-12-03-legacy "Ready for implementation (reviewed 2026-11-27)"
spec 2026-12-04-empty "status: planning"
run survey
code 0
eq "header" "spec	status	drift	progress	tasks	subtasks	blocked	parked	open_asm	high_asm	waiting_on	last_change" \
  "$(printf '%s\n' "$OUT" | head -n1)"
has "2026-12-01-base	done	-	all	1/1	1/1	0	0	0	0	-	uncommitted"
has "2026-12-02-next	ready	ticks say in-progress	some	0/2	1/2	0	0	0	0	2026-12-03-legacy	uncommitted"
has "2026-12-03-legacy	legacy	legacy status line, run migrate	no-tasks	0/0	0/0	0	0	0	0	-	uncommitted"
has "2026-12-04-empty	planning	-	no-tasks	0/0	0/0	0	0	0	0	-	uncommitted"

t "bare form is the survey"
spec a "status: ready"
tasks a o
survey="$(ss survey)"
eq "no argument" "$survey" "$(ss)"
eq "folder argument" "$survey" "$(ss docs/specs)"
run nowhere/specs
code 1
has "no specs folder"

t "survey counts blocked, parked and assumptions"
spec a "status: in-progress"
printf -- '- [x] 1. One\n- [ ] 2. Two ⚠️ Blocking issue: x\n- [ ] 3. Three ⏸ Parked: needs answer to A1\n' \
  > docs/specs/a/tasks.md
printf '# Assumptions\n\n## A1 · open · high\n\n## A2 · open · low\n\n## A3 · accepted · low\n' \
  > docs/specs/a/assumptions.md
run survey
has "a	in-progress	-	some	1/3	0/0	1	1	2	1	-	uncommitted"

# ---------------------------------------------------------------------------------------------

echo
echo "$PASS passed, $FAILED failed"
[ "$FAILED" -eq 0 ]
