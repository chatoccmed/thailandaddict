#!/usr/bin/env bash
# Stream 4 — run before any deploy whose diff touches worker.js, worker-*.js or wrangler*.jsonc.
# Local only: no network, no wrangler, no build needed (it reads astro/public/feeds for the planner test).
#
#   bash _internal/planner/predeploy-worker.sh [ROOT] [BASE]
#     ROOT = the checkout you will deploy from (default: this repo; the control room deploys from ~/tl-build-ta)
#     BASE = the commit that is live now, to show what changes in the Worker (default: origin/redesign/andaman-deck)
#
# Exit 0 = safe to deploy as far as the Worker goes. Every step runs even if an earlier one fails.
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=${1:-$(cd "$HERE/../.." && pwd)}
BASE=${2:-origin/redesign/andaman-deck}
ROOT=$(cd "$ROOT" && pwd) || exit 2
failed=""
step() { label="$1"; shift; echo "=== $label"; if "$@"; then echo "    ok"; else failed="$failed $label"; echo "    FAILED: $label"; fi; echo; }
quiet() { "$@" 2> >(grep -v -e MODULE_TYPELESS -e 'Reparsing as ES module' -e '"type": "module"' -e 'trace-warnings' >&2); }

echo "ROOT $ROOT @ $(git -C "$ROOT" rev-parse --short HEAD 2>/dev/null)"
echo "=== Worker files changed since $BASE (informational)"
git -C "$ROOT" diff --stat "$BASE"..HEAD -- worker.js 'worker-*.js' 'wrangler*.jsonc' 2>/dev/null || echo "    (cannot diff against $BASE)"
echo

for f in "$ROOT"/worker.js "$ROOT"/worker-*.js; do
  step "syntax $(basename "$f")" node --check "$f"
done
# Worker routing as a whole: config, pass-through to assets, /go/b, every 301, root-only pages, API edges.
step routes  quiet node "$HERE/check-worker-routes.mjs" "$ROOT"
# Planner + shared-trip routes: province lock, no AI-written facts, JSON-mode retry, fallback, votes, noindex.
step planner quiet node "$HERE/test-worker-planner.mjs" "$ROOT"

echo "======================================"
if [ -n "$failed" ]; then echo "WORKER PRE-DEPLOY: FAILED:$failed"; exit 1; fi
echo "WORKER PRE-DEPLOY: ALL PASSED — after deploying run: node _internal/planner/live-check-worker.mjs"
