"""Tests that contract handoff cannot bypass explicit human draft review."""
import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")
os.environ.setdefault("JWT_SECRET", "unit-test-jwt-secret-at-least-32-characters")

from fastapi import HTTPException
from routers import internal_operations


class Query:
    def __init__(self, database, table):
        self.database = database
        self.table = table
        self.operation = "select"
        self.values = None

    def select(self, *_args, **_kwargs):
        self.operation = "select"
        return self

    def update(self, values):
        self.operation = "update"
        self.values = values
        self.database.updates.append((self.table, values))
        return self

    def insert(self, values):
        self.operation = "insert"
        self.values = values
        self.database.inserts.append((self.table, values))
        if self.table == "learnora_audit_events":
            self.database.audit_events.append(values)
        return self

    def eq(self, *_args, **_kwargs):
        return self

    def order(self, *_args, **_kwargs):
        return self

    def limit(self, *_args, **_kwargs):
        return self

    def execute(self):
        if self.table == "learnora_contracts" and self.operation == "select":
            return SimpleNamespace(data=[self.database.contract])
        if self.table == "learnora_contract_versions" and self.operation == "select":
            return SimpleNamespace(data=[self.database.version])
        if self.table == "learnora_contract_versions" and self.operation == "update":
            return SimpleNamespace(data=[{**self.database.version, **self.values}])
        if self.table == "learnora_audit_events" and self.operation == "insert":
            return SimpleNamespace(data=[self.values])
        if self.table == "learnora_audit_events" and self.operation == "select":
            return SimpleNamespace(data=self.database.audit_events)
        raise AssertionError(f"Unexpected query: {self.table} {self.operation}")


class FakeDatabase:
    def __init__(self, review_status="draft", qa_status="pass"):
        self.contract = {"id": "contract-1", "status": "draft", "request_id": "request-1"}
        self.version = {
            "id": "version-1",
            "contract_id": "contract-1",
            "version_number": 2,
            "draft_content": "A complete draft contract for review.",
            "qa_result": {"status": qa_status},
            "review_status": review_status,
        }
        self.updates = []
        self.inserts = []
        self.audit_events = []

    def table(self, name):
        return Query(self, name)


class ContractReviewGateTests(unittest.TestCase):
    def setUp(self):
        self.staff = SimpleNamespace(
            staff_id="staff-1",
            user_id="user-1",
            email="reviewer@example.test",
            roles=["super_admin"],
        )

    def test_handoff_rejects_a_qa_passing_but_unreviewed_draft(self):
        database = FakeDatabase(review_status="draft", qa_status="pass")
        with patch.object(internal_operations, "supabase", database):
            with self.assertRaises(HTTPException) as raised:
                internal_operations.send_organisation_contract("org-1", self.staff)

        self.assertEqual(raised.exception.status_code, 409)
        self.assertIn("explicitly review", raised.exception.detail)
        self.assertEqual(database.updates, [])
        self.assertEqual(database.inserts, [])

    def test_legacy_approved_version_without_audit_event_cannot_be_handed_off(self):
        database = FakeDatabase(review_status="approved", qa_status="pass")
        with patch.object(internal_operations, "supabase", database):
            with self.assertRaises(HTTPException) as raised:
                internal_operations.send_organisation_contract("org-1", self.staff)

        self.assertEqual(raised.exception.status_code, 409)
        self.assertIn("audit event", raised.exception.detail)
        self.assertEqual(database.updates, [])

    def test_human_review_requires_qa_pass(self):
        database = FakeDatabase(review_status="draft", qa_status="fail")
        payload = internal_operations.ContractDraftReviewIn(review_note="Reviewed the current commercial and legal draft.")
        with patch.object(internal_operations, "supabase", database):
            with self.assertRaises(HTTPException) as raised:
                internal_operations.review_organisation_contract_draft("org-1", payload, self.staff)

        self.assertEqual(raised.exception.status_code, 409)
        self.assertEqual(database.updates, [])

    def test_successful_review_records_approval_and_audit_event(self):
        database = FakeDatabase(review_status="draft", qa_status="pass")
        payload = internal_operations.ContractDraftReviewIn(review_note="Reviewed the current commercial and legal draft.")
        with patch.object(internal_operations, "supabase", database):
            result = internal_operations.review_organisation_contract_draft("org-1", payload, self.staff)

        self.assertTrue(result["success"])
        self.assertEqual(result["review_status"], "approved")
        self.assertEqual(database.updates[0][1], {"review_status": "approved"})
        self.assertEqual(database.inserts[0][1]["action"], "organisation_contract_draft_reviewed")
        self.assertEqual(database.inserts[0][1]["metadata"]["review_note"], payload.review_note)


if __name__ == "__main__":
    unittest.main()
