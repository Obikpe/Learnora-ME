import unittest
from decimal import Decimal

from services.capstone_scoring import (
    RubricValidationError,
    ai_assessment_disposition,
    evaluation_disposition,
    score_criterion_results,
    validate_rubric,
)


RUBRIC = [
    {"criterion_key": "quality", "title": "Data quality", "description": "Clean and validate the data.", "weight": 40},
    {"criterion_key": "analysis", "title": "Analysis", "description": "Use appropriate analytical methods.", "weight": 35},
    {"criterion_key": "communication", "title": "Communication", "description": "Explain findings clearly.", "weight": 25},
]

RESULTS = [
    {"criterion_key": "quality", "score": 80, "evidence": ["cleaning_log.csv"]},
    {"criterion_key": "analysis", "score": 70, "evidence": ["analysis.ipynb"]},
    {"criterion_key": "communication", "score": 90, "evidence": ["report.pdf"]},
]


class CapstoneScoringTests(unittest.TestCase):
    def test_rubric_requires_weights_to_total_one_hundred(self):
        self.assertEqual(sum(item["weight"] for item in validate_rubric(RUBRIC)), Decimal("100"))
        with self.assertRaisesRegex(RubricValidationError, "total 100"):
            validate_rubric([{**RUBRIC[0], "weight": 39}, RUBRIC[1], RUBRIC[2]])

    def test_rubric_rejects_duplicate_keys(self):
        with self.assertRaisesRegex(RubricValidationError, "Duplicate"):
            validate_rubric([RUBRIC[0], {**RUBRIC[1], "criterion_key": "quality"}, RUBRIC[2]])

    def test_weighted_score_is_calculated_from_each_criterion(self):
        result = score_criterion_results(RUBRIC, RESULTS, passing_score=70)
        self.assertEqual(result["score"], 79.0)
        self.assertTrue(result["passed"])
        self.assertEqual(result["criterion_results"][0]["weighted_points"], 32.0)

    def test_missing_criterion_evidence_cannot_pass(self):
        invalid = [{**RESULTS[0], "evidence": []}, *RESULTS[1:]]
        with self.assertRaisesRegex(RubricValidationError, "evidence"):
            score_criterion_results(RUBRIC, invalid)

    def test_unknown_or_missing_criterion_is_rejected(self):
        with self.assertRaisesRegex(RubricValidationError, "Unknown"):
            score_criterion_results(RUBRIC, [{**RESULTS[0], "criterion_key": "other"}, *RESULTS[1:]])
        with self.assertRaisesRegex(RubricValidationError, "Missing"):
            score_criterion_results(RUBRIC, RESULTS[:2])

    def test_ai_assessment_always_requires_staff_verification(self):
        cases = [
            ({"score": 95, "passing_score": 70, "confidence": 0.99}, "passed"),
            ({"score": 35, "passing_score": 70, "confidence": 0.99}, "failed"),
            ({"score": 99, "passing_score": 70, "confidence": 0.2}, "needs_review"),
        ]
        for kwargs, preliminary in cases:
            with self.subTest(kwargs=kwargs):
                result = ai_assessment_disposition(**kwargs)
                self.assertEqual(result["status"], "needs_review")
                self.assertEqual(result["preliminary_disposition"], preliminary)

    def test_evaluation_disposition_never_treats_uncertainty_as_failure(self):
        cases = [
            ({"score": 92, "passing_score": 70, "confidence": 0.9}, "passed"),
            ({"score": 60, "passing_score": 70, "confidence": 0.9}, "failed"),
            ({"score": 99, "passing_score": 70, "confidence": 0.4}, "needs_review"),
            ({"score": 99, "passing_score": 70, "confidence": None}, "needs_review"),
            ({"score": 99, "passing_score": 70, "confidence": 0.99, "technical_error": True}, "error"),
            ({"score": 99, "passing_score": 70, "confidence": 0.99, "disputed": True}, "needs_review"),
        ]
        for kwargs, expected in cases:
            with self.subTest(kwargs=kwargs):
                self.assertEqual(evaluation_disposition(**kwargs), expected)


if __name__ == "__main__":
    unittest.main()
