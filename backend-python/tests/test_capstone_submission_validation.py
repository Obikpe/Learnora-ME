import os
import unittest

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")

from fastapi import HTTPException

from routers.capstones import _ensure_capstone_retry_allowed

from services.capstone_submission_validation import (
    validate_commit_sha,
    validate_public_https_url,
)


class CapstoneSubmissionValidationTests(unittest.TestCase):
    def test_passed_capstone_is_read_only_at_api_boundary(self):
        with self.assertRaises(HTTPException) as raised:
            _ensure_capstone_retry_allowed([{"status": "passed"}])
        self.assertEqual(raised.exception.status_code, 409)
        self.assertIn("read-only", raised.exception.detail)

    def test_failed_capstone_allows_a_new_attempt(self):
        _ensure_capstone_retry_allowed([{"status": "failed"}])

    def test_pending_capstone_attempt_blocks_duplicate_submission(self):
        for status in ("submitted", "queued", "processing", "needs_review"):
            with self.subTest(status=status):
                with self.assertRaises(HTTPException) as raised:
                    _ensure_capstone_retry_allowed([{"status": status}])
                self.assertEqual(raised.exception.status_code, 409)

    def test_accepts_public_https_url(self):
        self.assertEqual(
            validate_public_https_url(" https://github.com/example/project "),
            "https://github.com/example/project",
        )

    def test_rejects_non_https_and_private_hosts(self):
        for value in (
            "http://github.com/example/project",
            "https://localhost/project",
            "https://service.internal/project",
            "https://127.0.0.1/project",
            "https://192.168.1.2/project",
            "https://user:pass@example.com/project",
            "https://example.com:8443/project",
        ):
            with self.subTest(value=value):
                with self.assertRaises(ValueError):
                    validate_public_https_url(value)

    def test_accepts_full_commit_hashes(self):
        self.assertEqual(validate_commit_sha("A" * 40), "a" * 40)
        self.assertEqual(validate_commit_sha("b" * 64), "b" * 64)

    def test_rejects_short_or_non_hex_commit_hashes(self):
        for value in ("abc123", "g" * 40, "a" * 39, "a" * 65):
            with self.subTest(value=value):
                with self.assertRaises(ValueError):
                    validate_commit_sha(value)


if __name__ == "__main__":
    unittest.main()
