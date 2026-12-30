import os
import unittest
from unittest.mock import patch

from services.capstone_ai_assessment import annotate_artifact_evidence, can_send_file_evidence_to_ai, collect_artifact_review_notes, validate_ai_assessment
from services.capstone_scoring import RubricValidationError


RUBRIC = [
    {
        "criterion_key": "analysis",
        "title": "Analysis",
        "description": "Analyse the dataset and explain findings.",
        "weight": 60,
    },
    {
        "criterion_key": "communication",
        "title": "Communication",
        "description": "Communicate findings clearly.",
        "weight": 40,
    },
]
EVIDENCE = "Verified file: analysis.py\nfunction calculate_total(values):\n    return sum(values)\nThe report explains the sales trend."


def assessment():
    return {
        "confidence": 0.82,
        "criterion_results": [
            {"criterion_key": "analysis", "score": 75, "evidence": ["function calculate_total(values):"]},
            {"criterion_key": "communication", "score": 80, "evidence": ["The report explains the sales trend."]},
        ],
        "feedback": "The submission shows a useful analysis structure; explain the findings more fully.",
        "limitations": ["The code was not executed."],
    }


class CapstoneAIAssessmentTests(unittest.TestCase):
    def test_file_evidence_is_blocked_until_isolated_inspector_is_ready(self):
        with patch.dict(os.environ, {"CAPSTONE_INSPECTION_ENABLED": "false", "CAPSTONE_INSPECTOR_TOKEN": "x" * 48}, clear=False):
            self.assertFalse(can_send_file_evidence_to_ai())
        with patch.dict(os.environ, {"CAPSTONE_INSPECTION_ENABLED": "true", "CAPSTONE_INSPECTOR_TOKEN": "short"}, clear=False):
            self.assertFalse(can_send_file_evidence_to_ai())
        with patch.dict(os.environ, {"CAPSTONE_INSPECTION_ENABLED": "true", "CAPSTONE_INSPECTOR_TOKEN": "x" * 48}, clear=False):
            self.assertTrue(can_send_file_evidence_to_ai())

    def test_static_code_scope_does_not_claim_runtime_correctness(self):
        report = annotate_artifact_evidence({
            "specialist": "python_static_code_v1",
            "evidence": {"function_names": ["calculate_total"]},
        })
        self.assertIn("source text", report["assessment_scope"]["can_support"])
        self.assertIn("runtime correctness", report["assessment_scope"]["cannot_establish"])
        self.assertIn("execution-dependent requirements", report["assessment_scope"]["staff_verification"][0])

    def test_mixed_project_scopes_each_nested_artefact_independently(self):
        report = annotate_artifact_evidence({
            "specialist": "mixed_project_static_v1",
            "evidence": {
                "artifacts": [
                    {"path": "analysis.py", "specialist": "python_static_code_v1", "evidence": {}},
                    {"path": "slides.pptx", "specialist": "presentation_document_static_v1", "evidence": {}},
                ]
            },
        })
        nested = report["evidence"]["artifacts"]
        self.assertEqual(nested[0]["assessment_scope"]["level"], "static_source_analysis")
        self.assertEqual(nested[1]["assessment_scope"]["level"], "extracted_presentation_text")
        self.assertTrue(any("visual hierarchy" in item for item in nested[1]["assessment_scope"]["cannot_establish"]))

    def test_unknown_specialist_gets_conservative_scope(self):
        report = annotate_artifact_evidence({"specialist": "future_adapter_v1", "evidence": {}})
        self.assertEqual(report["assessment_scope"]["level"], "unclassified_static_evidence")
        self.assertTrue(report["assessment_scope"]["staff_verification"])

    def test_staff_notes_preserve_nested_file_limits_and_verification_needs(self):
        reports = [annotate_artifact_evidence({
            "file_name": "project.zip",
            "specialist": "mixed_project_static_v1",
            "limitations": ["Only recognised files were inspected."],
            "evidence": {"artifacts": [
                {"path": "analysis.py", "specialist": "python_static_code_v1", "limitations": ["Source was not executed."], "evidence": {}},
                {"path": "slides.pptx", "specialist": "presentation_document_static_v1", "limitations": ["Visual review is required."], "evidence": {}},
            ]},
        })]
        notes = collect_artifact_review_notes(reports)
        self.assertTrue(any("project.zip" in note and "Only recognised files" in note for note in notes))
        self.assertTrue(any("analysis.py" in note and "not executed" in note for note in notes))
        self.assertTrue(any("slides.pptx" in note and "visual hierarchy" in note for note in notes))
        self.assertLessEqual(len(notes), 60)
        self.assertTrue(all(len(note) <= 1000 for note in notes))

    def test_valid_assessment_is_scored_deterministically(self):
        result = validate_ai_assessment(
            assessment=assessment(),
            rubric_criteria=RUBRIC,
            evidence_text=EVIDENCE,
            passing_score=70,
        )
        self.assertEqual(result["scored"]["score"], 77.0)
        self.assertEqual(result["confidence"], 0.82)
        self.assertEqual(len(result["scored"]["criterion_results"]), 2)

    def test_rejects_quote_not_present_in_submission_evidence(self):
        value = assessment()
        value["criterion_results"][0]["evidence"] = ["The code passed all tests."]
        with self.assertRaisesRegex(RubricValidationError, "cannot be verified"):
            validate_ai_assessment(assessment=value, rubric_criteria=RUBRIC, evidence_text=EVIDENCE)

    def test_rejects_missing_rubric_criterion(self):
        value = assessment()
        value["criterion_results"].pop()
        with self.assertRaisesRegex(RubricValidationError, "does not match the rubric"):
            validate_ai_assessment(assessment=value, rubric_criteria=RUBRIC, evidence_text=EVIDENCE)

    def test_rejects_duplicate_criterion(self):
        value = assessment()
        value["criterion_results"][1]["criterion_key"] = "analysis"
        with self.assertRaisesRegex(RubricValidationError, "duplicate"):
            validate_ai_assessment(assessment=value, rubric_criteria=RUBRIC, evidence_text=EVIDENCE)

    def test_rejects_out_of_range_or_boolean_confidence(self):
        for confidence in (-0.1, 1.1, True, float("nan")):
            with self.subTest(confidence=confidence):
                value = assessment()
                value["confidence"] = confidence
                with self.assertRaises(RubricValidationError):
                    validate_ai_assessment(assessment=value, rubric_criteria=RUBRIC, evidence_text=EVIDENCE)

    def test_rejects_missing_limitations_array(self):
        value = assessment()
        value["limitations"] = "not verified"
        with self.assertRaisesRegex(RubricValidationError, "limitations"):
            validate_ai_assessment(assessment=value, rubric_criteria=RUBRIC, evidence_text=EVIDENCE)

    def test_rejects_empty_feedback(self):
        value = assessment()
        value["feedback"] = "  "
        with self.assertRaisesRegex(RubricValidationError, "feedback"):
            validate_ai_assessment(assessment=value, rubric_criteria=RUBRIC, evidence_text=EVIDENCE)


if __name__ == "__main__":
    unittest.main()
