"""Tests for the effective permissions returned to the Teams navigation."""
import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")
os.environ.setdefault("JWT_SECRET", "unit-test-jwt-secret-at-least-32-characters")

from routers import internal_auth


class Query:
    def __init__(self, rows):
        self.rows = rows
        self.filters = []
    def select(self, *_args, **_kwargs): return self
    def in_(self, key, values):
        self.filters.append((key, set(values))); return self
    def eq(self, key, value):
        self.filters.append((key, {value})); return self
    def execute(self):
        rows = list(self.rows)
        for key, values in self.filters:
            rows = [row for row in rows if row.get(key) in values]
        return SimpleNamespace(data=rows)


class FakeSupabase:
    def __init__(self):
        self.fixtures = {
            "learnora_staff_roles": [{"id": "role-a", "slug": "learning_curriculum", "status": "active"}],
            "learnora_staff_role_permissions": [
                {"role_id": "role-a", "learnora_permissions": {"permission_key": "content.generate"}},
                {"role_id": "role-a", "learnora_permissions": {"permission_key": "courses.view"}},
                {"learnora_permissions": {"permission_key": "content.generate"}},
            ],
        }
    def table(self, name):
        return Query(self.fixtures.get(name, []))


class StaffPermissionContextTests(unittest.TestCase):
    def test_session_profile_returns_deduplicated_effective_permissions(self):
        with patch.object(internal_auth, "supabase", FakeSupabase()):
            permissions = internal_auth._staff_permission_keys(["learning_curriculum"])
        self.assertEqual(permissions, ["content.generate", "courses.view"])

    def test_no_active_roles_returns_no_permissions(self):
        with patch.object(internal_auth, "supabase", FakeSupabase()):
            permissions = internal_auth._staff_permission_keys([])
        self.assertEqual(permissions, [])


if __name__ == "__main__":
    unittest.main()
