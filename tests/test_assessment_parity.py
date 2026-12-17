"""Numeric parity tests comparing Python assessment core against R golden outputs."""

from __future__ import annotations

import math

import pytest

from polyglotr.assessment.adaptive import (
    domain_score,
    eap,
    level,
    level_value,
    prob_3pl,
    score10,
    score_category,
)
from polyglotr.assessment.penalization import guess_c
from polyglotr.assessment.scoring import (
    band,
    grade_item,
    grade_scenario,
    grade_text,
    iv_rating,
    pinyin_marks,
    qs_round,
)


def test_eap_golden_parity():
    # Golden outputs computed directly via Rscript from R/engine.R
    r1 = eap([1.2, 1.4, 1.3, 1.1], [-1.0, 0.0, 0.8, 1.5], [0.25, 0.05, 0.0417, 0.2], [1, 1, 0.5, 0])
    assert r1 == {"theta": 0.506, "se": 0.814}

    r2 = eap([1.2, 1.2, 1.2], [-1.5, 0.0, 1.5], [0.25, 0.25, 0.25], [1, 1, 1])
    assert r2 == {"theta": 0.915, "se": 1.106}

    r3 = eap([1.2, 1.2, 1.2], [-1.5, 0.0, 1.5], [0.25, 0.25, 0.25], [0, 0, 0])
    assert r3 == {"theta": -1.419, "se": 0.906}


def test_score10_band_level_parity():
    thetas = [-3.0, -2.5, -1.75, -1.0, -0.25, 0.0, 0.8, 1.15, 1.5, 2.5, 3.0]
    expected_s10 = [0.0, 0.0, 1.0, 2.0, 4.0, 4.5, 6.0, 7.0, 8.0, 10.0, 10.0]
    assert [score10(t) for t in thetas] == expected_s10
    assert score10(None) is None
    assert score10(float("nan")) is None

    scores = [0, 1.9, 2.0, 4.0, 6.0, 8.0, 10.0]
    assert [band(s) for s in scores] == [1, 1, 2, 3, 4, 5, 5]

    lvl_thetas = [-2.0, -1.5, -0.5, 0.0, 0.5, 1.5, 2.0]
    assert [level(t) for t in lvl_thetas] == [1, 2, 3, 3, 4, 5, 5]

    lv_thetas = [-2.5, -2.0, -1.25, 0.0, 0.75, 2.0, 2.5]
    assert [level_value(t) for t in lv_thetas] == [1.0, 1.0, 1.75, 3.0, 3.75, 5.0, 5.0]

    assert domain_score(0.5, [1.2, 1.4, 1.0], [-1.0, 0.0, 1.2]) == 62


def test_guess_c_parity():
    assert guess_c("single", 4) == 0.25
    assert guess_c("single", 3) == 0.3333
    assert guess_c("order", 4) == 0.0417
    assert guess_c("order", 6) == 0.02
    assert guess_c("multi", 5) == 0.05
    assert guess_c("sjt", 4) == 0.2
    assert guess_c("open", 0) == 0.0


def test_prob_3pl_and_round_parity():
    assert math.isclose(prob_3pl(0.0, 1.0, 0.0, 0.25), 0.625, rel_tol=1e-9)
    assert qs_round(2.5, 0) == 3.0
    assert qs_round(2.45, 1) == 2.5


def test_grade_item_all_types_parity():
    # single
    assert grade_item("single", 2, {"choice": 2}) == {"score": 1.0, "correct": True, "partial": False}
    assert grade_item("single", 2, {"choice": 1}) == {"score": 0.0, "correct": False, "partial": False}
    assert grade_item("single", 2, {"dontKnow": True}) == {"score": 0.0, "correct": False, "partial": False}

    # sjt
    assert grade_item("sjt", 0, {"choice": 1}, scores=[1.0, 0.6, 0.2, 0.0]) == {
        "score": 0.6,
        "correct": False,
        "partial": True,
    }

    # multi
    assert grade_item("multi", [0, 2], {"choices": [0, 2]})["score"] == 1.0
    assert grade_item("multi", [0, 2], {"choices": [0]})["score"] == 0.5
    assert grade_item("multi", [0, 2], {"choices": [0, 1]})["score"] == 0.0

    # order
    assert grade_item("order", [2, 0, 1], {"order": [2, 0, 1]})["score"] == 1.0
    assert grade_item("order", "2|0|1", {"order": [2, 1, 0]})["score"] == 0.333

    # scenario
    keys = [{"best": 1}, {"scores": [0.2, 1.0, 0.5]}]
    sc = grade_scenario(keys, {"steps": [1, 2]})
    assert sc == {"score": 0.75, "correct": False, "partial": True, "steps": [1.0, 0.5]}

    # text & pinyin
    assert pinyin_marks("ni3 hao3 lv4 xie4xie5") == "n\u01d0 h\u01ceo l\u01dc xi\u00e8xie"
    assert grade_text("t\u00eam", "T\u00eam!") == {"score": 1.0, "match": "exact"}
    assert grade_text("t\u00eam", "tem") == {"score": 0.5, "match": "accents"}
    assert grade_text(["\u6c34", "shu\u01d0"], "shui3") == {"score": 1.0, "match": "exact"}
    assert grade_item("text", "t\u00eam", {"text": "tem"})["score"] == 0.5


def test_score_category_and_iv_rating_parity():
    resp = [
        {"a": 1.2, "b": -1.0, "c": 0.25, "score": 1.0},
        {"a": 1.4, "b": 0.0, "c": 0.05, "score": 1.0},
        {"a": 1.3, "b": 0.8, "c": 0.0417, "score": 0.5},
        {"a": 1.1, "b": 1.5, "c": 0.2, "score": 0.0},
    ]
    cat = score_category(resp, [1.2, 1.4, 1.3, 1.1], [-1.0, 0.0, 0.8, 1.5], self_rating=7.0)
    assert cat["theta"] == 0.506
    assert cat["se"] == 0.814
    assert cat["score"] == score10(0.506)
    assert cat["gap"] == qs_round(7.0 - cat["score"], 1)
    assert cat["n"] == 4

    assert iv_rating({"score": 4}) == 4.0
    assert iv_rating({"grade": "partial"}) == 2.5
    assert iv_rating({"skipped": True, "score": 5}) is None
