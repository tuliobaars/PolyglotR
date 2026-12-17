"""Tests for penalization, confidence staking, adaptive selection, validation & mastery."""

from __future__ import annotations

import json
import math

import pytest

from polyglotr.assessment.adaptive import (
    fisher_information,
    item_key,
    map_columns,
    normalize_difficulty,
    select_next_item,
)
from polyglotr.assessment.mastery import (
    MasteryState,
    next_review_interval,
    retention_probability,
    update_mastery,
)
from polyglotr.assessment.penalization import (
    brier_score,
    calibration_metrics,
    confidence_staked_score,
    detect_bluffing,
    graded_list,
    graded_record,
    guessing_penalty,
    log_proper_score,
    normalize_confidence,
    validate_items,
)
from polyglotr.assessment.scoring import (
    bank_script_tag,
    bundle_json,
    categories_list,
    draw_from_section,
    testwise_audit as run_testwise_audit,
)


def test_confidence_staking_and_proper_scoring():
    assert normalize_confidence("high") == 0.90
    assert normalize_confidence("85") == 0.85
    assert normalize_confidence("invalid") == 0.5
    assert normalize_confidence(None) == 0.5
    assert normalize_confidence(float("nan")) == 0.5

    assert brier_score(1.0, 1.0) == 0.0
    assert brier_score(1.0, 0.0) == 1.0
    assert log_proper_score(0.9, 1.0) > log_proper_score(0.1, 1.0)

    # Honest don't know beats blind wrong guess
    dk = confidence_staked_score(0.0, "high", c=0.25, dont_know=True)
    bluff = confidence_staked_score(0.0, "certain", c=0.25, dont_know=False)
    right = confidence_staked_score(1.0, "high", c=0.25, dont_know=False)
    assert dk["staked_score"] == 0.0
    assert bluff["staked_score"] < dk["staked_score"] < right["staked_score"]
    assert guessing_penalty(1.0, c=0.0) == 1.0
    assert guessing_penalty(0.0, c=0.25) == pytest.approx(-1 / 3, abs=1e-3)


def test_calibration_metrics_and_bluff_detection():
    empty = calibration_metrics([])
    assert empty["n"] == 0
    assert detect_bluffing([])["flagged"] is False

    well = [
        {"confidence": 0.95, "score": 1.0, "timeMs": 4000},
        {"confidence": 0.90, "score": 1.0, "timeMs": 3500},
        {"confidence": 0.10, "score": 0.0, "timeMs": 3000},
    ]
    assert calibration_metrics(well)["label"] == "Well calibrated"
    assert detect_bluffing(well)["flagged"] is False

    under = [
        {"confidence": 0.2, "score": 1.0, "timeMs": 3000},
        {"confidence": 0.3, "score": 1.0, "timeMs": 3000},
    ]
    assert calibration_metrics(under)["label"] == "Underconfident"
    mild_over = [
        {"confidence": 0.70, "score": 0.5, "timeMs": 3000},
        {"confidence": 0.70, "score": 0.5, "timeMs": 3000},
    ]
    assert calibration_metrics(mild_over)["label"] == "Overconfident"

    bluffer = [
        {"confidence": 0.95, "score": 0.0, "timeMs": 800},
        {"confidence": 0.90, "score": 0.0, "timeMs": 700},
        {"confidence": 0.92, "score": 0.0, "timeMs": 600},
    ]
    cal = calibration_metrics(bluffer)
    assert cal["label"] == "Severely overconfident"
    bluff = detect_bluffing(bluffer)
    assert bluff["flagged"] is True
    assert len(bluff["reasons"]) == 2


def test_adaptive_selection_and_helpers():
    assert fisher_information(0.0, 1.5, 0.0, 0.25) > fisher_information(3.0, 1.5, 0.0, 0.25)
    bank = [
        {"id": "Q1", "type": "single", "category_id": "py", "irt_a": 1.2, "irt_b": -1.5, "irt_c": 0.25, "answer_json": "[0]"},
        {"id": "Q2", "type": "single", "category_id": "py", "irt_a": 1.5, "irt_b": 0.0, "irt_c": 0.25, "answer_json": "[1]"},
        {"id": "Q3", "type": "single", "category_id": "py", "irt_a": 1.2, "irt_b": 1.8, "irt_c": 0.25, "answer_json": "[2]"},
        {"id": "Q4", "type": "open", "category_id": "py", "irt_a": 1.0, "irt_b": 0.0, "irt_c": 0.0},
    ]
    nxt = select_next_item(0.0, bank)
    assert nxt is not None and nxt["id"] == "Q2"
    nxt2 = select_next_item(1.7, bank, asked_ids=["Q2"])
    assert nxt2 is not None and nxt2["id"] == "Q3"
    assert select_next_item(0.0, bank, asked_ids=["Q1", "Q2", "Q3"]) is None

    k = item_key(bank, "Q2")
    assert k["answer"] == [1]
    with pytest.raises(KeyError):
        item_key(bank, "NOPE")

    assert normalize_difficulty("easy") == "Easy"
    assert normalize_difficulty("Mod") == "Moderate"
    assert normalize_difficulty("ADVANCED") == "Advanced"
    assert normalize_difficulty("weird") is None

    mapped = map_columns([{"Question ID": " Q1 ", "Expected Response": " ans "}])
    assert mapped[0]["question_id"] == "Q1"
    assert mapped[0]["expected_response"] == "ans"


def test_mastery_decay_and_spacing():
    st = MasteryState(concept_id="closures")
    assert retention_probability(0.0, 2.0) == 1.0
    assert retention_probability(2.0, 2.0) == pytest.approx(math.exp(-1.0), abs=1e-5)
    assert next_review_interval(10.0, 0.85) > 1.5

    st1 = update_mastery(st, score=1.0, current_day=1.0, confidence=0.9)
    st2 = update_mastery(st1, score=1.0, current_day=3.0, confidence=0.9)
    st3 = update_mastery(st2, score=1.0, current_day=8.0, confidence=0.8)
    assert st3.repetitions == 3
    assert st3.stability_days > st2.stability_days > st1.stability_days

    lapsed = update_mastery(st3, score=0.0, current_day=12.0, confidence=0.95)
    assert lapsed.repetitions == 0
    assert lapsed.lapses == 1
    assert lapsed.stability_days < st3.stability_days
    assert lapsed.to_dict()["concept_id"] == "closures"


def test_validate_items_audit_bundle_and_draw():
    cats = [{"category_id": "py", "label": "Python", "short": "Py", "order": "1"}]
    items = [
        {
            "id": "PY-1",
            "category": "py",
            "difficulty": "Easy",
            "difficulty_rating": "E+",
            "type": "single",
            "prompt": "What is len([1,2])?",
            "option_a": "2",
            "option_b": "3",
            "option_c": "All of the above",
            "correct": "A",
            "explanation": "Two elements.",
        },
        {
            "id": "PY-2",
            "category": "py",
            "difficulty": "Moderate",
            "type": "multi",
            "prompt": "Select immutable types",
            "option_a": "tuple",
            "option_b": "str",
            "option_c": "list",
            "correct": "A,B",
            "explanation": "Tuples and strings are immutable.",
        },
        {
            "id": "PY-3",
            "category": "py",
            "difficulty": "Moderate",
            "type": "order",
            "prompt": "Order phases",
            "option_a": "Parse",
            "option_b": "Compile",
            "option_c": "Run",
            "correct": "A,B,C",
            "explanation": "Standard pipeline.",
        },
        {
            "id": "PY-4",
            "category": "py",
            "difficulty": "Advanced",
            "type": "sjt",
            "prompt": "Best refactor?",
            "option_a": "Extract helper",
            "option_b": "Copy paste",
            "option_scores": "1.0, 0.2",
            "explanation": "DRY.",
        },
        {
            "id": "PY-5",
            "category": "py",
            "difficulty": "Advanced",
            "type": "scenario",
            "prompt": "Debug a memory leak",
            "explanation": "Debrief",
        },
        {
            "id": "PY-5.1",
            "type": "step",
            "prompt": "Step 1",
            "option_a": "Profile",
            "option_b": "Guess",
            "correct": "A",
            "explanation": "Always profile.",
        },
        {
            "id": "PY-5.2",
            "type": "step",
            "prompt": "Step 2",
            "option_a": "Fix reference cycle",
            "option_b": "Reboot",
            "option_scores": "1.0, 0.1",
            "explanation": "Break cycle.",
        },
        {
            "id": "PY-6",
            "category": "py",
            "difficulty": "Easy",
            "type": "open",
            "prompt": "Explain generators",
            "expected_response": "Lazy iterators with yield",
        },
    ]
    v = validate_items(items, cats)
    assert v["errors"] == []
    assert len(v["rows"]) == 6
    assert "Test-wiseness audit" in run_testwise_audit(v["rows"])
    assert "no single-choice items" in run_testwise_audit([])

    # Exercise validation error & warning branches
    bad_items = [
        {"id": "", "prompt": "no id"},
        {"id": "BAD-1", "status": "bogus", "category": "missing", "difficulty": "Nope", "difficulty_rating": "Z+", "type": "single", "prompt": "", "option_a": "", "option_b": "B", "correct": "Z"},
        {"id": "BAD-1", "category": "py", "difficulty": "Easy", "type": "single", "prompt": "dup id", "option_a": "a", "option_b": "b", "correct": "A"},
        {"id": "BAD-2", "category": "py", "difficulty": "Easy", "difficulty_rating": "A+", "type": "unknown", "prompt": "bad type"},
        {"id": "BAD-3", "category": "py", "difficulty": "Easy", "type": "sjt", "prompt": "sjt", "option_a": "a", "option_b": "b", "option_scores": "2.0, -1.0"},
        {"id": "BAD-4", "category": "py", "difficulty": "Easy", "type": "order", "prompt": "ord", "option_a": "a", "option_b": "b", "correct": "A"},
        {"id": "BAD-5", "category": "py", "difficulty": "Easy", "type": "multi", "prompt": "m", "option_a": "a", "option_b": "b", "correct": "A,B", "irt_a": "nan_str", "irt_b": "bad"},
        {"id": "ORPHAN.1", "type": "step", "prompt": "", "option_a": "x", "correct": "Z"},
        {"id": "BADSTEP", "type": "step", "prompt": "bad step id"},
        {"id": "SC-BAD", "category": "py", "difficulty": "Easy", "type": "scenario", "prompt": "empty scenario", "option_a": "nope"},
    ]
    v_bad = validate_items(bad_items, cats)
    assert len(v_bad["errors"]) >= 8

    cl = categories_list(cats)
    b = bundle_json(v["rows"], cl, "2026.12.17-test", secure=True)
    parsed = json.loads(b)
    assert parsed["secure"] is True
    assert parsed["items"]["answer_json"][0] is None
    assert "<script" in bank_script_tag(b)

    rec = graded_record({"id": "PY-1", "category_id": "py", "type": "single"}, 1.0, {"confidence": 0.8, "timeMs": 1200})
    assert graded_list({"PY-1": rec})[0]["itemId"] == "PY-1"

    pool = [
        {"question_id": "E1", "dif_norm": "Easy"},
        {"question_id": "M1", "dif_norm": "Moderate"},
        {"question_id": "A1", "dif_norm": "Advanced"},
    ]
    drawn = draw_from_section(pool, n_blocks=2, seed=42)
    assert len(drawn["data"]) == 3
    assert len(drawn["msgs"]) == 1
