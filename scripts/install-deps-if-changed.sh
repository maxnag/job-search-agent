#!/bin/sh
# Runs pnpm install when the dependency manifests differ between two revisions.
# Usage: install-deps-if-changed.sh <old-rev> <new-rev>

old_rev="$1"
new_rev="$2"
null_sha="0000000000000000000000000000000000000000"

if [ -z "$old_rev" ] || [ "$old_rev" = "$null_sha" ]; then
  exit 0
fi

if git diff --quiet "$old_rev" "$new_rev" -- pnpm-lock.yaml pnpm-workspace.yaml ':(glob)**/package.json'; then
  exit 0
fi

echo "Dependencies changed, running pnpm install"
pnpm install
