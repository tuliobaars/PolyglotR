"""Spaced-repetition mastery decay and optimal review interval scheduling."""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Dict


@dataclass
class MasteryState:
    """Per-concept mastery and spaced-repetition state."""

    concept_id: str
    stability_days: float = 1.0
    ease_factor: float = 2.5
    repetitions: int = 0
    lapses: int = 0
    last_score: float = 0.0
    last_reviewed_day: float = 0.0

    def to_dict(self) -> Dict[str, object]:
        return {
            "concept_id": self.concept_id,
            "stability_days": round(self.stability_days, 4),
            "ease_factor": round(self.ease_factor, 4),
            "repetitions": self.repetitions,
            "lapses": self.lapses,
            "last_score": round(self.last_score, 4),
            "last_reviewed_day": round(self.last_reviewed_day, 4),
        }


def retention_probability(elapsed_days: float, stability_days: float) -> float:
    """Ebbinghaus exponential retention curve ``R(t) = exp(-t / S)``."""
    t = max(0.0, float(elapsed_days))
    s = max(0.05, float(stability_days))
    return round(math.exp(-t / s), 6)


def next_review_interval(
    stability_days: float, target_retention: float = 0.85
) -> float:
    """Days until retention decays to ``target_retention``."""
    r = max(0.05, min(0.99, float(target_retention)))
    s = max(0.05, float(stability_days))
    return round(-s * math.log(r), 4)


def update_mastery(
    state: MasteryState,
    score: float,
    current_day: float,
    confidence: float = 0.7,
) -> MasteryState:
    """Update spaced-repetition stability and ease factor after a review.

    Combines SM-2 ease adjustment with confidence-aware stability updates:
    - Correct + high confidence strengthens stability faster.
    - Wrong + high confidence (overconfident lapse) resets stability sharply.
    """
    s = max(0.0, min(1.0, float(score)))
    conf = max(0.0, min(1.0, float(confidence)))
    elapsed = max(0.0, float(current_day) - state.last_reviewed_day)
    r_now = retention_probability(elapsed, state.stability_days) if state.repetitions > 0 else 0.5

    # Map score in [0, 1] to SM-2 quality in [0, 5]
    quality = 5.0 * s
    new_ease = state.ease_factor + (0.1 - (5.0 - quality) * (0.08 + (5.0 - quality) * 0.02))
    new_ease = max(1.3, min(3.0, new_ease))

    if s >= 0.6:
        reps = state.repetitions + 1
        lapses = state.lapses
        if reps == 1:
            new_stab = 1.5 * (0.8 + 0.4 * conf)
        elif reps == 2:
            new_stab = 4.0 * (0.85 + 0.3 * conf)
        else:
            # Spacing bonus: reviewing near the forgetting threshold boosts stability more
            spacing_bonus = 1.0 + 0.5 * (1.0 - r_now)
            new_stab = state.stability_days * new_ease * spacing_bonus * (0.85 + 0.25 * conf)
        new_stab = min(3650.0, max(0.5, new_stab))
    else:
        reps = 0
        lapses = state.lapses + 1
        # Overconfident miss penalizes stability harder
        penalty = 0.25 if conf >= 0.8 else 0.45
        new_stab = max(0.25, state.stability_days * penalty)

    return MasteryState(
        concept_id=state.concept_id,
        stability_days=round(new_stab, 4),
        ease_factor=round(new_ease, 4),
        repetitions=reps,
        lapses=lapses,
        last_score=round(s, 4),
        last_reviewed_day=float(current_day),
    )
