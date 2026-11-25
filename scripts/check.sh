#!/usr/bin/env bash
# Repository checks that `claude plugin validate` does not make.
#
# Usage: scripts/check.sh [base-ref]
#
#   1. marketplace.json lists exactly the folders under plugins/, each at ./plugins/<name>,
#      and each folder's plugin.json name matches its folder.
#   2. No plugin has a top-level bin/ (Cowork refuses to install one).
#   3. Versions live in plugin.json only, never in a marketplace entry.
#   4. With a base ref: every plugin that changed since the base has a new version.
#      Claude Code only offers an update when the version string changes.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"
base="${1:-}"
fail=0
err() { echo "error: $*" >&2; fail=1; }

market=".claude-plugin/marketplace.json"
listed="$(jq -r '.plugins[].name' "$market" | sort)"
folders="$(ls -d plugins/*/ | xargs -n1 basename | sort)"
[ "$listed" = "$folders" ] || err "marketplace.json lists [$(echo $listed)] but plugins/ holds [$(echo $folders)]"

for plugin in $folders; do
  source="$(jq -r --arg n "$plugin" '.plugins[] | select(.name == $n) | .source' "$market")"
  [ "$source" = "./plugins/$plugin" ] || err "$plugin: marketplace source is '$source', expected ./plugins/$plugin"
  name="$(jq -r '.name' "plugins/$plugin/.claude-plugin/plugin.json")"
  [ "$name" = "$plugin" ] || err "$plugin: plugin.json name is '$name'"
  [ ! -e "plugins/$plugin/bin" ] || err "$plugin: has a top-level bin/, which Cowork refuses"
done

jq -e '[.plugins[] | select(has("version"))] | length == 0' "$market" >/dev/null \
  || err "marketplace.json entries must not carry a version; set it in plugin.json"

if [ -n "$base" ] && ! printf '%s' "$base" | grep -qE '^0+$'; then
  if git cat-file -e "$base^{commit}" 2>/dev/null; then
    for plugin in $folders; do
      git diff --quiet "$base" HEAD -- "plugins/$plugin" && continue
      old="$(git show "$base:plugins/$plugin/.claude-plugin/plugin.json" 2>/dev/null | jq -r '.version // empty' || true)"
      [ -n "$old" ] || continue  # new plugin
      new="$(jq -r '.version' "plugins/$plugin/.claude-plugin/plugin.json")"
      [ "$old" != "$new" ] || err "$plugin changed since $base but its version is still $new; bump it in plugin.json"
    done
  else
    echo "note: base $base not available, skipping the version-bump check" >&2
  fi
fi

[ "$fail" -eq 0 ] && echo "checks passed"
exit "$fail"
