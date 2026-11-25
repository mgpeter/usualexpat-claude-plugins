#!/usr/bin/env bash
# Build one zip per plugin for upload to Claude Cowork (Customize > Plugins > Upload plugin).
#
# Usage: scripts/package.sh [plugin ...]     (no arguments: every plugin under plugins/)
#
# Each zip holds the plugin folder's contents at its root, so .claude-plugin/plugin.json
# sits at the top level as Cowork expects. Output: dist/<plugin>-<version>.zip
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
dist="$root/dist"
mkdir -p "$dist"

if [ "$#" -eq 0 ]; then
  set -- $(cd "$root/plugins" && ls -d */ | tr -d /)
fi

for plugin in "$@"; do
  dir="$root/plugins/$plugin"
  manifest="$dir/.claude-plugin/plugin.json"
  [ -f "$manifest" ] || { echo "no plugin at $dir" >&2; exit 1; }
  version="$(jq -r '.version // empty' "$manifest")"
  [ -n "$version" ] || { echo "$plugin: plugin.json has no version" >&2; exit 1; }
  out="$dist/$plugin-$version.zip"
  rm -f "$out"
  (cd "$dir" && zip -qrX "$out" . -x '*.DS_Store')
  echo "$out"
done
