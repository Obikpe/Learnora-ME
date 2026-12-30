"""Security regression tests for organisation contract entitlement ownership."""
import os
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")

from fastapi import HTTPException
from routers import commercial


class CommercialEntitlementAuthorisationTests(unittest.TestCase):
    def test_customer_organisation_admin_cannot_change_its_own_contract_entitlements(self):
        customer_admin = SimpleNamespace(
            is_platform_admin=False,
            organisation_id="org-1",
            user_id="customer-admin-1",
        )
        body = commercial.EntitlementIn(
            entitlement_key="max_active_learners",
            limit_value=500,
            enabled=True,
        )
        with patch.object(commercial, "_contract") as load_contract:
            with self.assertRaises(HTTPException) as raised:
                commercial.add_entitlement("contract-1", body, customer_admin)
        self.assertEqual(raised.exception.status_code, 403)
        load_contract.assert_not_called()



    def test_platform_admin_cannot_mutate_entitlements_after_contract_leaves_draft(self):
        platform_admin = SimpleNamespace(
            is_platform_admin=True,
            organisation_id=None,
            user_id="platform-admin-1",
        )
        body = commercial.EntitlementIn(
            entitlement_key="max_active_learners",
            limit_value=500,
            enabled=True,
        )
        for status in ("sent", "signed", "active", "expiring", "expired", "terminated"):
            with self.subTest(status=status):
                with patch.object(commercial, "_contract", return_value={
                    "id": "contract-1", "organisation_id": "org-1", "status": status,
                }), patch.object(commercial, "supabase") as db:
                    with self.assertRaises(HTTPException) as raised:
                        commercial.add_entitlement("contract-1", body, platform_admin)
                self.assertEqual(raised.exception.status_code, 409)
                db.table.assert_not_called()

    def test_contract_signature_digest_binds_exact_version_text(self):
        original = "Contract version 3: learner capacity 100"
        changed = "Contract version 3: learner capacity 101"
        self.assertEqual(
            commercial._contract_version_digest(original),
            commercial._contract_version_digest(original),
        )
        self.assertNotEqual(
            commercial._contract_version_digest(original),
            commercial._contract_version_digest(changed),
        )
        self.assertEqual(len(commercial._contract_version_digest(original)), 64)

    def test_entitlement_route_keeps_platform_admin_as_required_authority(self):
        source_path = os.path.join(
            os.path.dirname(__file__), "..", "routers", "commercial.py"
        )
        with open(source_path, encoding="utf-8") as source_file:
            source = source_file.read()
        route = source.split('def add_entitlement(', 1)[1].split(
            '\n\n@router.get("/organisations/{organisation_id}/capacity")', 1
        )[0]
        self.assertLess(
            route.index("if not context.is_platform_admin"),
            route.index("contract = _contract(contract_id)"),
        )


if __name__ == "__main__":
    unittest.main()
