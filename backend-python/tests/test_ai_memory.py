"""Regression tests for Pheonix learner-memory parsing and normalisation."""

import os
import unittest

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")

from services.ai_memory import SENSITIVE_MEMORY_PATTERN, _fingerprint, _parse_payload, _tokens


class PheonixMemoryParsingTests(unittest.TestCase):
    def test_parses_plain_json_payload(self):
        parsed = _parse_payload('{"summary":"Learner wants to learn SQL","memories":[]}')
        self.assertEqual(parsed["summary"], "Learner wants to learn SQL")
        self.assertEqual(parsed["memories"], [])

    def test_parses_json_fenced_payload(self):
        parsed = _parse_payload(' ```json\n{"summary":"Useful context","memories":[]}\n``` ')
        self.assertEqual(parsed["summary"], "Useful context")

    def test_rejects_invalid_or_non_object_payload(self):
        self.assertIsNone(_parse_payload("not JSON"))
        self.assertIsNone(_parse_payload('["not", "an", "object"]'))

    def test_fingerprint_normalises_case_and_whitespace(self):
        self.assertEqual(
            _fingerprint("  Wants   to learn SQL "),
            _fingerprint("wants to LEARN sql"),
        )

    def test_sensitive_disclosures_are_not_promoted_to_memory(self):
        self.assertIsNotNone(SENSITIVE_MEMORY_PATTERN.search("Learner has a medical condition"))
        self.assertIsNotNone(SENSITIVE_MEMORY_PATTERN.search("Learner shared an API key"))
        self.assertIsNone(SENSITIVE_MEMORY_PATTERN.search("Learner prefers practical Python examples"))

    def test_tokeniser_removes_common_words(self):
        tokens = _tokens("I want to learn Python with practical examples")
        self.assertIn("python", tokens)
        self.assertIn("practical", tokens)
        self.assertNotIn("want", tokens)
        self.assertNotIn("with", tokens)


if __name__ == "__main__":
    unittest.main()
