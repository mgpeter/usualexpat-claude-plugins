#!/usr/bin/env bash
# Checks that the ue-specs batch guidance states the commit and status cadence and the
# workflow conventions ue-workflows reads (docs/specs/2026-12-16-workflow-view-mod, task 4).
#
# Usage: bash tests/ue-specs/batch-docs.test.sh
set -u

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SPECS="$ROOT/plugins/ue-specs"
SKILL="$SPECS/skills/batch/SKILL.md"
RUNNER="$SPECS/agents/batch-runner.md"
EXECUTE="$SPECS/commands/execute-tasks.md"
GUIDE="$SPECS/skills/batch/references/batch-workflow.md"
WORKFLOWS="$ROOT/plugins/ue-workflows"
PASS=0 FAILED=0 CURRENT=""

ok()  { PASS=$((PASS + 1)); }
bad() { FAILED=$((FAILED + 1)); printf 'FAIL [%s] %s\n' "$CURRENT" "$*"; }
t()   { CURRENT="$1"; }
exists()   { if [ -f "$1" ]; then ok; else bad "$1 is missing"; fi; }
file_has() { if [ -f "$1" ] && grep -qF -- "$2" "$1"; then ok; else bad "$(basename "$1") lacks '$2'"; fi; }

t "the batch runner syncs after every tick and commits per parent task"
file_has "$RUNNER" 'after every tick'
file_has "$RUNNER" 'run `spec-status.sh sync <spec>` after every tick (sub-task or parent)'
file_has "$RUNNER" 'commit after each parent task'

t "execute-tasks syncs after every tick"
file_has "$EXECUTE" 'spec-status.sh sync <spec> after every tick'

t "the batch skill states the cadence and links the workflow guide"
file_has "$SKILL" 'after every tick'
file_has "$SKILL" 'commit per parent task'
file_has "$SKILL" 'references/batch-workflow.md'
file_has "$SKILL" 'meta.plan'

t "the batch workflow guide covers plan, specs, commits, gate and probes"
exists "$GUIDE"
for phrase in 'meta.phases' 'meta.plan' 'args.specs[].dir' '/ue-specs:execute-tasks' 'after every tick' \
  'commit per parent task' 'gate' 'meta.probes' 'export const meta'; do
  file_has "$GUIDE" "$phrase"
done

t "ue-specs is 2.1.0"
if [ "$(jq -r .version "$SPECS/.claude-plugin/plugin.json")" = "2.1.0" ]; then ok; else bad "ue-specs version is not 2.1.0"; fi

t "the marketplace and the root README list ue-workflows"
if jq -e '.plugins[] | select(.name == "ue-workflows" and .source == "./plugins/ue-workflows")' "$ROOT/.claude-plugin/marketplace.json" >/dev/null; then ok; else bad "marketplace.json does not list ue-workflows"; fi
file_has "$ROOT/README.md" 'ue-workflows'

t "the ue-workflows README documents the view and the conventions"
exists "$WORKFLOWS/README.md"
for phrase in '/workflow-info' 'meta.plan' 'meta.probes' 'oo-phase2-batch' 'never'; do
  file_has "$WORKFLOWS/README.md" "$phrase"
done

t "CI validates every plugin and runs the ue-workflows tests"
file_has "$ROOT/.github/workflows/ci.yml" 'claude plugin validate "$dir" --strict'
file_has "$ROOT/.github/workflows/ci.yml" 'claude plugin test plugins/ue-workflows'
file_has "$ROOT/.github/workflows/ci.yml" 'bash tests/ue-specs/batch-docs.test.sh'

echo "$PASS passed, $FAILED failed"
[ "$FAILED" -eq 0 ]
