"""Regression tests enforcing Pheonix's free-only provider policy."""
import os
import unittest
from unittest.mock import AsyncMock, patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")

from services.ai_gateway import (
    DEFAULT_BASE_URL,
    DEFAULT_MODEL,
    _http_error_status,
    generate,
    provider_configuration,
)


class PheonixFreeRoutingTests(unittest.TestCase):
    def test_database_profile_cannot_select_paid_model_or_provider(self):
        profile = {
            "provider_key": "openai",
            "model": "openai/gpt-5",
            "fallback_provider_key": "openai",
            "fallback_model": "openai/gpt-5-mini",
            "temperature": 0.2,
            "max_output_tokens": 900,
            "enabled": True,
        }
        provider = {
            "provider_key": "openrouter",
            "enabled": True,
            "default_model": "openrouter/auto",
            "base_url": "https://unexpected.example/v1",
        }

        with patch("services.ai_gateway.resolve_profile", return_value=profile), patch(
            "services.ai_gateway._provider", return_value=provider
        ):
            config = provider_configuration("tutor")

        self.assertEqual(config["provider_key"], "openrouter")
        self.assertEqual(config["model"], DEFAULT_MODEL)
        self.assertEqual(config["model"], "openrouter/free")
        self.assertIsNone(config["fallback_provider_key"])
        self.assertIsNone(config["fallback_model"])
        self.assertEqual(config["base_url"], DEFAULT_BASE_URL)

    def test_capstone_assessment_profile_is_free_only(self):
        profile = {
            "provider_key": "openai",
            "model": "openai/gpt-5",
            "fallback_provider_key": "openai",
            "fallback_model": "openai/gpt-5-mini",
            "temperature": 0.1,
            "max_output_tokens": 2500,
            "enabled": True,
        }
        with patch("services.ai_gateway.resolve_profile", return_value=profile), patch(
            "services.ai_gateway._provider", return_value={"provider_key": "openrouter", "enabled": True}
        ):
            config = provider_configuration("assessment")
        self.assertEqual(config["provider_key"], "openrouter")
        self.assertEqual(config["model"], "openrouter/free")
        self.assertIsNone(config["fallback_provider_key"])
        self.assertIsNone(config["fallback_model"])
        self.assertEqual(config["temperature"], 0.1)
        self.assertEqual(config["max_output_tokens"], 2500)

    def test_provider_http_failures_are_classified(self):
        self.assertEqual(_http_error_status(429), "provider_rate_limited")
        self.assertEqual(_http_error_status(503), "provider_unavailable")
        self.assertEqual(_http_error_status(401), "provider_auth_error")
        self.assertEqual(_http_error_status(400), "provider_error")


class PheonixNoFallbackTests(unittest.IsolatedAsyncioTestCase):
    async def test_paid_database_fallback_is_never_attempted(self):
        config = {
            "enabled": True,
            "provider_key": "openrouter",
            "model": "openrouter/free",
            "fallback_provider_key": "openrouter",
            "fallback_model": "openai/gpt-5",
            "temperature": 0.3,
            "max_output_tokens": 1200,
        }
        failure = {
            "status": "provider_unavailable",
            "provider": "openrouter",
            "model": "openrouter/free",
            "error": "provider unavailable",
            "latency_ms": 1200,
        }

        with patch("services.ai_gateway.provider_configuration", return_value=config), patch(
            "services.ai_gateway._attempt", new_callable=AsyncMock, return_value=failure
        ) as attempt:
            result = await generate("tutor", [{"role": "user", "content": "Hello"}])

        self.assertEqual(attempt.await_count, 3)
        self.assertEqual(
            {call.args[1] for call in attempt.await_args_list},
            {"openrouter/free"},
        )
        self.assertEqual(result["status"], "provider_unavailable")
        self.assertFalse(result["fallback_used"])
        self.assertFalse(result["fallback_attempted"])


if __name__ == "__main__":
    unittest.main()
