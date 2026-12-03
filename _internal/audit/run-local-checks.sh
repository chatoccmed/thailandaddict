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
# --- map coverage (Stream 9 B3, 2026-12-03) ---------------------------------
# The eat / areas / hotels checks also compare against "before" snapshots in
# cache/, which is gitignored: a fresh clone has none and those checks then
# check less while still passing. The guarantee that matters — every page that
# had a map still shows one — now comes from hub-maps-required.mjs, whose list
# is COMMITTED (hub-maps-required.json), so it is the same on every machine.
# A missing cache is therefore only a note now. Regenerate the list when pages
# gain or lose maps on purpose (see the header of hub-maps-required.mjs).
for f in hub-maps-before.json hub-maps-before-eat.json hub-maps-before-hotels.json; do
  [ -s "$S/cache/$f" ] || echo "note: no _internal/audit/cache/$f — eat/areas/hotels skip their before/after comparison; map coverage is checked by maps-required"
done
if [ ! -s "$S/hub-maps-required.json" ]; then
  echo "!!! _internal/audit/hub-maps-required.json is missing — it is committed to git; restore it (git checkout -- it) or regenerate it"
  failed="$failed maps-list-missing"
fi
echo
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
# eat + hotels list changed files through changed-since.mjs; prove it still copes with
# files deleted/added since their base (both crashed the eat check on 2026-12-03)
run changed-since "$S" changed-since.mjs --selftest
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
run maps-required "$S" hub-maps-required.mjs
run place-names "$S" live-verify-place-names.mjs --local
run locale-home "$S" live-verify-locale-homepages.mjs --local
run ota-labels  "$S" live-verify-ota-labels.mjs --local
echo "======================================"
if [ -n "$failed" ]; then echo "FAILED:$failed"; exit 1; fi
echo "ALL LOCAL CHECKS PASSED"
