"""Playwright (headless Chromium) E2E specs + V8 JS coverage (>82%) for PolyglotR UI."""

from __future__ import annotations

import threading
from pathlib import Path
from typing import Dict, List, Optional

from playwright.sync_api import sync_playwright

from polyglotr.api import StudyStudio
from polyglotr.exporter import export_portable_html
from polyglotr.server import create_server

E2E_MD = (
    "# PolyglotR E2E Notebook\n\n"
    "**Brier Score**: Mean squared difference between predicted probability and observed outcome.\n"
    "**Fisher Information**: Measures how sharply an item discriminates ability near theta.\n"
    "**Spaced Repetition**: Schedules review intervals before memory retention decays.\n"
    "**Calibration**: Alignment between stated confidence and empirical accuracy.\n\n"
    "Adaptive testing selects the next item maximizing Fisher Information at the current theta. "
    "Confidence staking penalizes overconfident guessing and rewards honest calibration.\n"
)


def _find_cached_chromium() -> Optional[str]:
    cache = Path.home() / "Library" / "Caches" / "ms-playwright"
    if not cache.exists():
        return None
    matches = sorted(
        cache.glob("chromium_headless_shell-*/chrome-headless-shell-*/chrome-headless-shell"),
        reverse=True,
    )
    return str(matches[0]) if matches else None


def _start_cdp_coverage(context, page):
    cdp = context.new_cdp_session(page)
    cdp.send("Debugger.enable")
    cdp.send("Profiler.enable")
    cdp.send("Profiler.startPreciseCoverage", {"callCount": True, "detailed": True})
    return cdp


def _collect_cdp_coverage(cdp) -> List[Dict]:
    result = cdp.send("Profiler.takePreciseCoverage")["result"]
    enriched: List[Dict] = []
    for entry in result:
        sid = entry.get("scriptId")
        if not sid:
            continue
        try:
            src = cdp.send("Debugger.getScriptSource", {"scriptId": sid}).get("scriptSource", "")
        except Exception:
            continue
        if "prob3pl" in src:
            enriched.append({"source": src, "functions": entry.get("functions", [])})
    cdp.send("Profiler.stopPreciseCoverage")
    return enriched


def test_studio_e2e_server_and_portable_bundle_with_js_coverage(tmp_path: Path):
    repo_dir = tmp_path / "sample_repo"
    repo_dir.mkdir()
    (repo_dir / "notes.md").write_text(E2E_MD, encoding="utf-8")
    (repo_dir / "agg.py").write_text(
        "def group_avg(df):\n    return df.groupby('k').agg('mean')\n\n"
        "def add_two(x):\n    return x + 2\n",
        encoding="utf-8",
    )
    (repo_dir / "agg.R").write_text(
        "group_avg_r <- function(df) { group_by(df, k) }\n", encoding="utf-8"
    )

    studio = StudyStudio(tmp_path / "e2e.sqlite")
    payload = studio.ingest_paths([repo_dir], title="E2E Studio")
    portable_path = export_portable_html(payload, tmp_path / "portable_bundle.html")

    srv = create_server(studio, host="127.0.0.1", port=0)
    port = srv.server_address[1]
    thread = threading.Thread(target=srv.serve_forever, daemon=True)
    thread.start()
    base_url = f"http://127.0.0.1:{port}"

    cov_entries: List[Dict] = []
    try:
        with sync_playwright() as p:
            exe = _find_cached_chromium()
            launch_kwargs = {"headless": True}
            if exe:
                launch_kwargs["executable_path"] = exe
            browser = p.chromium.launch(**launch_kwargs)
            context = browser.new_context()

            # --- Part 1: Live local HTTP server workflow ---
            page = context.new_page()
            cdp1 = _start_cdp_coverage(context, page)
            page.goto(base_url, wait_until="networkidle")

            assert "PolyglotR" in page.title()
            assert page.locator("#sources-list .list-item").count() >= 1

            # BM25 search
            page.fill("#search-input", "Fisher Information")
            page.click("#btn-search")
            page.wait_for_selector("#search-results .list-item")
            assert page.locator("#search-results .list-item").count() >= 1

            # Concept Map tab + node click
            page.click('button[data-tab="graph"]')
            page.wait_for_selector("#concept-svg .graph-node")
            page.locator("#concept-svg .graph-node").first.click()
            assert "Weight:" in page.locator("#node-inspector").inner_text()

            # Study Guide & Two-Voice Script tab
            page.click('button[data-tab="guide"]')
            assert page.locator("#summary-list li").count() >= 1
            assert page.locator("#script-list .turn").count() >= 2
            assert page.locator("#idioms-list .list-item").count() >= 1

            # Flashcards tab (flip, again, good)
            page.click('button[data-tab="flashcards"]')
            page.click("#btn-fc-flip")
            assert "(answer)" in page.locator("#fc-category").inner_text().lower()
            page.click("#btn-fc-again")
            page.click("#btn-fc-good")

            # Confidence-Staked Adaptive Quiz (answer 1st item, Don't Know 2nd, Finish)
            page.click('button[data-tab="quiz"]')
            page.fill("#quiz-learner", "PlaywrightUser")
            page.fill("#quiz-team", "QA")
            page.fill("#quiz-self-rating", "7.5")
            page.click("#btn-quiz-start")
            page.wait_for_selector("#quiz-options .opt-btn")
            page.locator("#quiz-options .opt-btn").first.click()
            page.locator("#quiz-confidence").fill("85")
            page.locator("#quiz-confidence").dispatch_event("input")
            assert page.locator("#quiz-conf-label").inner_text() == "85%"
            page.click("#btn-quiz-submit")
            page.wait_for_selector("#quiz-feedback:not(.hidden)")
            page.click("#btn-quiz-next")
            page.wait_for_selector("#quiz-options .opt-btn")
            page.click("#btn-quiz-dk")
            page.wait_for_selector("#quiz-feedback:not(.hidden)")
            page.click("#btn-quiz-finish")
            page.wait_for_selector("#quiz-report:not(.hidden)")
            assert "Calibration:" in page.locator("#report-summary").inner_text()
            assert page.locator("#gap-chart rect").count() >= 2

            # Team & Interview tab
            page.click('button[data-tab="team"]')
            page.wait_for_selector("#cohort-summary .list-item")
            page.fill("#iv-candidate", "Grace Hopper")
            page.fill("#iv-interviewers", "Panel A")
            page.fill("#iv-score", "4.5")
            page.click("#btn-iv-save")
            page.wait_for_selector("#interviews-list .list-item")
            assert "Grace Hopper" in page.locator("#interviews-list").inner_text()

            # Inline Markdown re-ingestion
            page.click('button[data-tab="notebook"]')
            page.fill("#ingest-title", "Fresh Notes")
            page.fill("#ingest-md", E2E_MD)
            page.click("#btn-ingest")
            page.wait_for_function(
                "document.getElementById('ingest-status').textContent.includes('Compiled')"
            )

            cov_entries.extend(_collect_cdp_coverage(cdp1))

            # --- Part 2: Single-file Portable HTML Bundle (zero server) ---
            p_page = context.new_page()
            cdp2 = _start_cdp_coverage(context, p_page)
            p_page.goto(portable_path.as_uri(), wait_until="load")
            assert "Portable Single-File Bundle" in p_page.locator("#mode-badge").inner_text()

            p_page.fill("#search-input", "Brier")
            p_page.click("#btn-search")
            assert p_page.locator("#search-results .list-item").count() >= 1

            p_page.click('button[data-tab="quiz"]')
            p_page.click("#btn-quiz-start")
            p_page.wait_for_selector("#quiz-options .opt-btn")
            p_page.locator("#quiz-options .opt-btn").first.click()
            p_page.click("#btn-quiz-submit")
            p_page.click("#btn-quiz-finish")
            p_page.wait_for_selector("#quiz-report:not(.hidden)")
            assert "Offline Portable" in p_page.locator("#report-summary").inner_text()

            p_page.click('button[data-tab="team"]')
            p_page.fill("#iv-candidate", "Portable Candidate")
            p_page.click("#btn-iv-save")
            assert "Portable Candidate" in p_page.locator("#interviews-list").inner_text()

            cov_entries.extend(_collect_cdp_coverage(cdp2))
            browser.close()
    finally:
        srv.shutdown()
        srv.server_close()
        studio.close()

    assert cov_entries, "No app.js V8 coverage entries captured"
    canonical = cov_entries[0]["source"].strip()
    merged_mask = bytearray(len(canonical))
    for entry in cov_entries:
        src = entry["source"]
        offset_shift = src.find(canonical[:40])
        if offset_shift < 0:
            continue
        # Accurate V8 nested-range coverage: apply outermost ranges first, then inner overrides
        entry_mask = bytearray(len(canonical))
        all_ranges = []
        for fn in entry["functions"]:
            for rng in fn.get("ranges", []):
                s = max(0, rng["startOffset"] - offset_shift)
                e = min(len(canonical), rng["endOffset"] - offset_shift)
                if e > s:
                    all_ranges.append((e - s, s, e, rng.get("count", 0)))
        all_ranges.sort(key=lambda x: -x[0])
        for _, s, e, cnt in all_ranges:
            val = 1 if cnt > 0 else 0
            entry_mask[s:e] = bytes([val]) * (e - s)
        for i in range(len(canonical)):
            if entry_mask[i]:
                merged_mask[i] = 1

    merged_pct = 100.0 * sum(merged_mask) / len(canonical)
    print(f"\nHonest Playwright V8 JS coverage for app.js: {merged_pct:.2f}%")
    assert merged_pct > 82.0, f"JS coverage {merged_pct:.2f}% is below 82% target"
