"""Tests for the internal, privacy-minimised activity feed."""
import inspect
import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")
os.environ.setdefault("JWT_SECRET", "unit-test-jwt-secret-at-least-32-characters")

from routers import internal_operations


class ActivityQuery:
    def __init__(self):
        self.selected = ""
        self.window = None

    def select(self, fields):
        self.selected = fields
        return self

    def order(self, *_args, **_kwargs):
        return self

    def range(self, start, end):
        self.window = (start, end)
        return self

    def execute(self):
        return SimpleNamespace(data=[{
            "id": "event-1",
            "actor_staff_id": "staff-1",
            "action": "internal_staff_created",
            "resource_type": "staff",
            "resource_id": "staff-2",
            "organisation_id": None,
            "success": True,
            "created_at": "2026-12-07T10:00:00+00:00",
        }])


class ActivityDatabase:
    def __init__(self):
        self.query = ActivityQuery()

    def table(self, name):
        if name != "learnora_audit_events":
            raise AssertionError("Unexpected table")
        return self.query


class InternalActivityFeedTests(unittest.TestCase):
    def test_analytics_reporting_window_rejects_out_of_range_values(self):
        staff = SimpleNamespace(staff_id="staff-1", user_id="user-1", email="staff@example.test")
        with self.assertRaises(internal_operations.HTTPException) as raised:
            internal_operations.analytics_overview(window_days=366, staff=staff)
        self.assertEqual(raised.exception.status_code, 422)

    def test_activity_feed_returns_a_bounded_page_without_network_or_raw_metadata(self):
        database = ActivityDatabase()
        staff = SimpleNamespace(staff_id="staff-1", user_id="user-1", email="staff@example.test")
        with patch.object(internal_operations, "supabase", database):
            result = internal_operations.internal_activity_feed(limit=25, offset=50, staff=staff)

        self.assertEqual(database.query.window, (50, 74))
        self.assertNotIn("ip_address", database.query.selected)
        self.assertNotIn("user_agent", database.query.selected)
        self.assertNotIn("metadata", database.query.selected)
        self.assertEqual(result["events"][0]["action"], "internal_staff_created")
        self.assertEqual(result["pagination"], {"limit": 25, "offset": 50, "has_more": False})

    def test_activity_feed_requires_platform_activity_permission(self):
        source = inspect.getsource(internal_operations.internal_activity_feed)
        self.assertIn('_staff("platform.activity")', source)


if __name__ == "__main__":
    unittest.main()
