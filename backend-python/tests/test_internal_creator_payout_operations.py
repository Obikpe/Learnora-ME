"""Internal creator payout processing must be permission-scoped and audited."""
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


class FakeRpc:
    def __init__(self, result):
        self.result = result
        self.name = None
        self.arguments = None

    def rpc(self, name, arguments):
        self.name = name
        self.arguments = arguments
        return self

    def execute(self):
        return SimpleNamespace(data=self.result)


class InternalCreatorPayoutTests(unittest.TestCase):
    def setUp(self):
        self.staff = SimpleNamespace(
            user_id="staff-user-1",
            staff_id="staff-1",
            email="finance@example.test",
            status="active",
        )
        self.payload = internal_operations.CreatorPayoutProcess(status="paid")

    def test_successful_paid_transition_calls_atomic_rpc_and_writes_audit_event(self):
        database = FakeRpc({
            "success": True,
            "payout": {"id": "payout-1", "status": "paid"},
        })
        request = object()
        with patch.object(internal_operations, "supabase", database), patch.object(
            internal_operations.learner_auth, "log_audit_event"
        ) as audit:
            result = internal_operations.process_creator_payout(
                "payout-1", self.payload, request, self.staff
            )

        self.assertEqual(result["payout"]["status"], "paid")
        self.assertEqual(database.name, "process_learnora_creator_payout")
        self.assertEqual(
            database.arguments,
            {"p_payout_id": "payout-1", "p_status": "paid"},
        )
        audit.assert_called_once()
        self.assertEqual(audit.call_args.kwargs["action"], "creator_payout_processed")
        self.assertEqual(
            audit.call_args.kwargs["metadata"],
            {"payout_id": "payout-1", "status": "paid"},
        )

    def test_invalid_transition_is_reported_as_conflict_and_not_audited_as_success(self):
        database = FakeRpc({"error": "invalid_transition"})
        with patch.object(internal_operations, "supabase", database), patch.object(
            internal_operations.learner_auth, "log_audit_event"
        ) as audit:
            with self.assertRaises(HTTPException) as raised:
                internal_operations.process_creator_payout(
                    "payout-1",
                    internal_operations.CreatorPayoutProcess(status="paid"),
                    object(),
                    self.staff,
                )

        self.assertEqual(raised.exception.status_code, 409)
        audit.assert_not_called()

    def test_missing_payout_returns_not_found(self):
        database = FakeRpc({"error": "not_found"})
        with patch.object(internal_operations, "supabase", database):
            with self.assertRaises(HTTPException) as raised:
                internal_operations.process_creator_payout(
                    "missing-payout",
                    self.payload,
                    object(),
                    self.staff,
                )
        self.assertEqual(raised.exception.status_code, 404)

    def test_payout_listing_and_processing_require_finance_permission(self):
        import inspect

        listing_dependency = inspect.signature(
            internal_operations.creator_payouts
        ).parameters["staff"].default.dependency
        processing_dependency = inspect.signature(
            internal_operations.process_creator_payout
        ).parameters["staff"].default.dependency
        self.assertTrue(callable(listing_dependency))
        self.assertTrue(callable(processing_dependency))
        self.assertEqual(
            internal_operations.creator_payouts.__defaults__[0].dependency.__closure__[0].cell_contents,
            "creator_payouts.process",
        )
        self.assertEqual(
            internal_operations.process_creator_payout.__defaults__[0].dependency.__closure__[0].cell_contents,
            "creator_payouts.process",
        )


if __name__ == "__main__":
    unittest.main()
