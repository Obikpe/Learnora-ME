"""Regression tests for staff invitation activation and isolated account recovery."""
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
from starlette.responses import Response
from routers import auth, internal_auth, internal_staff


class InternalStaffInvitationFlowTests(unittest.TestCase):
    def test_unverified_staff_cannot_sign_in_before_accepting_invitation(self):
        found = {
            "user": {
                "id": "user-1",
                "email": "invitee@example.test",
                "name": "Invitee",
                "password_hash": "stored-hash",
                "role": "staff",
                "account_status": "active",
                "email_verified": False,
            },
            "staff": {"id": "staff-1", "user_id": "user-1", "status": "pending_activation"},
        }
        payload = internal_auth.InternalLoginRequest(email="invitee@example.test", password="Initial-Password-123!")
        with patch.object(internal_auth.auth, "_login_rate_keys", return_value=("a", "b", "c")), patch.object(
            internal_auth.auth, "_login_is_limited", return_value=False
        ), patch.object(internal_auth, "_staff_by_email", return_value=found), patch.object(
            internal_auth, "verify_password", return_value=(True, False)
        ), patch.object(internal_auth.auth, "_legacy_password_login_allowed", return_value=True):
            with self.assertRaises(HTTPException) as raised:
                internal_auth.internal_login(payload, None, Response())
        self.assertEqual(raised.exception.status_code, 403)
        self.assertIn("verify your work email", raised.exception.detail.lower())

    def test_public_learner_recovery_does_not_send_reset_links_to_staff(self):
        with patch.object(auth, "_find_cohort_accounts_by_email", return_value=[]), patch.object(
            auth, "_find_admin", return_value=None
        ), patch.object(
            auth, "_find_user",
            return_value={"id": "user-1", "email": "staff@example.test", "name": "Staff", "role": "staff"},
        ):
            result = auth.forgot_password(auth.ForgotPasswordRequest(email="staff@example.test"), None)
        self.assertEqual(result["status"], "success")
        self.assertIn("If an account exists", result["message"])
        reset_source = inspect.getsource(auth.reset_password)
        self.assertIn('user.get("role") != "staff"', reset_source)

    def test_invitation_acceptance_is_a_separate_public_staff_auth_route(self):
        source = inspect.getsource(internal_auth.accept_staff_invitation)
        self.assertIn('_staff_token_record(raw_token, "staff_invitation")', source)
        self.assertIn('"email_verified": True', source)
        self.assertIn('"email_verified_at": now.isoformat()', source)
        self.assertIn('"status": "active"', source)
        self.assertIn('action="internal_staff_invitation_accepted"', source)

    def test_staff_recovery_uses_staff_token_type_and_teams_frontend(self):
        forgot = inspect.getsource(internal_auth.staff_forgot_password)
        reset = inspect.getsource(internal_auth.staff_reset_password)
        self.assertIn('"account_type": "staff"', forgot)
        self.assertIn('_staff_frontend_url("reset-password", raw_token)', forgot)
        self.assertIn('_staff_token_record(raw_token, "staff")', reset)
        self.assertIn('"password_changed_at": now.isoformat()', reset)

    def test_staff_invitation_and_recovery_do_not_reuse_learner_recovery_route(self):
        source = inspect.getsource(internal_staff._send_staff_invitation)
        self.assertIn('account_type": "staff_invitation"', source)
        self.assertIn("/activate-account#token=", source)
        frontend_api = open(os.path.join(os.path.dirname(__file__), "..", "..", "frontend-team", "lib", "api.ts"), encoding="utf-8").read() if os.path.exists(os.path.join(os.path.dirname(__file__), "..", "..", "frontend-team", "lib", "api.ts")) else ""
        if frontend_api:
            self.assertIn('request<any>("/auth/forgot-password"', frontend_api)
            self.assertNotIn('publicAuthRequest<any>("/forgot-password"', frontend_api)


if __name__ == "__main__":
    unittest.main()
