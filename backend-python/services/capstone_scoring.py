"""Deterministic capstone rubric validation and scoring primitives.

This module deliberately contains no model calls and no database writes. It is
safe to use in local tests and forms the validation boundary for future
rule-based/AI/human evaluator adapters.
"""
from __future__ import annotations

from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any, Iterable


class RubricValidationError(ValueError):
    """Raised when a rubric or evaluator result is structurally invalid."""


def _decimal(value: Any, field: str) -> Decimal:
    try:
        number = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        raise RubricValidationError(f"{field} must be a valid number.") from None
    if not number.is_finite():
        raise RubricValidationError(f"{field} must be finite.")
    return number


def validate_rubric(criteria: Iterable[dict[str, Any]]) -> list[dict[str, Any]]:
    """Validate a rubric and require criterion weights to total exactly 100%.

    Each criterion requires a stable key, title, non-empty description and a
    positive weight. The 0.01 tolerance only absorbs decimal representation
    noise; it does not permit materially incomplete or overweight rubrics.
    """
    rows = list(criteria)
    if not rows:
        raise RubricValidationError("A capstone rubric must contain at least one criterion.")

    seen: set[str] = set()
    total = Decimal("0")
    validated: list[dict[str, Any]] = []
    for index, item in enumerate(rows):
        if not isinstance(item, dict):
            raise RubricValidationError(f"Criterion {index + 1} must be an object.")
        key = str(item.get("criterion_key") or "").strip()
        title = str(item.get("title") or "").strip()
        description = str(item.get("description") or "").strip()
        if not key or len(key) > 80:
            raise RubricValidationError(f"Criterion {index + 1} needs a valid criterion_key.")
        if key in seen:
            raise RubricValidationError(f"Duplicate rubric criterion key: {key}.")
        if not title or len(title) > 160:
            raise RubricValidationError(f"Criterion {key} needs a valid title.")
        if not description:
            raise RubricValidationError(f"Criterion {key} needs a description.")
        weight = _decimal(item.get("weight"), f"{key}.weight")
        if weight <= 0 or weight > 100:
            raise RubricValidationError(f"Criterion {key} weight must be greater than 0 and at most 100.")
        seen.add(key)
        total += weight
        validated.append({**item, "criterion_key": key, "title": title, "description": description, "weight": weight})

    if abs(total - Decimal("100")) > Decimal("0.01"):
        raise RubricValidationError(f"Rubric weights must total 100; received {total}.")
    return validated


def score_criterion_results(
    rubric_criteria: Iterable[dict[str, Any]],
    criterion_results: Iterable[dict[str, Any]],
    passing_score: Any = 70,
) -> dict[str, Any]:
    """Calculate a weighted score; reject missing, duplicate or unknown criteria.

    A criterion score is always a percentage from 0 to 100. Weighted points
    are score * weight / 100. A result cannot pass merely because an evaluator
    returned a top-level score: every rubric criterion must have evidence and
    a valid criterion score.
    """
    rubric = validate_rubric(rubric_criteria)
    results = list(criterion_results)
    expected = {item["criterion_key"]: item for item in rubric}
    received: dict[str, dict[str, Any]] = {}

    for index, result in enumerate(results):
        if not isinstance(result, dict):
            raise RubricValidationError(f"Criterion result {index + 1} must be an object.")
        key = str(result.get("criterion_key") or "").strip()
        if key not in expected:
            raise RubricValidationError(f"Unknown criterion result: {key or '(missing key)'}.")
        if key in received:
            raise RubricValidationError(f"Duplicate criterion result: {key}.")
        score = _decimal(result.get("score"), f"{key}.score")
        if score < 0 or score > 100:
            raise RubricValidationError(f"{key}.score must be between 0 and 100.")
        evidence = result.get("evidence")
        if not isinstance(evidence, list) or not evidence:
            raise RubricValidationError(f"{key} must include at least one evidence item.")
        received[key] = {**result, "score": score, "evidence": evidence}

    missing = sorted(set(expected) - set(received))
    if missing:
        raise RubricValidationError("Missing criterion results: " + ", ".join(missing) + ".")

    weighted = sum(
        (received[key]["score"] * expected[key]["weight"] / Decimal("100") for key in expected),
        Decimal("0"),
    )
    threshold = _decimal(passing_score, "passing_score")
    if threshold < 0 or threshold > 100:
        raise RubricValidationError("passing_score must be between 0 and 100.")

    final_score = weighted.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    ordered_results = [
        {
            **received[item["criterion_key"]],
            "score": float(received[item["criterion_key"]]["score"]),
            "weight": float(item["weight"]),
            "weighted_points": float(
                (received[item["criterion_key"]]["score"] * item["weight"] / Decimal("100"))
                .quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            ),
        }
        for item in rubric
    ]
    return {
        "score": float(final_score),
        "passing_score": float(threshold),
        "passed": final_score >= threshold,
        "criterion_results": ordered_results,
    }


def evaluation_disposition(
    *,
    score: Any,
    passing_score: Any,
    confidence: Any | None,
    technical_error: bool = False,
    disputed: bool = False,
    minimum_confidence: Any = 0.75,
) -> str:
    """Return a workflow state without converting uncertainty into learner failure."""
    if technical_error:
        return "error"
    if disputed:
        return "needs_review"
    if confidence is None:
        return "needs_review"
    confidence_value = _decimal(confidence, "confidence")
    if confidence_value < 0 or confidence_value > 1:
        raise RubricValidationError("confidence must be between 0 and 1.")
    minimum = _decimal(minimum_confidence, "minimum_confidence")
    if minimum < 0 or minimum > 1:
        raise RubricValidationError("minimum_confidence must be between 0 and 1.")
    if confidence_value < minimum:
        return "needs_review"
    score_value = _decimal(score, "score")
    threshold = _decimal(passing_score, "passing_score")
    if score_value < 0 or score_value > 100 or threshold < 0 or threshold > 100:
        raise RubricValidationError("Scores and passing_score must be between 0 and 100.")
    return "passed" if score_value >= threshold else "failed"

def ai_assessment_disposition(
    *,
    score: Any,
    passing_score: Any,
    confidence: Any | None,
    technical_error: bool = False,
    disputed: bool = False,
    minimum_confidence: Any = 0.75,
) -> dict[str, str]:
    """Keep AI scoring advisory; only staff may issue a final learner outcome."""
    preliminary = evaluation_disposition(
        score=score,
        passing_score=passing_score,
        confidence=confidence,
        technical_error=technical_error,
        disputed=disputed,
        minimum_confidence=minimum_confidence,
    )
    return {"status": "needs_review", "preliminary_disposition": preliminary}
