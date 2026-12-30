"""Strict validation for evidence-grounded AI capstone assessments.

The model proposes criterion scores. This module verifies that the response
covers the rubric and cites only text present in the inspected submission
evidence before the deterministic scorer calculates the weighted result.
"""
from __future__ import annotations

import math
from typing import Any

from services.capstone_scoring import RubricValidationError, score_criterion_results


def validate_ai_assessment(
    *,
    assessment: Any,
    rubric_criteria: list[dict[str, Any]],
    evidence_text: str,
    passing_score: Any = 70,
) -> dict[str, Any]:
    """Validate model output and return a deterministic weighted score.

    Invalid or ungrounded output raises RubricValidationError. Callers should
    route that submission to technical/staff review, never mark it failed.
    """
    if not isinstance(assessment, dict):
        raise RubricValidationError("AI assessment must be a JSON object.")
    confidence = assessment.get("confidence")
    if isinstance(confidence, bool) or not isinstance(confidence, (int, float)):
        raise RubricValidationError("AI assessment confidence must be a number.")
    if not math.isfinite(float(confidence)) or not 0 <= float(confidence) <= 1:
        raise RubricValidationError("AI assessment confidence must be between 0 and 1.")

    feedback = assessment.get("feedback")
    if not isinstance(feedback, str) or not feedback.strip() or len(feedback) > 20000:
        raise RubricValidationError("AI assessment feedback is missing or exceeds its limit.")

    limitations = assessment.get("limitations")
    if (
        not isinstance(limitations, list)
        or len(limitations) > 30
        or any(not isinstance(item, str) or not item.strip() or len(item) > 1000 for item in limitations)
    ):
        raise RubricValidationError("AI assessment limitations must be a list of concise strings.")

    criterion_results = assessment.get("criterion_results")
    if not isinstance(criterion_results, list):
        raise RubricValidationError("AI assessment criterion_results must be an array.")

    expected_keys = {str(item.get("criterion_key") or "") for item in rubric_criteria}
    received_keys: list[str] = []
    for index, result in enumerate(criterion_results):
        if not isinstance(result, dict):
            raise RubricValidationError(f"AI criterion result {index + 1} must be an object.")
        key = str(result.get("criterion_key") or "").strip()
        received_keys.append(key)
        quotes = result.get("evidence")
        if not isinstance(quotes, list) or not 1 <= len(quotes) <= 8:
            raise RubricValidationError(f"{key or 'A criterion'} must cite between 1 and 8 evidence quotations.")
        for quote in quotes:
            if (
                not isinstance(quote, str)
                or not quote.strip()
                or len(quote) > 1000
                or quote.strip() not in evidence_text
            ):
                raise RubricValidationError(
                    f"{key or 'A criterion'} contains evidence that cannot be verified in the submission."
                )

    if len(received_keys) != len(set(received_keys)):
        raise RubricValidationError("AI assessment contains duplicate rubric criteria.")
    if set(received_keys) != expected_keys:
        missing = sorted(expected_keys - set(received_keys))
        unknown = sorted(set(received_keys) - expected_keys)
        details = []
        if missing:
            details.append("missing: " + ", ".join(missing))
        if unknown:
            details.append("unknown: " + ", ".join(unknown))
        raise RubricValidationError("AI assessment does not match the rubric (" + "; ".join(details) + ").")

    scored = score_criterion_results(rubric_criteria, criterion_results, passing_score)
    return {
        "confidence": float(confidence),
        "feedback": feedback.strip(),
        "limitations": [item.strip() for item in limitations],
        "scored": scored,
    }
