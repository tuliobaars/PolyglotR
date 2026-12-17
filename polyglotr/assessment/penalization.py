"""Guessing penalization, confidence staking, proper scoring rules & item validation.

Ports ``qs_guess_c``, ``qs_validate_items``, ``qs_graded_record``, and
``qs_graded_list`` from legacy R, plus confidence-staked Brier/log proper
scoring rules and adversarial bluffing detection.
"""

from __future__ import annotations

import json
import math
import re
from typing import Any, Dict, List, Optional, Sequence, Tuple

from polyglotr.assessment.scoring import (
    QS_DIFF,
    QS_DIFF_B,
    QS_LETTERS,
    QS_RATING_B,
    QS_STATUSES,
    QS_TYPE_A,
    QS_TYPES,
    qs_now,
    qs_round,
)

CONFIDENCE_LEVELS: Dict[str, float] = {
    "low": 0.40,
    "medium": 0.70,
    "high": 0.90,
    "certain": 0.98,
    "dont_know": 0.0,
}


def guess_c(item_type: str, n: int) -> float:
    """Compute 3PL lower-asymptote guessing parameter `c` (`qs_guess_c`)."""
    n_safe = max(int(n), 2)
    if item_type == "single":
        return round(1.0 / n_safe, 4)
    if item_type == "sjt":
        return 0.2
    if item_type == "order":
        return round(max(0.02, 1.0 / math.factorial(n_safe)), 4)
    if item_type == "multi":
        return 0.05
    return 0.0


def normalize_confidence(confidence: Any) -> float:
    """Normalize a confidence label or probability into [0.0, 1.0]."""
    if confidence is None:
        return 0.5
    if isinstance(confidence, str):
        key = confidence.strip().lower().replace("-", "_").replace(" ", "_")
        if key in CONFIDENCE_LEVELS:
            return CONFIDENCE_LEVELS[key]
        try:
            val = float(key)
        except ValueError:
            return 0.5
    elif isinstance(confidence, (int, float)) and not isinstance(confidence, bool):
        val = float(confidence)
    else:
        return 0.5
    if math.isnan(val) or math.isinf(val):
        return 0.5
    if val > 1.0 and val <= 100.0:
        val = val / 100.0
    return max(0.0, min(1.0, val))


def brier_score(prob: float, outcome: float) -> float:
    """Brier score ``(p - y)^2`` in [0, 1] (lower is better; 0 is perfect)."""
    p = max(0.0, min(1.0, float(prob)))
    y = max(0.0, min(1.0, float(outcome)))
    return round((p - y) ** 2, 6)


def log_proper_score(prob: float, outcome: float, eps: float = 1e-6) -> float:
    """Strictly proper logarithmic scoring rule ``y*log(p) + (1-y)*log(1-p)``."""
    p = max(eps, min(1.0 - eps, float(prob)))
    y = max(0.0, min(1.0, float(outcome)))
    return round(y * math.log(p) + (1.0 - y) * math.log(1.0 - p), 6)


def guessing_penalty(
    raw_score: float,
    c: float = 0.25,
    dont_know: bool = False,
) -> float:
    """Formula-scoring adjustment penalizing random guessing vs honest 'don't know'.

    Correct answers earn +1.0, 'don't know' earns 0.0 (no penalty), and
    incorrect guesses on a 1/c-option item incur ``-c / (1 - c)`` penalty,
    making expected value of blind guessing 0.0.
    """
    if dont_know:
        return 0.0
    c_clamped = max(0.0, min(0.95, float(c)))
    s = max(0.0, min(1.0, float(raw_score)))
    if c_clamped <= 0.0:
        return round(s, 4)
    penalty_unit = c_clamped / (1.0 - c_clamped)
    adjusted = s - (1.0 - s) * penalty_unit
    return round(adjusted, 4)


def confidence_staked_score(
    raw_score: float,
    confidence: Any,
    c: float = 0.25,
    dont_know: bool = False,
) -> Dict[str, Any]:
    """Compute confidence-staked net points, Brier score, and log proper score.

    Staking high confidence amplifies reward when right and amplifies penalty
    when wrong (bluffing). Honest 'don't know' yields 0.0 stake penalty.
    """
    p = 0.0 if dont_know else normalize_confidence(confidence)
    s = 0.0 if dont_know else max(0.0, min(1.0, float(raw_score)))
    if dont_know:
        staked = 0.0
        brier = brier_score(0.0, 0.0)
        log_sc = 0.0
    else:
        # Strictly proper Brier-derived skill score scaled to [-2, +1]:
        # 1 - 2 * (p - s)^2 gives +1 for (p=1,s=1), 0 for p=0.5/wrong-ish, -1 for (p=1,s=0)
        # Combined with guessing-adjusted base to discourage blind high-confidence bluffing.
        guess_adj = guessing_penalty(s, c=c, dont_know=False)
        stake_mult = 0.5 + p  # 0.5 at p=0 .. 1.5 at p=1
        staked = round(guess_adj * stake_mult - (1.0 - s) * (p ** 2), 4)
        brier = brier_score(p, s)
        log_sc = log_proper_score(p, s)
    return {
        "raw_score": qs_round(s, 3),
        "confidence": round(p, 4),
        "dont_know": bool(dont_know),
        "guessing_adjusted": guessing_penalty(s, c=c, dont_know=dont_know),
        "staked_score": staked,
        "brier": brier,
        "log_score": log_sc,
    }


def calibration_metrics(records: Sequence[Dict[str, Any]]) -> Dict[str, Any]:
    """Compute ECE, mean Brier score, mean log score, and overconfidence index."""
    valid = [r for r in records if not r.get("dont_know")]
    if not valid:
        return {
            "n": 0,
            "mean_confidence": 0.0,
            "mean_accuracy": 0.0,
            "overconfidence": 0.0,
            "mean_brier": 0.0,
            "mean_log_score": 0.0,
            "ece": 0.0,
            "label": "Insufficient data",
        }
    probs = [normalize_confidence(r.get("confidence", 0.5)) for r in valid]
    scores = [max(0.0, min(1.0, float(r.get("score", 0.0)))) for r in valid]
    n = len(valid)
    mean_conf = sum(probs) / n
    mean_acc = sum(scores) / n
    overconf = mean_conf - mean_acc
    mean_brier = sum(brier_score(p, y) for p, y in zip(probs, scores)) / n
    mean_log = sum(log_proper_score(p, y) for p, y in zip(probs, scores)) / n

    # 5-bin Expected Calibration Error (ECE)
    bins: List[List[Tuple[float, float]]] = [[] for _ in range(5)]
    for p, y in zip(probs, scores):
        idx = min(4, int(p * 5))
        bins[idx].append((p, y))
    ece = 0.0
    for b in bins:
        if not b:
            continue
        bp = sum(x[0] for x in b) / len(b)
        by = sum(x[1] for x in b) / len(b)
        ece += (len(b) / n) * abs(bp - by)

    if abs(overconf) <= 0.10 and ece <= 0.12:
        label = "Well calibrated"
    elif overconf > 0.25:
        label = "Severely overconfident"
    elif overconf > 0.10:
        label = "Overconfident"
    elif overconf < -0.10:
        label = "Underconfident"
    else:
        label = "Mixed calibration"

    return {
        "n": n,
        "mean_confidence": round(mean_conf, 4),
        "mean_accuracy": round(mean_acc, 4),
        "overconfidence": round(overconf, 4),
        "mean_brier": round(mean_brier, 4),
        "mean_log_score": round(mean_log, 4),
        "ece": round(ece, 4),
        "label": label,
    }


def detect_bluffing(records: Sequence[Dict[str, Any]]) -> Dict[str, Any]:
    """Detect extreme guessing or high-confidence bluffing patterns."""
    if not records:
        return {
            "flagged": False,
            "bluff_rate": 0.0,
            "fast_guess_rate": 0.0,
            "high_conf_misses": 0,
            "reasons": [],
        }
    high_conf_misses = 0
    fast_guesses = 0
    answered = 0
    for r in records:
        if r.get("dont_know"):
            continue
        answered += 1
        p = normalize_confidence(r.get("confidence", 0.5))
        s = float(r.get("score", 0.0))
        if p >= 0.80 and s < 0.5:
            high_conf_misses += 1
        time_ms = r.get("timeMs", r.get("time_ms"))
        if isinstance(time_ms, (int, float)) and time_ms < 1500 and s < 0.5:
            fast_guesses += 1

    denom = max(answered, 1)
    bluff_rate = high_conf_misses / denom
    fast_rate = fast_guesses / denom
    reasons: List[str] = []
    if high_conf_misses >= 2 and bluff_rate >= 0.30:
        reasons.append(f"High-confidence misses: {high_conf_misses}/{answered} ({bluff_rate:.0%})")
    if fast_guesses >= 3 and fast_rate >= 0.35:
        reasons.append(f"Rapid wrong guesses (<1.5s): {fast_guesses}/{answered} ({fast_rate:.0%})")
    return {
        "flagged": bool(reasons),
        "bluff_rate": round(bluff_rate, 4),
        "fast_guess_rate": round(fast_rate, 4),
        "high_conf_misses": high_conf_misses,
        "reasons": reasons,
    }


def graded_record(key: Dict[str, Any], score: float, msg: Dict[str, Any]) -> Dict[str, Any]:
    """Build a graded response record (`qs_graded_record`)."""
    time_ms = msg.get("timeMs")
    return {
        "itemId": key["id"],
        "cat": key.get("category_id"),
        "topic": key.get("topic"),
        "difficulty": key.get("difficulty"),
        "type": key.get("type"),
        "score": float(score),
        "confidence": msg.get("confidence"),
        "timeMs": float(time_ms) if time_ms is not None else None,
        "gradedAt": qs_now(),
    }


def graded_list(g: Optional[Any]) -> List[Dict[str, Any]]:
    """Convert graded dict/list into a compact list (`qs_graded_list`)."""
    if not g:
        return []
    values = g.values() if isinstance(g, dict) else g
    return [
        {
            "itemId": r.get("itemId"),
            "score": r.get("score"),
            "confidence": r.get("confidence"),
            "timeMs": r.get("timeMs"),
        }
        for r in values
    ]


def _txt(val: Any) -> str:
    if val is None:
        return ""
    if isinstance(val, float) and math.isnan(val):
        return ""
    return str(val).strip()


def validate_items(
    items: Sequence[Dict[str, Any]], cats: Sequence[Dict[str, Any]]
) -> Dict[str, Any]:
    """Validate and normalize question-bank rows (`qs_validate_items`)."""
    errors: List[str] = []
    warnings: List[Dict[str, Any]] = []
    cat_ids = [_txt(c.get("category_id")).lower() for c in cats]
    cat_label = {
        _txt(c.get("category_id")).lower(): _txt(c.get("label")) for c in cats
    }
    out: List[Dict[str, Any]] = []
    seen: Dict[str, int] = {}
    prompts: Dict[str, str] = {}

    def err(row_num: int, msg: str) -> None:
        errors.append(f"items row {row_num}: {msg}")

    def warn(row_num: int, item_id: str, msg: str) -> None:
        warnings.append({"row": row_num, "id": item_id, "warning": msg})

    steps: Dict[str, List[Dict[str, Any]]] = {}
    step_indices: set = set()

    # Pass 1: scenario steps
    for idx, r in enumerate(items):
        row_num = idx + 2
        if _txt(r.get("type")).lower() != "step":
            continue
        step_indices.add(idx)
        item_id = _txt(r.get("id"))
        m = re.match(r"^(.+)\.([0-9]+)$", item_id)
        if not m:
            err(
                row_num,
                f"{item_id or '(no id)'}: step ids must be '<scenario id>.<step number>', e.g. GIT-050.1",
            )
            continue
        if item_id in seen:
            err(row_num, f"duplicate id '{item_id}' (also row {seen[item_id]})")
            continue
        seen[item_id] = row_num
        raw_opts = [_txt(r.get(f"option_{l.lower()}")) for l in QS_LETTERS]
        filled = [i for i, o in enumerate(raw_opts) if o]
        opts = raw_opts[: filled[-1] + 1] if filled else []
        if any(not o for o in opts):
            err(row_num, f"{item_id}: options must be contiguous (no empty option before a filled one)")
        if len(opts) < 2:
            err(row_num, f"{item_id}: a step needs at least 2 options")
        prompt = _txt(r.get("prompt"))
        if not prompt:
            err(row_num, f"{item_id}: empty step prompt")
        sc: Optional[List[float]] = None
        raw_sc = _txt(r.get("option_scores"))
        if raw_sc:
            parsed_sc = []
            for tok in re.split(r"[,;\s]+", raw_sc):
                if tok:
                    try:
                        parsed_sc.append(float(tok))
                    except ValueError:
                        pass
            if len(parsed_sc) != len(opts) or any(x < 0 or x > 1 for x in parsed_sc):
                err(row_num, f"{item_id}: option_scores need one value in 0-1 per option ({len(opts)})")
            else:
                sc = parsed_sc
                if max(sc) < 1:
                    warn(row_num, item_id, "no option scores 1 (best answer should score 1)")
        corr = [c for c in re.split(r"[,;\s]+", _txt(r.get("correct")).upper()) if c]
        valid_letters = QS_LETTERS[: max(len(opts), 1)]
        if sc:
            best = sc.index(max(sc))
        elif len(corr) == 1 and corr[0] in valid_letters:
            best = QS_LETTERS.index(corr[0])
        else:
            err(row_num, f"{item_id}: a step needs exactly one correct letter, or option_scores")
            best = 0
        expl = _txt(r.get("explanation"))
        if not expl:
            warn(row_num, item_id, "step without explanation (shown in the feedback)")
        code = _txt(r.get("code"))
        parent_id, step_num = m.group(1), int(m.group(2))
        steps.setdefault(parent_id, []).append(
            {
                "k": step_num,
                "row": row_num,
                "public": {
                    "prompt": prompt,
                    "code": code or None,
                    "lang": (_txt(r.get("code_lang")) or "r") if code else None,
                    "options": opts,
                },
                "key": {
                    "best": best,
                    "scores": sc,
                    "explanation": expl or None,
                },
            }
        )

    # Pass 2: main items
    for idx, r in enumerate(items):
        if idx in step_indices:
            continue
        row_num = idx + 2
        item_id = _txt(r.get("id"))
        prompt = _txt(r.get("prompt"))
        if not item_id and not prompt:
            continue
        if not item_id:
            err(row_num, "missing id")
            continue
        if item_id in seen:
            err(row_num, f"duplicate id '{item_id}' (also row {seen[item_id]})")
            continue
        seen[item_id] = row_num

        status = _txt(r.get("status")).lower() or "active"
        if status not in QS_STATUSES:
            err(row_num, f"{item_id}: status '{status}' must be one of {'/'.join(QS_STATUSES)}")
        cat = _txt(r.get("category")).lower()
        if cat not in cat_ids:
            err(row_num, f"{item_id}: category '{cat}' not in the categories sheet")
        diff_raw = _txt(r.get("difficulty"))
        diff = QS_DIFF.get(diff_raw.lower())
        if diff is None:
            err(row_num, f"{item_id}: difficulty '{diff_raw}' must be Easy/Moderate/Advanced")
        rating = _txt(r.get("difficulty_rating")).replace("\u2212", "-").upper()
        if rating and rating not in QS_RATING_B:
            err(row_num, f"{item_id}: difficulty_rating '{rating}' must be one of {', '.join(QS_RATING_B)}")
            rating = ""
        elif rating and diff and rating[0] != diff[0]:
            err(row_num, f"{item_id}: difficulty_rating '{rating}' does not match difficulty '{diff}'")
            rating = ""

        item_type = _txt(r.get("type")).lower()
        if item_type not in QS_TYPES:
            err(row_num, f"{item_id}: type '{item_type}' not in {'/'.join(QS_TYPES)}")
            continue
        if not prompt:
            err(row_num, f"{item_id}: empty prompt")
        norm_prompt = re.sub(r"\W+", " ", prompt.lower()).strip()
        prefix = "open|" if item_type == "open" else "auto|"
        pkey = f"{prefix}{norm_prompt}"
        if pkey in prompts and status in ("active", "starter"):
            warn(row_num, item_id, f"same prompt as {prompts[pkey]}")
        prompts.setdefault(pkey, item_id)

        raw_opts = [_txt(r.get(f"option_{l.lower()}")) for l in QS_LETTERS]
        filled = [i for i, o in enumerate(raw_opts) if o]
        opts = raw_opts[: filled[-1] + 1] if filled else []
        if any(not o for o in opts):
            err(row_num, f"{item_id}: options must be contiguous (no empty option before a filled one)")
        n = len(opts)
        corr = [c for c in re.split(r"[,;\s]+", _txt(r.get("correct")).upper()) if c]
        answer: Any = None
        scores: Optional[List[float]] = None
        steps_public: Optional[List[Dict[str, Any]]] = None
        irt_c_val: Optional[float] = None

        if item_type == "scenario":
            parts = steps.pop(item_id, [])
            parts.sort(key=lambda p: p["k"])
            if [p["k"] for p in parts] != list(range(1, len(parts) + 1)):
                err(row_num, f"{item_id}: scenario steps must be numbered {item_id}.1, {item_id}.2, ... without gaps")
            if len(parts) < 2:
                err(row_num, f"{item_id}: a scenario needs at least 2 steps (rows of type 'step' with id {item_id}.1, {item_id}.2, ...)")
            if n > 0:
                err(row_num, f"{item_id}: a scenario row has no options; put them on its step rows")
            steps_public = [p["public"] for p in parts]
            answer = [p["key"] for p in parts]
            n = len(parts)
            chances = [
                (sum(p["key"]["scores"]) / len(p["key"]["scores"]))
                if p["key"]["scores"]
                else 1.0 / max(len(p["public"]["options"]), 2)
                for p in parts
            ]
            irt_c_val = round(sum(chances) / len(chances), 4) if chances else 0.0
            if not _txt(r.get("explanation")):
                warn(row_num, item_id, "scenario without a debrief in 'explanation'")
        elif item_type not in ("open", "text"):
            if n < 2:
                err(row_num, f"{item_id}: {item_type} items need at least 2 options")
            valid_letters = QS_LETTERS[: max(n, 1)]
            bad = [c for c in corr if c not in valid_letters]
            if bad:
                err(row_num, f"{item_id}: 'correct' has invalid letters {','.join(bad)}")
            idx_list = [QS_LETTERS.index(c) for c in corr if c in valid_letters]
            if item_type == "single":
                if len(idx_list) != 1:
                    err(row_num, f"{item_id}: single items need exactly one correct letter")
                answer = idx_list[0] if idx_list else None
            elif item_type == "multi":
                if not idx_list:
                    err(row_num, f"{item_id}: multi items need at least one correct letter")
                if len(idx_list) == 1:
                    warn(row_num, item_id, "multi item with a single correct option (consider type=single)")
                if len(idx_list) == n and n > 0:
                    warn(row_num, item_id, "every option is correct")
                answer = sorted(set(idx_list))
            elif item_type == "order":
                if sorted(idx_list) != list(range(n)):
                    err(row_num, f"{item_id}: order items need every letter exactly once in 'correct'")
                answer = idx_list
            elif item_type == "sjt":
                raw_sc = _txt(r.get("option_scores"))
                sc_list = []
                for tok in re.split(r"[,;\s]+", raw_sc):
                    if tok:
                        try:
                            sc_list.append(float(tok))
                        except ValueError:
                            pass
                if len(sc_list) != n:
                    err(row_num, f"{item_id}: sjt items need one option_score per option ({n}), got {len(sc_list)}")
                elif any(x < 0 or x > 1 for x in sc_list):
                    err(row_num, f"{item_id}: option_scores must be between 0 and 1")
                elif sc_list and max(sc_list) < 1:
                    warn(row_num, item_id, "no option scores 1 (best answer should score 1)")
                scores = sc_list or None
                answer = sc_list.index(max(sc_list)) if sc_list else (idx_list[0] if idx_list else None)

            if not _txt(r.get("explanation")):
                warn(row_num, item_id, "no explanation (shown as feedback, strongly recommended)")
            for o in opts:
                if re.search(r"\b(all|none) of the above\b", o, flags=re.IGNORECASE):
                    warn(row_num, item_id, f"avoid '{o}'")
            if n >= 3 and item_type == "single" and answer is not None:
                lens = [len(o) for o in opts]
                ci = int(answer)
                other_mean = (sum(lens) - lens[ci]) / (n - 1)
                if other_mean > 0 and lens[ci] > 2.2 * other_mean:
                    warn(row_num, item_id, "correct option is much longer than the distractors (a give-away)")
        elif item_type == "open" and not _txt(r.get("expected_response")):
            warn(row_num, item_id, "open question without expected_response")

        raw_a, raw_b = _txt(r.get("irt_a")), _txt(r.get("irt_b"))
        a_val: Optional[float] = None
        b_val: Optional[float] = None
        if raw_a:
            try:
                a_val = float(raw_a)
            except ValueError:
                err(row_num, f"{item_id}: irt_a / irt_b must be numeric")
        if raw_b:
            try:
                b_val = float(raw_b)
            except ValueError:
                err(row_num, f"{item_id}: irt_a / irt_b must be numeric")

        code = _txt(r.get("code"))
        out.append(
            {
                "id": item_id,
                "status": status,
                "category_id": cat,
                "category": cat_label.get(cat, cat),
                "topic": _txt(r.get("topic")) or "General",
                "difficulty": diff,
                "difficulty_rank": (
                    list(QS_DIFF.values()).index(diff) + 1 if diff in QS_DIFF.values() else None
                ),
                "type": item_type,
                "auto_gradable": item_type != "open",
                "prompt": prompt,
                "code": code or None,
                "code_lang": (_txt(r.get("code_lang")) or "r") if code else None,
                "n_options": n if item_type not in ("open", "text") else 0,
                "options_json": (
                    json.dumps(steps_public)
                    if item_type == "scenario"
                    else (json.dumps(opts) if item_type not in ("open", "text") else None)
                ),
                "answer_json": (
                    json.dumps(answer)
                    if item_type == "scenario"
                    else (
                        json.dumps(answer if isinstance(answer, list) else [answer])
                        if answer is not None
                        else None
                    )
                ),
                "option_scores_json": json.dumps(scores) if scores else None,
                "explanation": _txt(r.get("explanation")) or None,
                "expected_response": _txt(r.get("expected_response")) or None,
                "irt_a": a_val if a_val is not None else QS_TYPE_A[item_type],
                "irt_b": (
                    b_val
                    if b_val is not None
                    else (QS_RATING_B[rating] if rating else QS_DIFF_B.get(diff or "", 0.0))
                ),
                "irt_c": irt_c_val if item_type == "scenario" else guess_c(item_type, n),
                "spa1": _txt(r.get("spa1")) or None,
                "spa2": _txt(r.get("spa2")) or None,
                "clinical_relevance": _txt(r.get("clinical_relevance")) or None,
                "format": _txt(r.get("format")) or None,
                "interview_priority": _txt(r.get("interview_priority")) or None,
                "source": _txt(r.get("source")) or None,
                "source_id": _txt(r.get("source_id")) or None,
                "source_section": _txt(r.get("source_section")) or None,
                "tags": _txt(r.get("tags")) or None,
            }
        )

    for parent, orphans in steps.items():
        for p in orphans:
            err(p["row"], f"step of '{parent}', but there is no scenario row with that id")

    return {"rows": out, "errors": errors, "warnings": warnings}
