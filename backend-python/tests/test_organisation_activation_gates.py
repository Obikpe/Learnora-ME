"""Fail-closed tests for paid organisation contract activation prerequisites."""
import os
import unittest

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")
os.environ.setdefault("JWT_SECRET", "unit-test-jwt-secret-at-least-32-characters")

from fastapi import HTTPException
from routers.internal_operations import _require_organisation_activation_gates


class OrganisationActivationGateTests(unittest.TestCase):
    def test_activation_requires_signed_and_approved_contract(self):
        with self.assertRaises(HTTPException) as raised:
            _require_organisation_activation_gates({"status": "signed"})
        self.assertEqual(raised.exception.status_code, 409)

    def test_activation_requires_verified_payment(self):
        contract = {"status": "signed", "approved_at": "2026-12-03T10:00:00Z"}
        with self.assertRaises(HTTPException) as raised:
            _require_organisation_activation_gates(contract)
        self.assertIn("payment", raised.exception.detail.lower())

    def test_activation_requires_explicit_slot_confirmation(self):
        contract = {
            "status": "signed",
            "approved_at": "2026-12-03T10:00:00Z",
            "payment_verified_at": "2026-12-03T11:00:00Z",
        }
        with self.assertRaises(HTTPException) as raised:
            _require_organisation_activation_gates(contract)
        self.assertIn("slot", raised.exception.detail.lower())


    def test_activation_retry_can_resume_an_already_active_contract(self):
        _require_organisation_activation_gates({
            "status": "active",
            "approved_at": "2026-12-03T10:00:00Z",
            "payment_verified_at": "2026-12-03T11:00:00Z",
            "slot_confirmed_at": "2026-12-03T12:00:00Z",
        })

    def test_activation_passes_only_after_all_prerequisites(self):
        _require_organisation_activation_gates({
            "status": "signed",
            "approved_at": "2026-12-03T10:00:00Z",
            "payment_verified_at": "2026-12-03T11:00:00Z",
            "slot_confirmed_at": "2026-12-03T12:00:00Z",
        })


if __name__ == "__main__":
    unittest.main()
