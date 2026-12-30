"""Course certificate issuance is gated by verified completion and idempotent."""
import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")

from fastapi import HTTPException
from routers import credentials


class Query:
    def __init__(self, table, fixtures):
        self.table = table
        self.fixtures = fixtures
        self.filters = []
        self.payload = None

    def select(self, *_args, **_kwargs): return self
    def eq(self, key, value): self.filters.append((key, value)); return self
    def limit(self, _value): return self
    def order(self, *_args, **_kwargs): return self
    def insert(self, payload): self.payload = payload; return self

    def execute(self):
        if self.payload is not None:
            row = {**self.payload, "id": "certificate-created", "issued_at": "2026-12-30T12:00:00+00:00"}
            self.fixtures.setdefault(self.table, []).append(row)
            return SimpleNamespace(data=[row])
        rows = list(self.fixtures.get(self.table, []))
        for key, value in self.filters:
            rows = [row for row in rows if str(row.get(key)) == str(value)]
        return SimpleNamespace(data=rows)


class FakeSupabase:
    def __init__(self, fixtures): self.fixtures = fixtures
    def table(self, name): return Query(name, self.fixtures)


class CourseCertificateGateTests(unittest.TestCase):
    def setUp(self):
        self.fixtures = {
            "learnora_courses": [{
                "id": "course-1", "title": "Data Analytics Foundations",
                "slug": "data-analytics-foundations", "status": "published",
                "ownership": "learnora", "organisation_id": None,
            }],
            "certificates": [],
        }
        self.user = SimpleNamespace(
            id="learner-1", name="Test Learner", account_type="individual",
        )

    def issue(self, completed):
        with patch.object(credentials, "supabase", FakeSupabase(self.fixtures)), patch.object(
            credentials, "_course_summary", return_value={"completed": completed}
        ):
            return credentials.issue_course_certificate("course-1", self.user)

    def test_pending_capstone_or_exam_blocks_certificate(self):
        with self.assertRaises(HTTPException) as raised:
            self.issue(False)
        self.assertEqual(raised.exception.status_code, 409)
        self.assertEqual(self.fixtures["certificates"], [])

    def test_verified_completion_issues_one_course_certificate(self):
        result = self.issue(True)
        self.assertTrue(result["success"])
        self.assertFalse(result["already_issued"])
        self.assertEqual(result["certificate"]["course_id"], "course-1")
        self.assertEqual(len(self.fixtures["certificates"]), 1)

    def test_retries_return_existing_certificate_instead_of_duplicating(self):
        first = self.issue(True)
        second = self.issue(True)
        self.assertFalse(first["already_issued"])
        self.assertTrue(second["already_issued"])
        self.assertEqual(len(self.fixtures["certificates"]), 1)


if __name__ == "__main__":
    unittest.main()
