#!/usr/bin/env bash
# Full, untruncated output of the twins validator (the gate itself cuts its list at 40 lines).
# usage (repo root): bash _internal/i18n/batch/val-full.sh > /tmp/val.txt 2>&1 ; head -8 /tmp/val.txt
# First lines = totals per locale. Compare with the baseline in _internal/streams/STREAM-3-i18n.md §2.3/§11.
set -e
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
TMP="$ROOT/_internal/hub-i18n/.val-full.tmp.mjs"
sed -e "s#path.resolve(import.meta.dirname, '../..')#'$ROOT'#" \
    -e "s#warns.slice(0, QUIET ? 5 : 40)#warns#" \
    -e "s#fails.slice(0, show)#fails#" "$ROOT/_internal/hub-i18n/validate-article-twin.mjs" > "$TMP"
trap 'rm -f "$TMP"' EXIT
node "$TMP" "$@"
