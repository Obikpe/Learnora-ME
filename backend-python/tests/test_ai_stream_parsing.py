"""Regression tests for OpenAI-compatible streamed content parsing."""

import os
import unittest
from unittest.mock import AsyncMock, patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")

from services.ai_gateway import _extract_delta_text, generate


class StreamedContentParsingTests(unittest.TestCase):
    def test_extracts_plain_string_delta_content(self):
        self.assertEqual(_extract_delta_text({"content": "Hello"}), "Hello")

    def test_extracts_structured_text_content_parts(self):
        self.assertEqual(
            _extract_delta_text({
                "content": [
                    {"type": "text", "text": "Hello "},
                    {"type": "text", "text": "there"},
                ]
            }),
            "Hello there",
        )

    def test_ignores_non_text_parts_and_reasoning_fields(self):
        self.assertEqual(
            _extract_delta_text({
                "content": [
                    {"type": "image", "image_url": "not-user-text"},
                    {"type": "text", "text": "Visible answer"},
                ],
                "reasoning": "private reasoning must not be surfaced",
                "reasoning_details": [{"text": "private reasoning"}],
            }),
            "Visible answer",
        )

    def test_handles_empty_or_unexpected_content_safely(self):
        self.assertEqual(_extract_delta_text({}), "")
        self.assertEqual(_extract_delta_text({"content": None}), "")
        self.assertEqual(_extract_delta_text({"content": [{"type": "image"}]}), "")
        self.assertEqual(_extract_delta_text(None), "")



class GatewayRetryTests(unittest.IsolatedAsyncioTestCase):
    async def test_empty_response_retries_until_visible_answer(self):
        empty = {"status": "empty_response", "provider": "openrouter", "model": "openrouter/free"}
        success = {"status": "success", "content": "Visible answer", "provider": "openrouter", "model": "openrouter/free", "usage": {}}
        with patch("services.ai_gateway.provider_configuration", return_value={"enabled": True, "provider_key": "openrouter", "model": "openrouter/free", "max_output_tokens": 1200, "temperature": 0.3}), patch("services.ai_gateway._attempt", new=AsyncMock(side_effect=[empty, success])) as attempt, patch("services.ai_gateway.asyncio.sleep", new=AsyncMock()):
            result = await generate("tutor", [{"role": "user", "content": "Explain"}], timeout=5)
        self.assertEqual(result["status"], "success")
        self.assertEqual(result["content"], "Visible answer")
        self.assertEqual(attempt.await_count, 2)
        self.assertEqual(len(result["attempts"]), 2)

    async def test_refusal_is_not_retried(self):
        refusal = {"status": "provider_refusal", "provider": "openrouter", "model": "openrouter/free"}
        with patch("services.ai_gateway.provider_configuration", return_value={"enabled": True, "provider_key": "openrouter", "model": "openrouter/free", "max_output_tokens": 1200, "temperature": 0.3}), patch("services.ai_gateway._attempt", new=AsyncMock(return_value=refusal)) as attempt:
            result = await generate("tutor", [{"role": "user", "content": "Explain"}], timeout=5)
        self.assertEqual(result["status"], "provider_refusal")
        self.assertEqual(attempt.await_count, 1)

    async def test_partial_stream_is_not_retried(self):
        partial = {"status": "incomplete_stream", "provider": "openrouter", "model": "openrouter/free", "partial_content": "Partial answer"}
        with patch("services.ai_gateway.provider_configuration", return_value={"enabled": True, "provider_key": "openrouter", "model": "openrouter/free", "max_output_tokens": 1200, "temperature": 0.3}), patch("services.ai_gateway._attempt", new=AsyncMock(return_value=partial)) as attempt:
            result = await generate("tutor", [{"role": "user", "content": "Explain"}], timeout=5)
        self.assertEqual(result["partial_content"], "Partial answer")
        self.assertEqual(attempt.await_count, 1)

    async def test_retry_count_is_limited_to_three(self):
        empty = {"status": "empty_response", "provider": "openrouter", "model": "openrouter/free"}
        with patch("services.ai_gateway.provider_configuration", return_value={"enabled": True, "provider_key": "openrouter", "model": "openrouter/free", "max_output_tokens": 1200, "temperature": 0.3}), patch("services.ai_gateway._attempt", new=AsyncMock(return_value=empty)) as attempt, patch("services.ai_gateway.asyncio.sleep", new=AsyncMock()):
            result = await generate("tutor", [{"role": "user", "content": "Explain"}], timeout=5)
        self.assertEqual(result["status"], "empty_response")
        self.assertEqual(attempt.await_count, 3)

if __name__ == "__main__":
    unittest.main()
