"""Security tests for internal staff password activation and session rotation."""
import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")
os.environ.setdefault("JWT_SECRET", "unit-test-jwt-secret-at-least-32-characters")

from fastapi import HTTPException
from starlette.responses import Response
from routers import internal_auth


class Query:
    def __init__(self, table):
        self.table_name = table
        self.operation = "select"
        self.values = None

    def select(self, *_args, **_kwargs):
        self.operation = "select"
        return self

    def update(self, values):
        self.operation = "update"
        self.values = values
        return self

    def eq(self, *_args, **_kwargs):
        return self

    def limit(self, *_args, **_kwargs):
        return self

    def execute(self):
        if self.table_name == "users" and self.operation == "select":
            return SimpleNamespace(data=[{"id": "user-1", "password_hash": "old-hash"}])
        if self.table_name == "users" and self.operation == "update":
            return SimpleNamespace(data=[{"id": "user-1"}])
        if self.table_name == "learnora_staff_accounts" and self.operation == "update":
            return SimpleNamespace(data=[{"id": "staff-1", "status": "active"}])
        raise AssertionError(f"Unexpected query: {self.table_name} {self.operation}")


class FakeDatabase:
    def __init__(self):
        self.queries = []

    def table(self, name):
        query = Query(name)
        self.queries.append(query)
        return query


class InternalStaffPasswordChangeTests(unittest.TestCase):
    def setUp(self):
        self.staff = SimpleNamespace(
            staff_id="staff-1",
            user_id="user-1",
            email="new-staff@example.test",
            status="pending_activation",
        )
        self.payload = internal_auth.ChangePasswordRequest(
            current_password="Initial-Password-123!",
            new_password="A-Long-Unique-Password-987!",
            confirm_password="A-Long-Unique-Password-987!",
        )

    def test_wrong_current_password_does_not_update_or_activate_account(self):
        database = FakeDatabase()
        with patch.object(internal_auth, "supabase", database), patch.object(
            internal_auth.auth, "check_password_rules"
        ), patch.object(internal_auth, "verify_password", return_value=(False, False)), patch.object(
            internal_auth.auth, "log_security_event"
        ) as security_log:
            with self.assertRaises(HTTPException) as raised:
                internal_auth.internal_change_password(self.payload, None, Response(), self.staff)

        self.assertEqual(raised.exception.status_code, 401)
        self.assertEqual(len(database.queries), 1)
        self.assertEqual(database.queries[0].operation, "select")
        security_log.assert_called_once()

    def test_successful_first_password_change_activates_staff_and_rotates_cookie(self):
        database = FakeDatabase()
        refreshed = SimpleNamespace(model_dump=lambda: {"status": "active", "staff_id": "staff-1"})
        with patch.object(internal_auth, "supabase", database), patch.object(
            internal_auth.auth, "check_password_rules"
        ), patch.object(internal_auth, "verify_password", return_value=(True, False)), patch.object(
            internal_auth, "hash_password", return_value="new-hash"
        ), patch.object(internal_auth.auth, "log_audit_event"), patch.object(
            internal_auth.auth, "log_security_event"
        ), patch.object(internal_auth, "_load_staff_context", return_value=refreshed), patch.object(
            internal_auth.jwt, "encode", return_value="rotated-token"
        ) as encode, patch.object(
            internal_auth, "deliver_auth_token", return_value={"success": True}
        ) as deliver:
            result = internal_auth.internal_change_password(self.payload, None, Response(), self.staff)

        self.assertEqual(result, {"success": True})
        self.assertEqual([query.table_name for query in database.queries], ["users", "users", "learnora_staff_accounts"])
        self.assertEqual(database.queries[1].values["password_hash"], "new-hash")
        self.assertIn("password_changed_at", database.queries[1].values)
        self.assertEqual(database.queries[2].values["status"], "active")
        self.assertIn("joined_at", database.queries[2].values)
        token_payload = encode.call_args.args[0]
        self.assertNotIn("password_change_required", token_payload)
        self.assertEqual(deliver.call_args.kwargs["cookie_name"], internal_auth.TEAM_COOKIE_NAME)
        self.assertEqual(deliver.call_args.kwargs["cookie_max_age"], internal_auth.INTERNAL_TOKEN_TTL)
        self.assertEqual(
            token_payload["exp"] - token_payload["iat"],
            internal_auth.INTERNAL_TOKEN_TTL,
        )


if __name__ == "__main__":
    unittest.main()
