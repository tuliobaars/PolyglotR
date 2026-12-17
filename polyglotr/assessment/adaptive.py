"""3PL IRT ability estimation (EAP), score scaling, and adaptive next-item selection.

Ported from legacy R/engine.R, R/bank.R, and legacy/app_interview_builder.R
with exact numeric parity.
"""

from __future__ import annotations

import json
import math
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple, Union

from polyglotr.assessment.scoring import band, qs_round

QS_PRIOR: Dict[str, float] = {"mu": 0.0, "sd": 1.25}
QS_GRID: Tuple[float, ...] = tuple(round(-4.0 + 0.05 * i, 2) for i in range(161))
QS_SCALE_THETA: Tuple[float, ...] = (-2.5, -1.0, -0.25, 0.8, 1.5, 2.5)
QS_SCALE_SCORE: Tuple[float, ...] = (0.0, 2.0, 4.0, 6.0, 8.0, 10.0)
QS_CUTS: Tuple[float, ...] = (-1.5, -0.5, 0.5, 1.5)
QS_CENTRES: Tuple[float, ...] = (-2.0, -1.0, 0.0, 1.0, 2.0)
QS_LEVELS: Tuple[str, ...] = ("Novice", "Developing", "Proficient", "Advanced", "Expert")


def _plogis(x: float) -> float:
    if x >= 0:
        return 1.0 / (1.0 + math.exp(-x))
    ex = math.exp(x)
    return ex / (1.0 + ex)


def prob_3pl(theta: float, a: float, b: float, c: float) -> float:
    """3-parameter logistic (3PL) probability of a correct response (`qs_prob` / `pg_prob`)."""
    return c + (1.0 - c) * _plogis(a * (theta - b))


def eap(
    a: Sequence[float],
    b: Sequence[float],
    c: Sequence[float],
    scores: Sequence[Optional[float]],
    prior: Optional[Dict[str, float]] = None,
) -> Dict[str, float]:
    """Expected A Posteriori (EAP) 3PL IRT ability estimate (`qs_eap` / `pg_eap`)."""
    pr = prior or QS_PRIOR
    mu = float(pr["mu"])
    sd = float(pr["sd"])

    valid_items: List[Tuple[float, float, float, float]] = []
    for ai, bi, ci, si in zip(a, b, c, scores):
        if si is None or (isinstance(si, float) and math.isnan(si)):
            continue
        valid_items.append((float(ai), float(bi), float(ci), float(si)))

    lp: List[float] = []
    for t in QS_GRID:
        z = (t - mu) / sd
        val = -0.5 * z * z
        for ai, bi, ci, si in valid_items:
            p = min(1.0 - 1e-9, max(1e-9, prob_3pl(t, ai, bi, ci)))
            val += si * math.log(p) + (1.0 - si) * math.log(1.0 - p)
        lp.append(val)

    max_lp = max(lp)
    weights = [math.exp(x - max_lp) for x in lp]
    w_sum = sum(weights)
    norm_w = [w / w_sum for w in weights]

    mean_theta = sum(t * w for t, w in zip(QS_GRID, norm_w))
    var_theta = sum(((t - mean_theta) ** 2) * w for t, w in zip(QS_GRID, norm_w))
    return {
        "theta": round(mean_theta, 3),
        "se": round(math.sqrt(var_theta), 3),
    }


def level(theta: float) -> int:
    """Discrete level 1..5 from ability `theta` (`qs_level`)."""
    lvl = 1
    for cut in QS_CUTS:
        if theta >= cut:
            lvl += 1
    return lvl


def level_value(theta: float) -> float:
    """Continuous level in [1.0, 5.0] from ability `theta` (`qs_level_value`)."""
    if theta <= QS_CENTRES[0]:
        return 1.0
    if theta >= QS_CENTRES[4]:
        return 5.0
    i = 0
    for idx in range(len(QS_CENTRES) - 1):
        if theta >= QS_CENTRES[idx]:
            i = idx
    return round(
        (i + 1) + (theta - QS_CENTRES[i]) / (QS_CENTRES[i + 1] - QS_CENTRES[i]),
        2,
    )


def domain_score(theta: float, a: Sequence[float], b: Sequence[float]) -> float:
    """Expected percent correct on the domain bank (`qs_domain_score`)."""
    if not a:
        return 0.0
    probs = [_plogis(ai * (theta - bi)) for ai, bi in zip(a, b)]
    return round(100.0 * (sum(probs) / len(probs)))


def score10(theta: Optional[float]) -> Optional[float]:
    """Piecewise-linear ability `theta` -> 0..10 score (`qs_score10` / `pg_score10`)."""
    if theta is None or (isinstance(theta, float) and math.isnan(theta)):
        return None
    x = QS_SCALE_THETA
    y = QS_SCALE_SCORE
    n = len(x)
    if theta <= x[0]:
        return y[0]
    if theta >= x[n - 1]:
        return y[n - 1]
    for i in range(n - 1):
        if theta <= x[i + 1]:
            return qs_round(
                y[i] + (theta - x[i]) / (x[i + 1] - x[i]) * (y[i + 1] - y[i]),
                1,
            )
    return y[n - 1]


def score_category(
    resp: Sequence[Dict[str, Any]],
    bank_a: Sequence[float],
    bank_b: Sequence[float],
    self_rating: Optional[float] = None,
    levels: Sequence[str] = QS_LEVELS,
) -> Dict[str, Any]:
    """Score a single category from graded responses (`qs_score_category`)."""
    a_vals = [float(r["a"]) for r in resp]
    b_vals = [float(r["b"]) for r in resp]
    c_vals = [float(r["c"]) for r in resp]
    s_vals = [float(r["score"]) for r in resp]

    est = eap(a_vals, b_vals, c_vals, s_vals)
    sc = score10(est["theta"])
    assert sc is not None
    lv = band(sc)
    acc = round(sum(s_vals) / len(s_vals), 3) if s_vals else 0.0
    has_self = self_rating is not None and not (
        isinstance(self_rating, float) and math.isnan(self_rating)
    )
    return {
        "n": len(resp),
        "theta": est["theta"],
        "se": est["se"],
        "score": sc,
        "ciLow": score10(est["theta"] - 1.96 * est["se"]),
        "ciHigh": score10(est["theta"] + 1.96 * est["se"]),
        "level": lv,
        "levelName": levels[lv - 1],
        "bankPct": domain_score(est["theta"], bank_a, bank_b) if bank_a else None,
        "accuracy": acc,
        "selfRating": float(self_rating) if has_self else None,
        "gap": qs_round(float(self_rating) - sc, 1) if has_self else None,
    }


def fisher_information(theta: float, a: float, b: float, c: float) -> float:
    """3PL Fisher item information ``I(theta)`` for adaptive item selection."""
    p = min(1.0 - 1e-9, max(1e-9, prob_3pl(theta, a, b, c)))
    q = 1.0 - p
    if p <= c + 1e-9:
        return 0.0
    num = (a ** 2) * q * ((p - c) ** 2)
    den = p * ((1.0 - c) ** 2)
    return num / den if den > 0 else 0.0


def select_next_item(
    theta: float,
    candidates: Sequence[Dict[str, Any]],
    asked_ids: Optional[Iterable[str]] = None,
    target_category: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """Select the unanswered item maximizing 3PL Fisher Information at ``theta``."""
    asked = set(asked_ids or ())
    pool = [
        it
        for it in candidates
        if it.get("id") not in asked
        and it.get("type") != "open"
        and (target_category is None or it.get("category_id") == target_category)
    ]
    if not pool:
        return None

    def _info(it: Dict[str, Any]) -> Tuple[float, float, str]:
        a = float(it.get("irt_a", it.get("a", 1.2)))
        b = float(it.get("irt_b", it.get("b", 0.0)))
        c = float(it.get("irt_c", it.get("c", 0.25)))
        info = fisher_information(theta, a, b, c)
        # Tie-break by proximity to theta, then deterministic id
        return (info, -abs(b - theta), str(it.get("id", "")))

    return max(pool, key=_info)


def normalize_difficulty(x: Any) -> Optional[str]:
    """Normalize difficulty label to Easy / Moderate / Advanced (`normalize_difficulty`)."""
    if x is None:
        return None
    y = str(x).strip().lower()
    if y.startswith("eas"):
        return "Easy"
    if y.startswith("mod"):
        return "Moderate"
    if y.startswith("adv"):
        return "Advanced"
    return None


def map_columns(rows: Sequence[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Normalize spreadsheet column names (`map_columns`)."""
    target = {
        "questionid": "question_id",
        "difficulty": "difficulty",
        "question": "question",
        "expectedresponse": "expected_response",
        "groupid": "group_id",
        "section": "section",
        "spa1": "spa1",
        "spa2": "spa2",
        "clinicalrelevance": "clinical_relevance",
        "format": "format",
        "interviewpriority": "interview_priority",
    }
    mapped: List[Dict[str, Any]] = []
    for row in rows:
        new_row: Dict[str, Any] = {}
        for k, v in row.items():
            slug = "".join(ch for ch in str(k).lower() if ch.isalnum())
            new_row[target.get(slug, k)] = v.strip() if isinstance(v, str) else v
        mapped.append(new_row)
    return mapped


def item_key(bank: Sequence[Dict[str, Any]], item_id: str) -> Dict[str, Any]:
    """Look up a grading key from a bank list (`qs_item_key`)."""
    for it in bank:
        if it.get("id") == item_id:
            def _parse(val: Any) -> Any:
                if val is None or val == "":
                    return None
                if isinstance(val, str):
                    return json.loads(val)
                return val

            return {
                "id": it["id"],
                "type": it["type"],
                "category_id": it.get("category_id"),
                "topic": it.get("topic"),
                "difficulty": it.get("difficulty"),
                "answer": _parse(it.get("answer_json", it.get("answer"))),
                "scores": _parse(it.get("option_scores_json", it.get("scores"))),
                "explanation": it.get("explanation") or "",
                "a": float(it.get("irt_a", it.get("a", 1.2))),
                "b": float(it.get("irt_b", it.get("b", 0.0))),
                "c": float(it.get("irt_c", it.get("c", 0.25))),
            }
    raise KeyError(f"Unknown question id: {item_id}")
