"""Regression tests for OpenAI-compatible streamed content parsing."""

import os
import unittest

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")

from services.ai_gateway import _extract_delta_text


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


if __name__ == "__main__":
    unittest.main()
