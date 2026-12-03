#!/usr/bin/env bash
# Production check suite for the duplicate-merge deploy. Every check runs even
# if an earlier one fails, so one run gives the whole picture; the exit code is
# non-zero if any failed.
export PATH="$HOME/nodejs:$PATH"
HERE=$(cd "$(dirname "$0")" && pwd)
S="$HERE"
cd "$S" || exit 1
failed=""
run() {
  label="$1"; shift
  echo "=== $label"
  node "$@" > "$S/prod-$label.log" 2>&1
  code=$?
  tail -3 "$S/prod-$label.log"
  if [ $code != 0 ]; then
    failed="$failed $label"
    echo "--- first failures:"
    grep '✗' "$S/prod-$label.log" | head -8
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
run redirects      live-verify-redirects.mjs
run hub-counts     live-verify-hub-counts.mjs
run hub-counts-en  live-verify-hub-counts.mjs --loc en
# every accuracy batch must be named here, or its pins are never checked live.
# live-verify-moves.mjs has a built-in BATCHES set for the first four; anything
# later needs --batch, and omitting one shows up as a suite that passes without
# testing the batch at all (692 vs 708 checks locally, and nothing visible live).
run moves          live-verify-moves.mjs --batch 2026-09-16-hotel-street-audit --batch 2026-09-16-hotel-soi-near-audit --batch 2026-09-16-hotel-locality-audit
run recluster      live-verify-recluster.mjs
run hotels         live-verify-hotels.mjs
run block-moves    live-verify-block-moves.mjs
run lang-hubs      live-verify-lang-hubs.mjs
run eat            live-verify-eat.mjs
run twins          live-verify-twins.mjs
run areas          live-verify-areas.mjs
# The 2026-09-26 canonicaliser rewrote province names inside other words
# (Saphan Taksin → "Saphan 来兴sin", Ao Nang → "Ao 楠府g") and was live for five
# days with every check here green. This is the check that would have caught it.
# a random sample, one request at a time, 300 ms apart (never a burst)
run maps-required  hub-maps-required.mjs --live --sample 120
run place-names    live-verify-place-names.mjs
# Paid buttons must name their partner: ~8,900 read "plan"/"reservation" until 2026-10-04.
run ota-labels     live-verify-ota-labels.mjs
run base           live-verify.mjs
echo "======================================"
if [ -n "$failed" ]; then echo "FAILED:$failed"; exit 1; fi
echo "ALL PRODUCTION CHECKS PASSED"
