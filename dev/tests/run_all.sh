#!/usr/bin/env bash
# PolyglotR development test suite (run from the package root).
# Needs: node >= 18 with `npm install` in dev/tests (webR: R compiled to WebAssembly, so no local R
# is required), python3 with playwright + chromium (pip install playwright && playwright install chromium).
# With a local R you can also run: Rscript data-raw/build.R, Rscript -e 'devtools::test()',
# covr::package_coverage() and R CMD check.
#   dev/tests/run_all.sh            everything
#   PG_PERF=1 dev/tests/run_all.sh  ... and the performance benchmark (full and lite effects)
set -euo pipefail
cd "$(dirname "$0")/../.."
W="node dev/tests/webr_run.mjs"
COV=${PG_COV_DIR:-/tmp/polyglotr-coverage}
rm -rf "$COV"; mkdir -p "$COV/node"
step() { printf '\n\033[1m== %s\033[0m\n' "$1"; }

step "1. Build (webR): validate the curriculum, assemble the Shiny assets and the standalone page"
$W data-raw/build.R R DESCRIPTION inst/extdata/content inst/extdata/pictures inst/standalone/template.html srcjs \
   --out=inst/extdata/curriculum.json --out=inst/extdata/check_keys.tsv --out=inst/extdata/validation.csv \
   --out=inst/app/www --out=inst/standalone/polyglotr.html | tee /tmp/pg_build.log
grep -q " 0 warnings" /tmp/pg_build.log

step "2. Documentation: man/*.Rd and NAMESPACE from the roxygen comments"
python3 dev/make_man.py

step "3. JavaScript engine + R/JS parity fixture; Mandarin tones and speech"
node dev/tests/make_parity.mjs
NODE_V8_COVERAGE="$COV/node" node dev/tests/test_engine.mjs | tail -1
NODE_V8_COVERAGE="$COV/node" node dev/tests/test_tones.mjs | tail -1

step "4. Every lesson and practice session of the ninety courses (ten languages)"
NODE_V8_COVERAGE="$COV/node" node dev/tests/test_lessons.mjs

step "4b. Word photos: data-raw/fetch_pictures.py against local stand-ins of Openverse, Wikimedia, Pexels and Pixabay"
python3 dev/tests/test_fetch_pictures.py | tail -1

step "5. Package checks + testthat suite (webR)"
$W dev/tests/check_package.R DESCRIPTION NAMESPACE R man tests inst dev/tests/mock_json.R dev/tests/testthat_shim.R \
   | tee /tmp/pg_check.log | grep -E "^==|PROBLEM|FAIL|ERRO|TESTS|STATIC"
grep -q "STATIC PROBLEMS: 0" /tmp/pg_check.log && grep -q " 0 failed, 0 errors" /tmp/pg_check.log

step "6. R statement coverage of the suite (webR)"
$W dev/tests/coverage.R DESCRIPTION R tests inst dev/tests/mock_json.R dev/tests/testthat_shim.R | tee /tmp/pg_rcov.log | grep -E "COVERAGE|suite|^ +[a-z_]+\.R +[0-9]"

step "7. Browser end to end: the standalone page"
PG_JS_COVERAGE="$COV" python3 dev/tests/e2e_html.py

step "7b. Browser end to end: mute and speed, Mandarin tones (fake microphone), HSK, ten interface languages, usage"
PG_JS_COVERAGE="$COV" python3 dev/tests/e2e_features.py

step "7b2. Browser end to end: ten languages, Edit content, Songs & films (web services simulated), natural voice"
PG_JS_COVERAGE="$COV" python3 dev/tests/e2e_content.py

step "7c. Installable web app on phones (pg_export_pwa, service worker, offline, tab bar)"
rm -rf dev/tests/_pwa
$W dev/tests/export_pwa.R R DESCRIPTION inst/extdata/curriculum.json inst/app/www inst/standalone/template.html inst/pwa --out=dev/tests/_pwa | tail -1
PG_JS_COVERAGE="$COV" python3 dev/tests/e2e_pwa.py

step "8. Browser end to end: Shiny mode (real R server code in webR behind a Shiny stand-in)"
node dev/tests/shiny_bridge.mjs --port=8765 --legacy=dev/tests/fixtures/legacy_users.json > /tmp/pg_bridge.log 2>&1 &
BRIDGE=$!
trap 'kill $BRIDGE 2>/dev/null || true' EXIT
for i in $(seq 1 120); do grep -q "listening" /tmp/pg_bridge.log && break; sleep 1; done
PG_BRIDGE=http://localhost:8765 PG_JS_COVERAGE="$COV" python3 dev/tests/e2e_shiny.py

step "9. JavaScript line coverage (browser runs + Node tests)"
python3 dev/tests/js_coverage.py "$COV" | tee /tmp/pg_jscov.log | tail -31

if [ -n "${PG_PERF:-}" ]; then
  step "10. Performance benchmark (headless Chromium)"
  python3 dev/tests/perf.py --label full --json "$COV/perf_full.json"
  python3 dev/tests/perf.py --lite --label lite --json "$COV/perf_lite.json"
fi

printf '\n\033[1;32mAll test steps passed.\033[0m  %s  %s\n' "$(grep 'R COVERAGE' /tmp/pg_rcov.log)" "$(grep 'JS COVERAGE' /tmp/pg_jscov.log)"
