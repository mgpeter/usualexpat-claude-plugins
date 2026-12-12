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
# migrate: the cases in technical-spec section 6

# legacy_tasks <name> <status text> <x|o|s>...: tasks.md with a "> Status:" line, as the legacy template wrote
legacy_tasks() {
  local name="$1" status="$2"; shift 2
  tasks "$name" "$@"
  { printf '# Spec Tasks\n\n> Created: 2026-12-01\n> Status: %s\n\n' "$status"; sed '1,2d' "docs/specs/$name/tasks.md"; } \
    > "docs/specs/$name/tasks.md.new" && mv "docs/specs/$name/tasks.md.new" "docs/specs/$name/tasks.md"
}

# tree_sum: one checksum over every file under docs/
tree_sum() { find docs -type f | LC_ALL=C sort | xargs cat | cksum; }

t "migrate 1: Ready for implementation (reviewed date)"
legacy_spec a "Ready for implementation (reviewed 2026-11-27)"
tasks a o o
run migrate --write
code 0
eq "status" "ready" "$(fm a status)"
eq "approved" "2026-11-27" "$(fm a approved)"
eq "note" "" "$(fm a status_note)"
eq "status_updated" "2026-12-11" "$(fm a status_updated)"
eq "first line" "---" "$(head -n1 docs/specs/a/spec.md)"
file_lacks docs/specs/a/spec.md "> Status:"
file_has docs/specs/a/spec.md "> Created: 2026-12-01"
has "  spec.md   Ready for implementation (reviewed 2026-11-27)"
has "  ->        status: ready  approved: 2026-11-27"

t "migrate 2: Implemented (date)"
legacy_spec a "Implemented (2026-12-10)"
tasks a x
run migrate --write
code 0
eq "status" "done" "$(fm a status)"
eq "completed" "2026-12-10" "$(fm a completed)"
eq "note" "" "$(fm a status_note)"

t "migrate 3: Implemented (date; reviewed date)"
legacy_spec a "Implemented (2026-12-03; reviewed 2026-11-29)"
tasks a x
run migrate --write
eq "status" "done" "$(fm a status)"
eq "completed" "2026-12-03" "$(fm a completed)"
eq "approved" "2026-11-29" "$(fm a approved)"
eq "note" "" "$(fm a status_note)"

t "migrate 4: Implemented, no dates"
legacy_spec a "Implemented"
tasks a x
run migrate --write
eq "status" "done" "$(fm a status)"
eq "completed" "" "$(fm a completed)"
eq "approved" "" "$(fm a approved)"
file_lacks docs/specs/a/spec.md "status_note"

t "migrate 5: In progress (approved date; progress text)"
legacy_spec a "In progress (approved 2026-12-11; tasks 1 to 3 done, ...)"
tasks a x x x o o
run migrate --write
code 0
eq "status" "in-progress" "$(fm a status)"
eq "approved" "2026-12-11" "$(fm a approved)"
eq "started" "" "$(fm a started)"
eq "note" "tasks 1 to 3 done, ..." "$(fm a status_note)"

t "migrate 6: tasks.md Complete (QA text)"
legacy_spec a "Implemented (2026-12-10)"
legacy_tasks a "Complete (QA fixes of 2026-12-10 applied and verified)" x
run migrate --write
code 0
file_lacks docs/specs/a/tasks.md "> Status:"
file_has docs/specs/a/tasks.md "> Created: 2026-12-01"
eq "tasks.md head" "# Spec Tasks||> Created: 2026-12-01||## Tasks" "$(sed -n '1,5p' docs/specs/a/tasks.md | tr '\n' '|' | sed 's/|$//')"
eq "status" "done" "$(fm a status)"
eq "completed" "2026-12-10" "$(fm a completed)"
eq "note" "QA fixes of 2026-12-10 applied and verified" "$(fm a status_note)"
has "  tasks.md  Complete (QA fixes of 2026-12-10 applied and verified)"
lacks "conflict"

t "migrate 7: tasks.md Ready for Implementation (after ...) gives a dependency hint"
legacy_spec a "Ready for implementation (reviewed 2026-11-27)"
legacy_tasks a "Ready for Implementation (after the contract board spec)" o
run migrate --write
code 0
file_lacks docs/specs/a/tasks.md "> Status:"
eq "status" "ready" "$(fm a status)"
eq "note" "after the contract board spec" "$(fm a status_note)"
has "  hint      possible dependency: set depends_on by hand"
has '            note: "after the contract board spec"'

t "migrate 8: tasks.md Complete (date; text) fills an empty completed"
legacy_spec a "Implemented"
legacy_tasks a "Complete (2026-12-10; the owner signed off the final build)" x
run migrate --write
eq "status" "done" "$(fm a status)"
eq "completed" "2026-12-10" "$(fm a completed)"
eq "note" "the owner signed off the final build" "$(fm a status_note)"

t "migrate 8b: tasks.md date does not overwrite spec.md's date"
legacy_spec a "Implemented (2026-12-09)"
legacy_tasks a "Complete (2026-12-09; the owner signed off the final build)" x
run migrate --write
eq "completed" "2026-12-09" "$(fm a completed)"
eq "note" "the owner signed off the final build" "$(fm a status_note)"

t "migrate 9: both lines, approved by the owner, dependency text"
legacy_spec a "Ready for implementation (approved 2026-12-11)"
legacy_tasks a "Ready for implementation (approved by the owner 2026-12-11; runs after repositioning guidance, before cargo mass)" o
run migrate --write
code 0
eq "status" "ready" "$(fm a status)"
eq "approved" "2026-12-11" "$(fm a approved)"
eq "note" "runs after repositioning guidance, before cargo mass" "$(fm a status_note)"
has "possible dependency"

t "migrate 10: Planning in any case"
legacy_spec a "Planning"
legacy_spec b "planning"
legacy_spec c "PLANNING"
run migrate --write
code 0
eq "a" "planning" "$(fm a status)"
eq "b" "planning" "$(fm b status)"
eq "c" "planning" "$(fm c status)"
has "3 specs: 3 mapped, 0 unmapped, 0 already migrated."

for pair in "planned:planning" "Draft:planning" "Proposed:planning" "Ready:ready" "Approved:ready" \
  "In-Progress:in-progress" "WIP:in-progress" "Started:in-progress" "Testing:testing" "QA:testing" \
  "Verifying:testing" "In review:testing" "Complete:done" "Completed:done" "Done:done" "Shipped:done" \
  "On hold:on-hold" "Paused:on-hold" "Parked:on-hold" "Superseded:superseded" "Replaced:superseded" \
  "Obsolete:superseded" "Cancelled:superseded" "Dropped:superseded"; do
  t "migrate head '${pair%%:*}'"
  legacy_spec a "${pair%%:*}"
  tasks a o
  run migrate --write
  code 0
  eq "status" "${pair#*:}" "$(fm a status)"
done

t "migrate 11: head conflict between spec.md and tasks.md, drift reported"
legacy_spec a "Ready"
legacy_tasks a "Complete" x x
run migrate --write
code 0
eq "status" "ready" "$(fm a status)"
has "  conflict  spec.md says ready, tasks.md says done (spec.md wins)"
has "  drift     ticks say in-progress"
file_lacks docs/specs/a/tasks.md "> Status:"
eq "drift not fixed" "ready" "$(fm a status)"

t "migrate 12: unmapped value leaves the files alone and exits 1"
legacy_spec a "Banana (2026-12-01)"
legacy_tasks a "Complete" x
legacy_spec b "Implemented"
tasks b x
spec_before="$(cat docs/specs/a/spec.md)" tasks_before="$(cat docs/specs/a/tasks.md)"
run migrate --write
code 1
has "  unmapped  'banana' is not a known status: files left alone"
has "2 specs: 1 mapped, 1 unmapped, 0 already migrated."
eq "spec.md unchanged" "$spec_before" "$(cat docs/specs/a/spec.md)"
eq "tasks.md unchanged" "$tasks_before" "$(cat docs/specs/a/tasks.md)"
eq "the mapped spec is still written" "done" "$(fm b status)"

t "migrate 13: frontmatter status and no blockquote line is already migrated"
spec a "status: done" "status_updated: 2026-12-01"
tasks a x
before="$(cat docs/specs/a/spec.md)"
run migrate --write
code 0
eq "unchanged" "$before" "$(cat docs/specs/a/spec.md)"
has "1 specs: 0 mapped, 0 unmapped, 1 already migrated."

t "migrate 14: frontmatter status and a leftover blockquote line"
spec a "status: done" "status_updated: 2026-12-01" "completed: 2026-12-01"
printf '> Status: Implemented\n' >> docs/specs/a/spec.md
legacy_tasks a "Complete" x
run migrate --write
code 0
file_lacks docs/specs/a/spec.md "> Status:"
file_lacks docs/specs/a/tasks.md "> Status:"
eq "frontmatter unchanged" "---|status: done|status_updated: 2026-12-01|completed: 2026-12-01|---" \
  "$(sed -n '1,5p' docs/specs/a/spec.md | tr '\n' '|' | sed 's/|$//')"
has "  cleanup   leftover > Status: line in spec.md"
has "  cleanup   leftover > Status: line in tasks.md"
has "1 specs: 0 mapped, 0 unmapped, 1 already migrated."

t "migrate 15: CRLF files stay CRLF"
legacy_spec a "Implemented (2026-12-10)"
legacy_tasks a "Complete" x
for f in spec.md tasks.md; do
  awk '{ printf "%s\r\n", $0 }' "docs/specs/a/$f" > x && mv x "docs/specs/a/$f"
done
run migrate --write
code 0
eq "status" "done" "$(fm a status)"
eq "completed" "2026-12-10" "$(fm a completed)"
for f in spec.md tasks.md; do
  eq "$f every line CRLF" "$(wc -l < "docs/specs/a/$f" | tr -d ' ')" "$(grep -c "$CR\$" "docs/specs/a/$f")"
  file_lacks "docs/specs/a/$f" "> Status:"
done

t "migrate: text after the parenthesis and a date with a comma (A1)"
legacy_spec a "Implemented (2026-12-11), QA fixes 2026-12-12"
legacy_tasks a "Complete" x
legacy_spec b "Implemented (2026-12-09)"
legacy_tasks b "Complete (2026-12-09, with the QA follow-ups below)" x
run migrate --write
eq "a completed" "2026-12-11" "$(fm a completed)"
eq "a note" "QA fixes 2026-12-12" "$(fm a status_note)"
eq "b completed" "2026-12-09" "$(fm b completed)"
eq "b note" "with the QA follow-ups below" "$(fm b status_note)"

t "migrate: unusable dates go into the note (A2)"
legacy_spec a "Ready"
legacy_tasks a "Complete (2026-12-10)" o
legacy_spec b "Implemented (2026-12-09)"
legacy_tasks b "Complete (2026-12-10; implemented 2026-12-09)" x
legacy_spec c "Testing (2026-12-08)"
tasks c x
run migrate --write
eq "a status" "ready" "$(fm a status)"
eq "a completed" "" "$(fm a completed)"
eq "a note" "2026-12-10" "$(fm a status_note)"
eq "b completed" "2026-12-09" "$(fm b completed)"
eq "b note" "2026-12-10" "$(fm b status_note)"
eq "c note" "2026-12-08" "$(fm c status_note)"

t "migrate: only tasks.md has a line, or neither has one (A3)"
spec a
legacy_tasks a "Complete (2026-12-10)" x
spec b
tasks b o
run migrate --write
code 1
eq "a status" "done" "$(fm a status)"
eq "a completed" "2026-12-10" "$(fm a completed)"
has "  unmapped  no > Status: line in spec.md or tasks.md"
eq "b untouched" "" "$(fm b status)"

t "migrate skips loose files and folders without spec.md (A3)"
legacy_spec a "Implemented"
tasks a x
printf '# Design\n\n> Status: Draft\n' > docs/specs/2026-11-25-some-design.md
mkdir -p docs/specs/empty-folder
run migrate --write
code 0
has "1 specs: 1 mapped, 0 unmapped, 0 already migrated."
file_has docs/specs/2026-11-25-some-design.md "> Status: Draft"

t "migrate keeps unknown frontmatter keys, new status keys go first"
mkdir -p docs/specs/a
printf -- '---\ntitle: Alpha\n---\n# Spec Requirements Document\n\n> Spec: a\n> Status: Implemented (2026-12-10)\n' > docs/specs/a/spec.md
tasks a x
run migrate --write
code 0
eq "frontmatter" "---|status: done|status_updated: 2026-12-11|completed: 2026-12-10|title: Alpha|---" \
  "$(sed -n '1,6p' docs/specs/a/spec.md | tr '\n' '|' | sed 's/|$//')"

t "migrate dry run writes nothing and says so"
legacy_spec a "Ready for implementation (reviewed 2026-11-27)"
legacy_tasks a "Ready for Implementation (queued after repositioning guidance and station hulls)" o
legacy_spec b "Implemented"
tasks b x
sum="$(tree_sum)"
run migrate
code 0
eq "tree unchanged" "$sum" "$(tree_sum)"
has "a
  spec.md   Ready for implementation (reviewed 2026-11-27)
  tasks.md  Ready for Implementation (queued after repositioning guidance and station hulls)
  ->        status: ready  approved: 2026-11-27
            note: \"queued after repositioning guidance and station hulls\"
  hint      possible dependency: set depends_on by hand"
has "2 specs: 2 mapped, 0 unmapped, 0 already migrated. Dry run: nothing written (use --write)."
run migrate docs/specs
code 0
eq "tree still unchanged" "$sum" "$(tree_sum)"

t "migrate dry run exits 1 when anything is unmapped"
legacy_spec a "Banana"
run migrate
code 1

t "a second migrate --write reports everything as already migrated"
legacy_spec a "Implemented (2026-12-10)"
legacy_tasks a "Complete" x
legacy_spec b "Ready for implementation (reviewed 2026-11-27)"
tasks b o
run migrate --write
code 0
has "2 specs: 2 mapped, 0 unmapped, 0 already migrated. Changes written."
sum="$(tree_sum)"
run migrate --write
code 0
has "2 specs: 0 mapped, 0 unmapped, 2 already migrated."
eq "second run changed nothing" "$sum" "$(tree_sum)"

t "migrate takes a folder argument before or after --write"
mkdir -p other/specs
legacy_spec a "Implemented"
mv docs/specs/a other/specs/
run migrate --write other/specs
code 0
has "1 specs: 1 mapped"
eq "status" "done" "$(ss get other/specs/a)"
run migrate nowhere --write
code 1
has "no specs folder"

# ---------------------------------------------------------------------------------------------
# index

INDEX_HEAD="| Spec | Status | Tasks |
|---|---|---|"

t "index prints a table linked from the current folder"
spec 2026-12-01-alpha "status: done"
tasks 2026-12-01-alpha x x
spec 2026-12-02-beta "status: ready" 'status_note: "runs after alpha | before gamma"'
tasks 2026-12-02-beta o o o
mkdir -p docs/specs/2026-12-03-gamma
printf '# Spec Requirements Document\n\nNo header.\n' > docs/specs/2026-12-03-gamma/spec.md
legacy_spec 2026-12-04-delta "Implemented"
printf '# Notes\n' > docs/specs/2026-12-05-loose.md
run index
code 0
eq "table" "$INDEX_HEAD
| [2026-12-01-alpha](docs/specs/2026-12-01-alpha/spec.md) | done | 2/2 |
| [2026-12-02-beta](docs/specs/2026-12-02-beta/spec.md) | ready (runs after alpha \\| before gamma) | 0/3 |
| [2026-12-03-gamma](docs/specs/2026-12-03-gamma/spec.md) | none | - |
| [2026-12-04-delta](docs/specs/2026-12-04-delta/spec.md) | legacy | - |" "$OUT"

t "index takes the title from > Spec:"
mkdir -p docs/specs/a
printf -- '---\nstatus: planning\n---\n# Spec Requirements Document\n\n> Spec: Station hulls and safe approach\n> Created: 2026-12-11\n' \
  > docs/specs/a/spec.md
run index docs/specs
code 0
has "| [Station hulls and safe approach](docs/specs/a/spec.md) | planning | - |"

write_readme() {
  printf '# Project\n\nIntro.\n\n<!-- spec-index:start -->\nold table\n<!-- spec-index:end -->\n\nOutro.\n' > "$1"
}

t "index --write replaces the block between the markers, links relative to the file"
spec 2026-12-01-alpha "status: in-progress"
tasks 2026-12-01-alpha x o
write_readme docs/README.md
write_readme README.md
run index --write docs/README.md
code 0
eq "docs/README.md" "# Project||Intro.||<!-- spec-index:start -->|$(echo "$INDEX_HEAD" | tr '\n' '|')| [2026-12-01-alpha](specs/2026-12-01-alpha/spec.md) | in-progress | 1/2 ||<!-- spec-index:end -->||Outro." \
  "$(tr '\n' '|' < docs/README.md | sed 's/|$//')"
run index docs/specs --write README.md
code 0
file_has README.md "| [2026-12-01-alpha](docs/specs/2026-12-01-alpha/spec.md) | in-progress | 1/2 |"
file_lacks README.md "old table"
file_has README.md "Outro."

t "index --check passes when current and fails after a change"
spec a "status: ready"
tasks a o
write_readme README.md
run index --check README.md
code 1
has "out of date"
run index --write README.md
code 0
run index --check README.md
code 0
has "up to date"
run set a in-progress
run index --check README.md
code 1
has "index --write"

t "index --write and --check keep CRLF and need the markers"
spec a "status: ready"
tasks a o
write_readme README.md
awk '{ printf "%s\r\n", $0 }' README.md > x && mv x README.md
run index --write README.md
code 0
eq "every line CRLF" "$(wc -l < README.md | tr -d ' ')" "$(grep -c "$CR\$" README.md)"
run index --check README.md
code 0
printf '# No markers\n' > NOMARK.md
before="$(cat NOMARK.md)"
run index --write NOMARK.md
code 1
has "<!-- spec-index:start -->"
eq "unchanged" "$before" "$(cat NOMARK.md)"
run index --check NOMARK.md
code 1
run index --write missing.md
code 1

# ---------------------------------------------------------------------------------------------
# end to end: solar-system-operator's specs (headers and tick lines only)

t "end to end: migrate --write, sync --all, then check is clean"
cp -R "$ROOT/tests/ue-specs/fixtures/solar-system-operator/." docs/specs/
run migrate
code 0
has "19 specs: 19 mapped, 0 unmapped, 0 already migrated. Dry run"
run migrate --write
code 0
has "19 specs: 19 mapped, 0 unmapped, 0 already migrated. Changes written."
eq "no legacy lines left" "" "$(grep -rl '^> Status:' docs/specs || true)"
eq "distress status" "ready" "$(fm distress-calls status)"
eq "distress approved" "2026-11-27" "$(fm distress-calls approved)"
eq "distress note" "Phase 2, after the NPC traffic spec" "$(fm distress-calls status_note)"
eq "repositioning status" "done" "$(fm repositioning-guidance status)"
eq "repositioning completed" "2026-12-11" "$(fm repositioning-guidance completed)"
eq "repositioning approved" "2026-12-11" "$(fm repositioning-guidance approved)"
eq "repositioning note" "QA fixes 2026-12-11" "$(fm repositioning-guidance status_note)"
eq "seamless approved" "2026-11-29" "$(fm seamless-map status_note)$(fm seamless-map approved)"
eq "cargo note" "QA fixes 2026-12-12" "$(fm cargo-mass status_note)"
eq "proof note" "the owner signed off the final build" "$(fm proof-of-concept status_note)"
run sync --all
code 0
run check
code 0
has "checked 19 specs, 0 findings"
run migrate --write
code 0
has "19 specs: 0 mapped, 0 unmapped, 19 already migrated."

# ---------------------------------------------------------------------------------------------
# touchpoints: commands, skills and agents set status only through the script

PLUGIN="$ROOT/plugins/ue-specs"
DOCS="$(cd "$PLUGIN" && find commands skills agents README.md -name '*.md' | LC_ALL=C sort)"

t "no ue-specs command, skill or agent writes a > Status: line"
for f in $DOCS; do
  hits="$(grep -nE '^[[:space:]]*>[[:space:]]*Status:' "$PLUGIN/$f" || true)"
  eq "$f" "" "$hits"
done

t "nothing names the old script path"
for f in $DOCS; do
  hits="$(grep -n 'batch/scripts' "$PLUGIN/$f" || true)"
  eq "$f" "" "$hits"
done
eq "old script deleted" "no" "$([ -e "$PLUGIN/skills/batch/scripts/spec-status.sh" ] && echo yes || echo no)"

t "every script path the docs name exists"
paths=0
for f in $DOCS; do
  dir="$(dirname "$PLUGIN/$f")"
  # $BASE is the skill's folder; ${CLAUDE_PLUGIN_ROOT} and any other variable stand for the plugin root
  for p in $(grep -oE '(\$\{?[A-Za-z_]+\}?)?[A-Za-z0-9_./-]*scripts/[A-Za-z0-9_.-]+\.sh' "$PLUGIN/$f" | sort -u); do
    case "$p" in
      '$BASE/'*) target="$dir/${p#\$BASE/}" ;;
      '$'*/*) target="$PLUGIN/${p#*/}" ;;
      skills/*) target="$PLUGIN/$p" ;;
      *) target="$dir/$p" ;;
    esac
    paths=$((paths + 1))
    if [ -f "$target" ]; then ok; else bad "$f names $p, which resolves to $target and does not exist"; fi
  done
done
if [ "$paths" -ge 3 ]; then ok; else bad "expected the docs to name the script at least 3 times, found $paths"; fi

t "every status touchpoint calls the script"
for f in commands/create-spec.md commands/execute-tasks.md skills/batch/SKILL.md agents/batch-runner.md \
  skills/spec-status/SKILL.md README.md; do
  if [ -f "$PLUGIN/$f" ] && grep -qE 'spec-status\.sh|ue-specs:spec-status' "$PLUGIN/$f"; then ok
  else bad "$f does not call spec-status.sh or the ue-specs:spec-status skill"
  fi
done
for pair in "commands/create-spec.md:set <spec> planning" "commands/create-spec.md:set <spec> ready" \
  "commands/execute-tasks.md:set <spec> in-progress" "commands/execute-tasks.md:sync <spec>" \
  "commands/execute-tasks.md:set <spec> done" "agents/batch-runner.md:set <spec> planning" \
  "agents/batch-runner.md:set <spec> in-progress" "agents/batch-runner.md:sync <spec>" \
  "skills/batch/SKILL.md:set <spec> done" "skills/batch/SKILL.md:set <spec> ready" \
  "skills/batch/SKILL.md:set <spec> in-progress" "skills/batch/SKILL.md:sync <spec>"; do
  f="${pair%%:*}" call="${pair#*:}"
  if grep -qF -- "$call" "$PLUGIN/$f"; then ok; else bad "$f does not run '$call'"; fi
done

t "the spec-status skill documents the enum and every subcommand"
for word in planning ready in-progress testing done on-hold superseded \
  survey get set sync check migrate index resume --force --note --by --keep-note; do
  if grep -qF -- "$word" "$PLUGIN/skills/spec-status/SKILL.md" 2>/dev/null; then ok
  else bad "skills/spec-status/SKILL.md does not mention '$word'"
  fi
done

# ---------------------------------------------------------------------------------------------

echo
echo "$PASS passed, $FAILED failed"
[ "$FAILED" -eq 0 ]
