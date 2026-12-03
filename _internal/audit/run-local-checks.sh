#!/usr/bin/env bash
# Local gate suite for the duplicate-merge rebuild, run against astro/dist before
# deploying. Every check runs even if an earlier one fails, so one run gives the
# whole picture; exit is non-zero if any failed.
export PATH="$HOME/nodejs:$PATH"
HERE=$(cd "$(dirname "$0")" && pwd)
S="$HERE"
R="$(cd "$HERE/../.." && pwd)"
failed=""
run() {
  label="$1"; dir="$2"; shift 2
  echo "=== $label"
  ( cd "$dir" && node "$@" ) > "$S/local-$label.log" 2>&1
  code=$?
  tail -3 "$S/local-$label.log"
  if [ $code != 0 ]; then
    failed="$failed $label($code)"
    echo "--- first failures:"
    grep '✗' "$S/local-$label.log" | head -8
  fi
  echo
}
# --- cache preflight (Stream 9 B3, 2026-12-03) -------------------------------
# cache/ is gitignored, so a fresh clone or another machine has none of it, and
# the eat / areas / hotels checks then compare against an EMPTY "before" map and
# pass with fewer checks (2026-09-16: eat 292→260, areas 252→216). Silence was
# the bug: say it, and count it as a failure. TA_AUDIT_ALLOW_NO_CACHE=1 turns it
# into a printed warning for a run where you knowingly accept the smaller suite.
for f in hub-maps-before.json hub-maps-before-eat.json hub-maps-before-hotels.json; do
  if [ ! -s "$S/cache/$f" ]; then
    echo "!!! missing _internal/audit/cache/$f — eat/areas/hotels will check LESS and still say pass"
    if [ "${TA_AUDIT_ALLOW_NO_CACHE:-}" != "1" ]; then failed="$failed cache-missing($f)"; fi
  fi
done
[ -n "$failed" ] && echo "    (set TA_AUDIT_ALLOW_NO_CACHE=1 to accept the reduced suite for one run)" && echo
# redirects now live in worker-redirects.js; this also gates _redirects at <=100 rules
run redirects   "$S" check-duplicate-redirects.mjs
run sweep       "$S" sweep-merged-links.mjs
# EVERY accuracy batch must be named, or its pins are never checked. Omitting
# one is silent: the suite still says "all passed", just with fewer checks
# (692 instead of 708 on 2026-09-16). Add the batch here the moment you add it
# to pin-fixes.json — run-prod-checks.sh needs the same line.
run moves       "$S" live-verify-moves.mjs --local --batch 2026-09-16-hotel-street-audit --batch 2026-09-16-hotel-soi-near-audit --batch 2026-09-16-hotel-locality-audit
run recluster   "$S" live-verify-recluster.mjs --local
run hotels      "$S" live-verify-hotels.mjs --local
run block-moves "$S" live-verify-block-moves.mjs --local
run lang-hubs   "$S" live-verify-lang-hubs.mjs --local
run eat         "$S" live-verify-eat.mjs --local
run twins       "$S" live-verify-twins.mjs --local
run areas       "$S" live-verify-areas.mjs --local
# the build's own gates, from the repo root. check-coords wants the feeds the
# prebuild just wrote (a stale derived file is its exit 11), and check-file-count
# matters this run because the merge deleted 130 pages from a capped deploy.
run coords      "$R" _internal/qa/check-coords.mjs
run attribution "$R" _internal/qa/check-map-attribution.mjs
run file-count  "$R" _internal/qa/check-file-count.mjs
run dark-pattern "$R" _internal/lint-dark-patterns.mjs
run booking-cj  "$R" _internal/qa/check-booking-cj.mjs
# Province names fused into other words (Saphan Taksin → "Saphan 来兴sin") — the
# 2026-09-26 canonicaliser shipped that for five days past every check above.
run place-names "$S" live-verify-place-names.mjs --local
run locale-home "$S" live-verify-locale-homepages.mjs --local
run ota-labels  "$S" live-verify-ota-labels.mjs --local
echo "======================================"
if [ -n "$failed" ]; then echo "FAILED:$failed"; exit 1; fi
echo "ALL LOCAL CHECKS PASSED"
