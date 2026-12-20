"""Tests for staff notification inbox isolation and lifecycle."""
import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")
os.environ.setdefault("JWT_SECRET", "unit-test-jwt-secret-at-least-32-characters")

from fastapi import HTTPException
from routers import internal_notifications, internal_operations, account_moderation


class Query:
    def __init__(self, table, database):
        self.table_name = table
        self.database = database
        self.filters = []
        self.operation = "select"
        self.values = None

    def select(self, *_args, **_kwargs):
        self.operation = "select"
        return self

    def insert(self, values):
        self.operation = "insert"
        self.values = values
        return self

    def eq(self, key, value):
        self.filters.append((key, value))
        return self

    def is_(self, key, value):
        self.filters.append((key, value))
        return self

    def order(self, *_args, **_kwargs):
        return self

    def limit(self, *_args, **_kwargs):
        return self

    def execute(self):
        self.database.queries.append(self)
        if self.operation == "insert":
            return SimpleNamespace(data=[{"id": "notification-1", **self.values}])
        return SimpleNamespace(data=self.database.rows)


class FakeDatabase:
    def __init__(self, rows=None):
        self.rows = rows or []
        self.queries = []

    def table(self, name):
        return Query(name, self)


class InternalStaffNotificationTests(unittest.TestCase):
    def test_pending_staff_cannot_read_notifications(self):
        pending = SimpleNamespace(status="pending_activation")
        with self.assertRaises(HTTPException) as raised:
            internal_notifications._active_staff(pending)
        self.assertEqual(raised.exception.status_code, 403)

    def test_staff_notification_is_bound_to_user_not_organisation(self):
        database = FakeDatabase()
        with patch.object(internal_notifications, "supabase", database):
            created = internal_notifications.create_staff_notification(
                "user-7",
                "staff_role_assigned",
                "Staff access updated",
                "A role was assigned.",
                data={"role_slug": "support"},
            )
        self.assertTrue(created)
        query = database.queries[0]
        self.assertEqual(query.table_name, "learnora_notifications")
        self.assertEqual(query.values["user_id"], "user-7")
        self.assertIsNone(query.values["organisation_id"])
        self.assertEqual(query.values["notification_type"], "staff_role_assigned")

    def test_permission_scoped_delivery_targets_only_active_authorised_staff(self):
        source = __import__("inspect").getsource(internal_notifications.notify_staff_with_permission)
        self.assertIn('eq("permission_key", permission_key)', source)
        self.assertIn('eq("permission_id", permission_rows[0]["id"])', source)
        self.assertIn('eq("status", "active")', source)
        self.assertIn('user.get("role") == "staff"', source)
        self.assertIn('exclude_user_id', source)

    def test_learner_appeals_notify_authorised_support_staff(self):
        source = __import__("inspect").getsource(account_moderation.submit_learner_appeal)
        self.assertIn('notify_staff_with_permission(', source)
        self.assertIn('"users.delete"', source)
        self.assertIn('action_url="/learners"', source)
        self.assertIn('"learner_account_appeal_submitted"', source)

    def test_staff_status_changes_notify_other_authorised_staff(self):
        source = __import__("inspect").getsource(__import__("routers.internal_staff", fromlist=["update_staff"]).update_staff)
        self.assertIn('notify_staff_with_permission(', source)
        self.assertIn('"staff.update"', source)
        self.assertIn('"staff_status_changed"', source)
        self.assertIn('exclude_user_id=staff.user_id', source)

    def test_inbox_queries_are_scoped_to_the_authenticated_staff_user(self):
        database = FakeDatabase([{"id": "n-1", "title": "Access changed", "read_at": None}])
        staff = SimpleNamespace(user_id="user-9", status="active")
        with patch.object(internal_notifications, "supabase", database):
            result = internal_notifications.list_my_staff_notifications(50, False, staff)
        self.assertEqual(result["notifications"][0]["id"], "n-1")
        self.assertEqual(result["unread_count"], 1)
        self.assertTrue(all(("user_id", "user-9") in query.filters for query in database.queries))


if __name__ == "__main__":
    unittest.main()
