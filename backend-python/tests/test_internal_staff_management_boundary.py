"""Regression tests for the internal staff-management trust boundary."""
import inspect
import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")
os.environ.setdefault("JWT_SECRET", "unit-test-jwt-secret-at-least-32-characters")

from fastapi import HTTPException
from routers import internal_staff


class InternalStaffManagementBoundaryTests(unittest.TestCase):
    def test_staff_creation_uses_internal_staff_permission_not_public_admin_session(self):
        source = inspect.getsource(internal_staff.create_staff)
        self.assertIn('require_internal_permission("staff.create")', source)
        self.assertNotIn("require_platform_role", source)
        self.assertNotIn("PermissionContext", source)
        self.assertIn('"status":"pending_activation"', source)
        from routers import internal_auth
        login_source = inspect.getsource(internal_auth.internal_login)
        self.assertIn('"password_change_required": pending_activation', login_source)
        self.assertIn('payload.get("password_change_required") is True', inspect.getsource(internal_auth.get_current_staff))

    def test_staff_member_cannot_deactivate_own_account(self):
        staff_context = SimpleNamespace(staff_id="staff-1", user_id="user-1", email="staff@example.test")
        with patch.object(internal_staff, "staff_row", return_value={"id": "staff-1"}):
            with self.assertRaises(HTTPException) as raised:
                internal_staff.update_staff(
                    "staff-1",
                    internal_staff.UpdateStaffRequest(status="deactivated"),
                    None,
                    staff_context,
                )
        self.assertEqual(raised.exception.status_code, 409)

    def test_pending_activation_staff_cannot_use_permissioned_operations(self):
        staff_context = SimpleNamespace(staff_id="staff-3", user_id="user-3", email="new@example.test", status="pending_activation")
        dependency = internal_staff.require_internal_permission("staff.view")
        with self.assertRaises(HTTPException) as raised:
            dependency(staff_context)
        self.assertEqual(raised.exception.status_code, 403)

    def test_last_super_admin_cannot_be_deactivated(self):
        staff_context = SimpleNamespace(staff_id="staff-2", user_id="user-2", email="admin@example.test")
        with patch.object(internal_staff, "staff_row", return_value={"id": "staff-1"}), patch.object(
            internal_staff, "staff_has_role", return_value=True
        ), patch.object(internal_staff, "active_super_admin_count", return_value=1):
            with self.assertRaises(HTTPException) as raised:
                internal_staff.update_staff(
                    "staff-1",
                    internal_staff.UpdateStaffRequest(status="deactivated"),
                    None,
                    staff_context,
                )
        self.assertEqual(raised.exception.status_code, 409)


if __name__ == "__main__":
    unittest.main()
