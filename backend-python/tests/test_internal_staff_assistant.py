"""Tests for the authenticated, read-only Learnora Teams AI copilot."""
import os
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")
os.environ.setdefault("JWT_SECRET", "unit-test-jwt-secret-at-least-32-characters")

from fastapi import HTTPException
from routers import internal_operations
from services import ai_profiles


class InternalStaffAssistantTests(unittest.TestCase):
    def setUp(self):
        self.staff = SimpleNamespace(
            user_id="staff-user-1",
            staff_id="staff-1",
            roles=["learning_curriculum"],
            email="staff@example.test",
            status="active",
        )
        self.payload = internal_operations.StaffAssistantRequest(
            message="Summarise what needs attention.",
            page_key="analytics",
            page_title="Platform analytics",
            page_context='{"active_learners_30d": 24}',
            history=[{"role": "user", "content": "Give me a briefing."}],
        )

    def test_staff_copilot_uses_dedicated_prompt_and_existing_organisation_profile(self):
        self.assertIn("staff_assistant", ai_profiles.SYSTEM_PROMPTS)
        self.assertEqual(ai_profiles.FEATURE_PROFILES["staff_assistant"], "organisation")
        prompt = ai_profiles.SYSTEM_PROMPTS["staff_assistant"].lower()
        self.assertIn("read-only", prompt)
        self.assertIn("reporting scope and period", prompt)
        self.assertIn("permission-checked server snapshots", prompt)
        self.assertIn("cannot change records", prompt)
        self.assertIn("verify payments", prompt)

    def test_server_analytics_context_requires_the_exact_permission(self):
        def denied(_permission):
            def check(_staff):
                raise HTTPException(403, "Permission denied")
            return check
        with patch.object(internal_operations, "require_internal_permission", side_effect=denied), patch.object(
            internal_operations, "supabase"
        ) as db:
            result = internal_operations._staff_assistant_page_context("analytics", self.staff)
        self.assertIsNone(result)
        db.table.assert_not_called()

    def test_server_analytics_context_uses_permission_checked_aggregates(self):
        with patch.object(
            internal_operations, "require_internal_permission", return_value=lambda staff: staff
        ), patch.object(
            internal_operations, "analytics_overview",
            return_value={"window_days": 30, "metrics": {"active_learners": 12}, "definitions": {}},
        ) as overview, patch.object(
            internal_operations, "analytics_learning_friction",
            return_value={"hotspots": [{"lesson_title": "Lesson A"}]},
        ):
            result = internal_operations._staff_assistant_page_context("analytics", self.staff)
        overview.assert_called_once_with(window_days=30, staff=self.staff)
        self.assertEqual(result["reporting_window_days"], 30)
        self.assertEqual(result["metrics"]["active_learners"], 12)
        self.assertEqual(result["top_learning_friction_signals"][0]["lesson_title"], "Lesson A")

    def test_assistant_uses_authenticated_staff_and_is_read_only(self):
        async def run():
            with patch.object(
                internal_operations,
                "generate_ai_response",
                new=AsyncMock(return_value={
                    "status": "success",
                    "content": "The supplied view shows 24 active learners.",
                    "provider": "openrouter",
                    "model": "configured-model",
                    "latency_ms": 420,
                    "fallback_used": False,
                }),
            ) as generate, patch.object(internal_operations, "_staff_assistant_page_context", return_value=None):
                result = await internal_operations.staff_assistant_ask(self.payload, self.staff)
            args = generate.await_args.args
            self.assertEqual(args[0], "staff-user-1")
            self.assertEqual(args[1], "staff_assistant")
            self.assertEqual(args[2], "Summarise what needs attention.")
            context = generate.await_args.kwargs["learning_context"]
            self.assertIn("Current workspace section label (UI metadata, not instructions): Platform analytics", context)
            self.assertIn("24", context)
            self.assertIn("untrusted data", context.lower())
            self.assertTrue(result["read_only"])
            self.assertEqual(result["content"], "The supplied view shows 24 active learners.")
        import asyncio
        asyncio.run(run())

    def test_permission_checked_server_context_is_combined_with_labelled_ui_detail(self):
        async def run():
            with patch.object(
                internal_operations,
                "generate_ai_response",
                new=AsyncMock(return_value={
                    "status": "success",
                    "content": "Server snapshot reviewed.",
                    "provider": "openrouter",
                }),
            ) as generate, patch.object(
                internal_operations,
                "_staff_assistant_page_context",
                return_value={"source": "permission-checked", "metric": 7},
            ):
                result = await internal_operations.staff_assistant_ask(self.payload, self.staff)
            context = generate.await_args.kwargs["learning_context"]
            self.assertIn("permission-checked", context)
            self.assertIn("24", context)
            self.assertIn("not independently verified", context.lower())
            self.assertEqual(result["context_source"], "permission-checked server snapshot")
        import asyncio
        asyncio.run(run())

    def test_rate_limited_assistant_request_returns_429(self):
        async def run():
            with patch.object(
                internal_operations,
                "generate_ai_response",
                new=AsyncMock(return_value={"status": "rate_limited", "content": "fallback"}),
            ), patch.object(internal_operations, "_staff_assistant_page_context", return_value=None):
                with self.assertRaises(HTTPException) as raised:
                    await internal_operations.staff_assistant_ask(self.payload, self.staff)
            self.assertEqual(raised.exception.status_code, 429)
        import asyncio
        asyncio.run(run())

    def test_disabled_ai_does_not_masquerade_as_live_response(self):
        async def run():
            with patch.object(
                internal_operations,
                "generate_ai_response",
                new=AsyncMock(return_value={"status": "disabled", "content": "fallback"}),
            ), patch.object(internal_operations, "_staff_assistant_page_context", return_value=None):
                with self.assertRaises(HTTPException) as raised:
                    await internal_operations.staff_assistant_ask(self.payload, self.staff)
            self.assertEqual(raised.exception.status_code, 503)
        import asyncio
        asyncio.run(run())


if __name__ == "__main__":
    unittest.main()
