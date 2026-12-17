"""Predicted-vs-demonstrated calibration profiles & printable HTML reports.

Ports ``qs_build_bank_from``, ``report_question_card``, and
``build_report_html`` from legacy R, plus reality-check calibration reports.
"""

from __future__ import annotations

import csv
import datetime as _dt
import hashlib
import html
import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence

from polyglotr.assessment.adaptive import QS_LEVELS, score10, score_category
from polyglotr.assessment.penalization import (
    calibration_metrics,
    detect_bluffing,
    validate_items,
)
from polyglotr.assessment.scoring import (
    DIFF_BG,
    DIFF_BORDER,
    QS_BUNDLE_COLUMNS,
    band,
    categories_list,
    qs_now,
    qs_round,
    testwise_audit,
)


def calibration_profile(
    responses: Sequence[Dict[str, Any]],
    self_ratings: Optional[Dict[str, float]] = None,
    bank_by_cat: Optional[Dict[str, Sequence[Dict[str, Any]]]] = None,
) -> Dict[str, Any]:
    """Compute predicted-vs-demonstrated gap profile across all categories."""
    ratings = self_ratings or {}
    by_cat: Dict[str, List[Dict[str, Any]]] = {}
    for r in responses:
        cat = str(r.get("category_id") or r.get("cat") or "general")
        by_cat.setdefault(cat, []).append(r)

    categories: Dict[str, Dict[str, Any]] = {}
    gaps: List[float] = []
    for cat, cat_resps in sorted(by_cat.items()):
        bank_items = (bank_by_cat or {}).get(cat, cat_resps)
        bank_a = [float(it.get("irt_a", it.get("a", 1.2))) for it in bank_items]
        bank_b = [float(it.get("irt_b", it.get("b", 0.0))) for it in bank_items]
        sr = ratings.get(cat)
        norm_resps = [
            {
                "a": float(r.get("a", r.get("irt_a", 1.2))),
                "b": float(r.get("b", r.get("irt_b", 0.0))),
                "c": float(r.get("c", r.get("irt_c", 0.25))),
                "score": float(r.get("score", 0.0)),
            }
            for r in cat_resps
        ]
        summary = score_category(norm_resps, bank_a, bank_b, self_rating=sr)
        if summary["gap"] is not None:
            gaps.append(summary["gap"])
        categories[cat] = summary

    cal = calibration_metrics(responses)
    bluff = detect_bluffing(responses)
    mean_gap = qs_round(sum(gaps) / len(gaps), 1) if gaps else None

    if mean_gap is None:
        gap_verdict = "No self-rating provided"
    elif abs(mean_gap) <= 1.0:
        gap_verdict = "Reality-aligned"
    elif mean_gap > 2.0:
        gap_verdict = "Strong overestimation (blind spot)"
    elif mean_gap > 1.0:
        gap_verdict = "Mild overestimation"
    elif mean_gap < -2.0:
        gap_verdict = "Strong underestimation (impostor gap)"
    else:
        gap_verdict = "Mild underestimation"

    return {
        "categories": categories,
        "calibration": cal,
        "bluffing": bluff,
        "mean_gap": mean_gap,
        "gap_verdict": gap_verdict,
        "total_items": len(responses),
    }


def report_question_card(
    r: Dict[str, Any], idx: int, inc_resp: bool = True, inc_meta: bool = True
) -> str:
    """Render one printable HTML question card (`report_question_card`)."""
    dif = str(r.get("dif_norm") or r.get("difficulty") or "Moderate")
    bg = DIFF_BG.get(dif, "#F5F5F5")
    bd = DIFF_BORDER.get(dif, "#607D8B")
    qid = html.escape(str(r.get("question_id") or r.get("id") or f"Q{idx}"))
    qtext = html.escape(str(r.get("question") or r.get("prompt") or ""))
    parts = [
        f'<div class="q-card" style="background:{bg};border-left:8px solid {bd};">',
        f'<div><span class="q-num">#{idx:02d}</span>'
        f'<span class="q-badge" style="background:{bd};">{html.escape(dif)}</span>'
        f'<span class="q-id">{qid}</span></div>',
        f'<div class="q-text"><strong>Question: </strong>{qtext}</div>',
    ]
    if inc_resp:
        exp = html.escape(str(r.get("expected_response") or "-"))
        parts.append(f'<div class="q-ans"><strong>Expected response: </strong>{exp}</div>')
    if inc_meta:
        meta = (
            f"Group ID: {r.get('group_id') or '-'} | "
            f"SPA1: {r.get('spa1') or '-'} | "
            f"SPA2: {r.get('spa2') or '-'} | "
            f"Clinical relevance: {r.get('clinical_relevance') or '-'} | "
            f"Format: {r.get('format') or '-'} | "
            f"Priority: {r.get('interview_priority') or '-'}"
        )
        parts.append(f'<div class="q-meta">{html.escape(meta)}</div>')
    parts.append("</div>")
    return "\n".join(parts)


def build_report_html(
    rows: Sequence[Dict[str, Any]],
    title: str = "Interview Script",
    candidate: str = "",
    inc_resp: bool = True,
    inc_meta: bool = True,
) -> str:
    """Build a standalone printable HTML interview report (`build_report_html`)."""
    style = """
    body{font-family:Arial,Helvetica,sans-serif;color:#222;margin:24px;}
    .report-header{text-align:center;margin-bottom:18px;}
    .report-header h1{margin-bottom:4px;font-size:1.5rem;}
    .report-header p{margin:2px 0;color:#555;font-size:.9rem;}
    .legend span{display:inline-block;padding:3px 12px;border-radius:10px;margin-right:8px;font-size:.8rem;}
    .sec-header{background:#2C3E50;color:#fff;padding:8px 14px;border-radius:6px;font-weight:700;margin:22px 0 10px;}
    .blk-header{font-weight:600;color:#2C3E50;border-left:4px solid #2C3E50;padding-left:8px;margin:14px 0 6px 8px;}
    .q-card{border-radius:8px;padding:12px 16px;margin:0 0 10px 20px;box-shadow:0 1px 3px rgba(0,0,0,.15);}
    .q-num{font-weight:700;margin-right:8px;}
    .q-badge{color:#fff;padding:2px 10px;border-radius:12px;font-size:.75rem;font-weight:700;text-transform:uppercase;letter-spacing:.5px;}
    .q-id{float:right;font-family:monospace;color:#444;}
    .q-text,.q-ans{margin:6px 0;}
    .q-meta{font-size:.75rem;color:#555;border-top:1px dashed rgba(0,0,0,.2);padding-top:6px;margin-top:8px;}
    @media print{body{margin:8mm;}.q-card{box-shadow:none;border:1px solid rgba(0,0,0,.15);}.sec-header,.q-badge{-webkit-print-color-adjust:exact;print-color-adjust:exact;}}
    """
    blocks_seen = {(r.get("section", "General"), r.get("block", 1)) for r in rows}
    now_str = _dt.datetime.now().strftime("%Y-%m-%d %H:%M")
    cand_html = f"<p>Candidate: {html.escape(candidate)}</p>" if candidate else ""
    legend_html = (
        '<div class="legend">'
        f'<span style="background:{DIFF_BG["Easy"]}">Easy</span>'
        f'<span style="background:{DIFF_BG["Moderate"]}">Moderate</span>'
        f'<span style="background:{DIFF_BG["Advanced"]}">Advanced</span>'
        "</div>"
    )

    sections_order: List[str] = []
    for r in rows:
        sec = str(r.get("section") or "General")
        if sec not in sections_order:
            sections_order.append(sec)

    body_parts: List[str] = []
    counter = 0
    for sec in sections_order:
        sub = [r for r in rows if str(r.get("section") or "General") == sec]
        sec_blocks: List[Any] = []
        for r in sub:
            b = r.get("block", 1)
            if b not in sec_blocks:
                sec_blocks.append(b)
        body_parts.append(
            f'<div class="sec-header">{html.escape(sec)} - {len(sec_blocks)} block(s) / {len(sub)} questions</div>'
        )
        for b in sec_blocks:
            body_parts.append(f'<div class="blk-header">Block {html.escape(str(b))}</div>')
            for r in sub:
                if r.get("block", 1) == b:
                    counter += 1
                    body_parts.append(report_question_card(r, counter, inc_resp, inc_meta))

    return (
        "<!DOCTYPE html><html lang='en'><head><meta charset='utf-8'>"
        f"<title>{html.escape(title)}</title><style>{style}</style></head><body>"
        f'<div class="report-header"><h1>{html.escape(title)}</h1>{cand_html}'
        f"<p>{now_str} - {len(blocks_seen)} block(s) / {len(rows)} questions</p></div>"
        f"{legend_html}{''.join(body_parts)}</body></html>"
    )


def build_calibration_report_html(
    profile: Dict[str, Any], learner_name: str = "Learner"
) -> str:
    """Render a standalone printable HTML reality-check calibration report."""
    cal = profile.get("calibration", {})
    bluff = profile.get("bluffing", {})
    rows_html: List[str] = []
    for cat, info in profile.get("categories", {}).items():
        sr = "-" if info.get("selfRating") is None else f"{info['selfRating']:.1f}"
        gap = "-" if info.get("gap") is None else f"{info['gap']:+.1f}"
        rows_html.append(
            f"<tr><td>{html.escape(cat)}</td><td>{info['n']}</td>"
            f"<td>{info['score']:.1f} ({info['ciLow']:.1f}–{info['ciHigh']:.1f})</td>"
            f"<td>{html.escape(info['levelName'])}</td><td>{sr}</td><td>{gap}</td></tr>"
        )
    flag_html = (
        f"<p class='warn'>Bluffing/Guessing Alert: {html.escape('; '.join(bluff.get('reasons', [])))}</p>"
        if bluff.get("flagged")
        else "<p class='ok'>No high-confidence bluffing pattern detected.</p>"
    )
    return (
        "<!DOCTYPE html><html lang='en'><head><meta charset='utf-8'>"
        "<title>PolyglotR Calibration Report</title>"
        "<style>body{font-family:system-ui,sans-serif;max-width:860px;margin:24px auto;color:#1e293b;}"
        "table{width:100%;border-collapse:collapse;margin:16px 0;}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left;}"
        "th{background:#f1f5f9;}.warn{color:#b91c1c;font-weight:600;}.ok{color:#15803d;font-weight:600;}</style>"
        f"</head><body><h1>Calibration Report: {html.escape(learner_name)}</h1>"
        f"<p><strong>Calibration:</strong> {html.escape(str(cal.get('label', '')))} | "
        f"<strong>Brier:</strong> {cal.get('mean_brier', 0.0):.4f} | "
        f"<strong>ECE:</strong> {cal.get('ece', 0.0):.4f} | "
        f"<strong>Gap Verdict:</strong> {html.escape(str(profile.get('gap_verdict', '')))}</p>"
        f"{flag_html}"
        "<table><thead><tr><th>Category</th><th>Items</th><th>Demonstrated (0-10)</th>"
        "<th>Level</th><th>Predicted</th><th>Gap (Pred - Dem)</th></tr></thead>"
        f"<tbody>{''.join(rows_html)}</tbody></table></body></html>"
    )


def build_bank_from(
    items: Sequence[Dict[str, Any]],
    cats: Sequence[Dict[str, Any]],
    outdir: str | Path,
    check_only: bool = False,
) -> Dict[str, Any]:
    """Validate and compile a question bank JSON bundle (`qs_build_bank_from`)."""
    clean_cats = [c for c in cats if str(c.get("category_id", "")).strip()]
    v = validate_items(items, clean_cats)
    out_path = Path(outdir)
    out_path.mkdir(parents=True, exist_ok=True)
    with (out_path / "validation_report.csv").open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=["row", "id", "warning"])
        writer.writeheader()
        writer.writerows(v["warnings"])

    n = len(v["rows"])
    res: Dict[str, Any] = {
        "ok": not v["errors"],
        "version": None,
        "errors": v["errors"],
        "warnings": v["warnings"],
        "n_items": n,
        "audit": testwise_audit(v["rows"]) if not v["errors"] else None,
    }
    if v["errors"] or check_only:
        return res

    rows = v["rows"]
    built = qs_now()
    digest = hashlib.sha256(json.dumps(rows, sort_keys=True).encode("utf-8")).hexdigest()[:8]
    version = f"{_dt.date.today().strftime('%Y.%m.%d')}-{digest}"
    cat_list = categories_list(clean_cats)
    live = [r for r in rows if r.get("status") in ("active", "starter")]
    columns = {col: [r.get(col) for r in live] for col in QS_BUNDLE_COLUMNS}
    bundle = {
        "schema": "polyglotr/bank@2",
        "version": version,
        "built": built,
        "secure": False,
        "categories": cat_list,
        "items": columns,
    }
    (out_path / "question_bank.json").write_text(
        json.dumps(bundle, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (out_path / "categories.json").write_text(
        json.dumps(cat_list, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    res["version"] = version
    return res
