"""Item grading, scoring weights, bank bundling, and item-bank helpers.

Ported from legacy R/engine.R, R/bank.R, R/build_bank.R, and R/admin.R with
exact numeric parity.
"""

from __future__ import annotations

import datetime as _dt
import json
import math
import random
import re
import unicodedata
from typing import Any, Dict, List, Optional, Sequence, Tuple, Union

PG_BANDS: Tuple[str, ...] = ("Starter", "A1", "A2", "B1", "B2")
QS_LETTERS: Tuple[str, ...] = ("A", "B", "C", "D", "E", "F", "G", "H")
QS_STATUSES: Tuple[str, ...] = ("active", "starter", "draft", "retired")
QS_TYPES: Tuple[str, ...] = ("single", "multi", "order", "sjt", "scenario", "open", "text")
QS_DIFF: Dict[str, str] = {
    "easy": "Easy",
    "moderate": "Moderate",
    "advanced": "Advanced",
}
DIFF_ORDER: Tuple[str, ...] = ("Easy", "Moderate", "Advanced")
DIFF_BG: Dict[str, str] = {
    "Easy": "#E8F5E9",
    "Moderate": "#FFF8E1",
    "Advanced": "#FFEBEE",
}
DIFF_BORDER: Dict[str, str] = {
    "Easy": "#4CAF50",
    "Moderate": "#FFA000",
    "Advanced": "#D32F2F",
}
QS_TYPE_A: Dict[str, float] = {
    "single": 1.2,
    "multi": 1.4,
    "order": 1.3,
    "sjt": 1.1,
    "scenario": 1.5,
    "text": 1.3,
    "open": 1.0,
}
QS_DIFF_B: Dict[str, float] = {
    "Easy": -1.0,
    "Moderate": 0.0,
    "Advanced": 1.2,
}
QS_RATING_B: Dict[str, float] = {
    "E-": -1.5,
    "E": -1.0,
    "E+": -0.6,
    "M-": -0.3,
    "M": 0.0,
    "M+": 0.4,
    "A-": 0.8,
    "A": 1.2,
    "A+": 1.7,
}
QS_BUNDLE_COLUMNS: Tuple[str, ...] = (
    "id",
    "status",
    "category_id",
    "topic",
    "difficulty",
    "type",
    "prompt",
    "code",
    "code_lang",
    "options_json",
    "answer_json",
    "option_scores_json",
    "explanation",
    "expected_response",
    "irt_a",
    "irt_b",
    "irt_c",
    "spa1",
    "spa2",
    "clinical_relevance",
    "format",
    "interview_priority",
    "source_id",
    "source_section",
)

_PINYIN_TONES: Dict[str, Tuple[str, str, str, str]] = {
    "a": ("\u0101", "\u00e1", "\u01ce", "\u00e0"),
    "e": ("\u0113", "\u00e9", "\u011b", "\u00e8"),
    "i": ("\u012b", "\u00ed", "\u01d0", "\u00ec"),
    "o": ("\u014d", "\u00f3", "\u01d2", "\u00f2"),
    "u": ("\u016b", "\u00fa", "\u01d4", "\u00f9"),
    "\u00fc": ("\u01d6", "\u01d8", "\u01da", "\u01dc"),
}

_PINYIN_TOKEN_RE = re.compile(r"^(?:[A-Za-z\u00fc\u00dc:]+[0-5])+$")
_PINYIN_SYL_RE = re.compile(r"[A-Za-z\u00fc\u00dc:]+[0-5]")


def qs_round(x: float, d: int = 0) -> float:
    """Round half up, matching R's `qs_round` / `pg_round` and JS `Math.round`."""
    m = 10.0 ** d
    return math.floor(x * m + 0.5) / m


def qs_now() -> str:
    """UTC ISO-8601 timestamp matching legacy `qs_now()`."""
    return _dt.datetime.now(_dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def band(score: float) -> int:
    """Map a 0-10 score to band 1..5 (`qs_band` / `pg_band`)."""
    val = int(math.floor(score / 2.0 + 1e-9)) + 1
    return max(1, min(5, val))


def iv_rating(g: Optional[Dict[str, Any]]) -> Optional[float]:
    """Extract numeric interview rating from a grade record (`qs_iv_rating`)."""
    if not g or g.get("skipped") is True or g.get("grade") == "skipped":
        return None
    sc = g.get("score")
    if isinstance(sc, (int, float)) and not isinstance(sc, bool) and not math.isnan(sc):
        return float(sc)
    legacy = {"correct": 5.0, "partial": 2.5, "wrong": 0.0}
    grade = g.get("grade")
    if isinstance(grade, str) and grade in legacy:
        return legacy[grade]
    return None


def pinyin_marks(text: str) -> str:
    """Convert numbered pinyin (`ni3 hao3`, `lv4`) to tone-marked pinyin (`pg_pinyin_marks`)."""

    def _syl(y: str) -> str:
        tone = int(y[-1])
        base = re.sub(r"u:|v", "\u00fc", y[:-1])
        if tone in (0, 5):
            return base
        ch = list(base)
        low = [c.lower() for c in ch]
        vowels = [idx for idx, c in enumerate(low) if c in _PINYIN_TONES]
        if not vowels:
            return base
        if "a" in low:
            k = low.index("a")
        elif "e" in low:
            k = low.index("e")
        elif "ou" in "".join(low):
            k = low.index("o")
        else:
            k = vowels[-1]
        mark = _PINYIN_TONES[low[k]][tone - 1]
        ch[k] = mark if ch[k] == low[k] else mark.upper()
        return "".join(ch)

    tokens = str(text).split(" ")
    out: List[str] = []
    for tok in tokens:
        if _PINYIN_TOKEN_RE.match(tok):
            parts = _PINYIN_SYL_RE.findall(tok)
            out.append("".join(_syl(p) for p in parts))
        else:
            out.append(tok)
    return " ".join(out)


def _fold_accents(text: str) -> str:
    nfd = unicodedata.normalize("NFD", text)
    return "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn")


def norm_text(text: str) -> str:
    """Normalise typed answer text (`pg_norm_text`)."""
    s = re.sub(r"\s+", " ", str(text))
    s = re.sub(r"['\u2019\u2018`]", "", s)
    s = re.sub(
        r"[\u064B-\u065F\u0670\u0640\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7\u0300\u0301]",
        "",
        s,
    )
    s = s.replace("\u0401", "\u0415").replace("\u0451", "\u0435")
    s = pinyin_marks(s.strip()).lower()
    s = "".join(
        ch for ch in s if unicodedata.category(ch)[0] not in ("P", "S")
    )
    return re.sub(r"\s+", " ", s).strip()


def grade_text(accepted: Union[str, Sequence[str]], typed: Optional[str]) -> Dict[str, Any]:
    """Grade a typed answer against accepted answers (`pg_grade_text`)."""
    if isinstance(accepted, str):
        raw_acc = accepted.split("|")
    else:
        raw_acc = []
        for item in accepted:
            raw_acc.extend(str(item).split("|"))
    acc = [a for a in raw_acc if a.strip()]
    t = norm_text(typed or "")
    if not t or not acc:
        return {"score": 0.0, "match": "none"}
    norm_acc = [norm_text(a) for a in acc]
    t_nos = t.replace(" ", "")
    if any(a.replace(" ", "") == t_nos for a in norm_acc):
        return {"score": 1.0, "match": "exact"}
    t_fold = _fold_accents(t).replace(" ", "")
    if any(_fold_accents(a).replace(" ", "") == t_fold for a in norm_acc):
        return {"score": 0.5, "match": "accents"}
    return {"score": 0.0, "match": "none"}


def grade_scenario(
    keys: Sequence[Dict[str, Any]], response: Optional[Dict[str, Any]]
) -> Dict[str, Any]:
    """Grade a multi-step scenario (`qs_grade_scenario`)."""
    dk = response is None or bool(response.get("dontKnow"))
    raw_steps = [] if dk else list(response.get("steps") or [])
    step_scores: List[float] = []
    for k, key in enumerate(keys):
        ch: Optional[int] = None
        if k < len(raw_steps) and raw_steps[k] is not None:
            try:
                ch = int(raw_steps[k])
            except (TypeError, ValueError):
                ch = None
        sc = key.get("scores")
        if ch is None or ch < 0:
            v = 0.0
        elif sc and any(x is not None for x in sc):
            v = float(sc[ch]) if ch < len(sc) and sc[ch] is not None else 0.0
        else:
            best = key.get("best")
            if isinstance(best, (list, tuple)):
                best = best[0] if best else -1
            v = 1.0 if ch == int(best) else 0.0
        step_scores.append(qs_round(v, 3))

    score = (
        qs_round(max(0.0, min(1.0, sum(step_scores) / len(step_scores))), 3)
        if step_scores
        else 0.0
    )
    return {
        "score": score,
        "correct": score >= 0.999,
        "partial": 0.0 < score < 0.999,
        "steps": step_scores,
    }


def grade_item(
    item_type: str,
    answer: Any,
    response: Optional[Dict[str, Any]],
    scores: Optional[Sequence[float]] = None,
) -> Dict[str, Any]:
    """Grade one assessment item (`qs_grade` & `pg_grade`).

    Supports ``single``, ``sjt``, ``multi``, ``order``, ``scenario``, and ``text``.
    """
    if item_type == "scenario":
        return grade_scenario(answer, response)

    score = 0.0
    dk = response is None or bool(response.get("dontKnow"))
    if not dk and response is not None:
        if item_type == "text":
            score = grade_text(answer, response.get("text"))["score"]
        else:
            if isinstance(answer, str) and "|" in answer:
                ans_list = [int(x) for x in answer.split("|") if x.strip() != ""]
            elif isinstance(answer, (list, tuple)):
                ans_list = [int(x) for x in answer]
            else:
                ans_list = [int(answer)]

            sc_list = [float(x) for x in scores] if scores else None

            if item_type in ("single", "sjt"):
                raw_ch = response.get("choice")
                try:
                    ch = int(raw_ch) if raw_ch is not None and not isinstance(raw_ch, bool) else None
                except (TypeError, ValueError):
                    ch = None
                if ch is None:
                    score = 0.0
                elif sc_list is not None:
                    score = sc_list[ch] if 0 <= ch < len(sc_list) else 0.0
                else:
                    score = 1.0 if ch == ans_list[0] else 0.0
            elif item_type == "multi":
                raw_choices = response.get("choices") or []
                chosen = sorted({int(x) for x in raw_choices})
                ans_set = set(ans_list)
                hits = sum(1 for c in chosen if c in ans_set)
                fa = len(chosen) - hits
                if len(chosen) == len(ans_set) and set(chosen) == ans_set:
                    score = 1.0
                else:
                    score = max(0.0, (hits - fa) / max(len(ans_list), 1))
            elif item_type == "order":
                raw_ord = response.get("order") or []
                ord_list = [int(x) for x in raw_ord]
                n = len(ans_list)
                pos = [ord_list.index(a) if a in ord_list else None for a in ans_list]
                conc = 0
                tot = 0
                for i in range(n - 1):
                    for j in range(i + 1, n):
                        tot += 1
                        if pos[i] is not None and pos[j] is not None and pos[i] < pos[j]:
                            conc += 1
                exact = len(ord_list) == n and ord_list == ans_list
                score = 1.0 if exact else max(0.0, 2.0 * (conc / max(tot, 1)) - 1.0)

    score = qs_round(max(0.0, min(1.0, score)), 3)
    return {
        "score": score,
        "correct": score >= 0.999,
        "partial": 0.0 < score < 0.999,
    }


def testwise_audit(rows: Sequence[Dict[str, Any]]) -> str:
    """Audit single-choice and SJT items for longest-option giveaway (`qs_testwise_audit`)."""
    live = [
        r
        for r in rows
        if r.get("type") in ("single", "sjt")
        and r.get("status", "active") in ("active", "starter")
    ]
    if not live:
        return "Test-wiseness audit: no single-choice items."
    got = 0.0
    chance = 0.0
    for r in live:
        opts = r.get("options")
        if opts is None:
            opts = json.loads(r.get("options_json") or "[]")
        ans_raw = r.get("answer")
        if ans_raw is None:
            ans_str = re.sub(r"[^0-9]", "", str(r.get("answer_json") or "0"))
            ans = int(ans_str) if ans_str else 0
        else:
            ans = int(ans_raw[0] if isinstance(ans_raw, list) else ans_raw)
        sc = r.get("option_scores")
        if sc is None and r.get("option_scores_json"):
            sc = json.loads(r["option_scores_json"])
        lengths = [len(str(o)) for o in opts]
        pick = lengths.index(max(lengths))
        got += float(sc[pick]) if sc else (1.0 if pick == ans else 0.0)
        chance += (sum(sc) / len(sc)) if sc else (1.0 / max(len(opts), 1))
    return (
        f"Test-wiseness audit: 'pick the longest option' would score "
        f"{100.0 * got / len(live):.0f}% (chance {100.0 * chance / len(live):.0f}%). "
        f"Keep these close."
    )


def categories_list(cats: Sequence[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Normalize category definitions (`qs_categories_list`)."""
    out: List[Dict[str, Any]] = []
    for c in cats:
        entry: Dict[str, Any] = {
            "category_id": str(c.get("category_id", "")).strip().lower(),
            "label": str(c.get("label", "")).strip(),
            "short": str(c.get("short", "")).strip(),
            "color": str(c.get("color", "")).strip(),
            "color2": str(c.get("color2", "")).strip(),
            "order": int(float(c.get("order", 0) or 0)),
            "group": str(c.get("group", "")).strip(),
            "tagline": str(c.get("tagline", "")).strip(),
        }
        for k in range(1, 6):
            entry[f"level_{k}"] = str(c.get(f"level_{k}", "")).strip()
        out.append(entry)
    return out


def bundle_json(
    bank: Sequence[Dict[str, Any]],
    categories: Sequence[Dict[str, Any]],
    version: str,
    secure: bool = True,
) -> str:
    """Serialize question bank to JSON bundle, optionally stripping keys (`qs_bundle_json`)."""
    columns: Dict[str, List[Any]] = {col: [] for col in QS_BUNDLE_COLUMNS}
    for row in bank:
        is_auto = row.get("type") != "open"
        for col in QS_BUNDLE_COLUMNS:
            val = row.get(col)
            if secure and is_auto and col in ("answer_json", "option_scores_json", "explanation"):
                val = None
            columns[col].append(val)
    payload = {
        "schema": "polyglotr/bank@2",
        "version": version,
        "built": qs_now(),
        "secure": secure,
        "categories": list(categories),
        "items": columns,
    }
    return json.dumps(payload, ensure_ascii=False)


def draw_from_section(
    pool: Sequence[Dict[str, Any]],
    n_blocks: int,
    seed: Optional[int] = None,
) -> Dict[str, Any]:
    """Draw balanced Easy/Moderate/Advanced blocks from a section (`draw_from_section`)."""
    rng = random.Random(seed)
    valid_pool = [r for r in pool if r.get("dif_norm") in DIFF_ORDER]
    avail = {d: sum(1 for r in valid_pool if r.get("dif_norm") == d) for d in DIFF_ORDER}
    short = [d for d in DIFF_ORDER if avail[d] < n_blocks]
    msgs: List[str] = []
    if short:
        short_str = ", ".join(short)
        avail_str = ", ".join(f"{d}={avail[d]}" for d in short)
        msgs.append(
            f"not enough questions for {short_str} (available: {avail_str} | requested: {n_blocks} each)"
        )
    used: set = set()
    drawn: List[Dict[str, Any]] = []
    for b in range(1, n_blocks + 1):
        for d in DIFF_ORDER:
            cand = [
                r
                for r in valid_pool
                if r.get("dif_norm") == d and r.get("question_id") not in used
            ]
            if not cand:
                continue
            pick = dict(rng.choice(cand))
            used.add(pick.get("question_id"))
            pick["block"] = b
            drawn.append(pick)
    return {"data": drawn, "msgs": msgs}


def bank_script_tag(bundle_str: str) -> str:
    """Wrap a JSON bank bundle safely in a `<script>` tag (`qs_bank_tag`)."""
    safe = bundle_str.replace("<", "\\u003c")
    return f'<script type="application/json" id="polyglotr-bank">{safe}</script>'
