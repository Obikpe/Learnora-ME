"""Course capstone outcome is an authoritative course-completion gate."""
import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")

from routers import progress


class Query:
    def __init__(self, table, fixtures):
        self.table = table
        self.fixtures = fixtures
        self.filters = []
        self.ordering = None

    def select(self, *_args, **_kwargs): return self
    def eq(self, key, value): self.filters.append(("eq", key, value)); return self
    def limit(self, _value): return self
    def order(self, key, desc=False): self.ordering = (key, desc); return self

    def execute(self):
        rows = list(self.fixtures.get(self.table, []))
        for _, key, value in self.filters:
            rows = [row for row in rows if row.get(key) == value]
        if self.ordering:
            key, desc = self.ordering
            rows.sort(key=lambda row: row.get(key) or "", reverse=desc)
        return SimpleNamespace(data=rows)


class FakeSupabase:
    def __init__(self, fixtures): self.fixtures = fixtures
    def table(self, name): return Query(name, self.fixtures)


class CourseCapstoneCompletionTests(unittest.TestCase):
    def setUp(self):
        self.fixtures = {
            "learnora_courses": [{"id": "course-1", "capstone_required": True}],
            "course_capstones": [{"id": "capstone-1", "course_id": "course-1"}],
            "course_capstone_versions": [{"id": "version-1", "title": "Final project", "version": 1, "passing_score": 70, "is_published": True, "capstone_id": "capstone-1"}],
            "course_capstone_submissions": [{"id": "submission-1", "status": "passed", "submission_number": 1, "user_id": "learner-1", "capstone_id": "capstone-1", "capstone_version_id": "version-1"}],
            "course_capstone_evaluations": [{"submission_id": "submission-1", "status": "final", "score": 82, "passed": True, "feedback": "Good work."}],
        }

    def summary(self):
        with patch.object(progress, "supabase", FakeSupabase(self.fixtures)):
            return progress._course_capstone_summary("learner-1", "course-1")

    def test_legacy_course_without_required_capstone_does_not_block(self):
        self.fixtures["learnora_courses"][0]["capstone_required"] = False
        self.assertTrue(self.summary()["passed"])
        self.assertEqual(self.summary()["status"], "not_required")

    def test_missing_published_capstone_blocks_completion(self):
        self.fixtures["course_capstone_versions"] = []
        result = self.summary()
        self.assertFalse(result["passed"])
        self.assertEqual(result["status"], "not_configured")

    def test_no_submission_blocks_completion(self):
        self.fixtures["course_capstone_submissions"] = []
        result = self.summary()
        self.assertFalse(result["passed"])
        self.assertEqual(result["status"], "not_submitted")

    def test_status_flag_without_final_evaluation_never_passes(self):
        self.fixtures["course_capstone_evaluations"] = []
        result = self.summary()
        self.assertFalse(result["passed"])
        self.assertEqual(result["status"], "processing")

    def test_pass_requires_final_score_threshold_and_matching_status(self):
        result = self.summary()
        self.assertTrue(result["passed"])
        self.assertEqual(result["status"], "passed")

    def test_score_below_threshold_with_failed_state_cannot_pass(self):
        self.fixtures["course_capstone_submissions"][0]["status"] = "failed"
        self.fixtures["course_capstone_evaluations"][0].update({"score": 69, "passed": False})
        result = self.summary()
        self.assertFalse(result["passed"])
        self.assertEqual(result["status"], "failed")

    def test_mismatched_final_evaluation_and_submission_state_requires_review(self):
        self.fixtures["course_capstone_submissions"][0]["status"] = "needs_review"
        result = self.summary()
        self.assertFalse(result["passed"])
        self.assertEqual(result["status"], "needs_review")


if __name__ == "__main__":
    unittest.main()
