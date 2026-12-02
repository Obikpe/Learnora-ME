"""Regression tests for course ownership and publication authorisation boundaries."""
import os
import unittest
from types import SimpleNamespace

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")
os.environ.setdefault("JWT_SECRET", "unit-test-jwt-secret-at-least-32-characters")

from fastapi import HTTPException
from routers import courses


class CourseAuthorisationBoundaryTests(unittest.TestCase):
    def test_only_designated_platform_content_roles_can_create_global_courses(self):
        for role in ("support_admin", "analytics_admin"):
            context = SimpleNamespace(platform_roles=(role,))
            with self.subTest(role=role):
                with self.assertRaises(HTTPException) as raised:
                    courses._require_learnora_ownership_authority(context)
                self.assertEqual(raised.exception.status_code, 403)

        for role in ("super_admin", "platform_admin", "content_admin"):
            context = SimpleNamespace(platform_roles=(role,))
            with self.subTest(role=role):
                courses._require_learnora_ownership_authority(context)

    def test_course_creation_must_start_as_draft(self):
        courses._require_draft_course_creation("draft")
        for status in ("published", "archived"):
            with self.subTest(status=status):
                with self.assertRaises(HTTPException) as raised:
                    courses._require_draft_course_creation(status)
                self.assertEqual(raised.exception.status_code, 409)

    def test_course_update_cannot_publish_directly(self):
        courses._reject_direct_course_publication("draft")
        courses._reject_direct_course_publication("archived")
        with self.assertRaises(HTTPException) as raised:
            courses._reject_direct_course_publication("published")
        self.assertEqual(raised.exception.status_code, 403)

    def test_publication_guard_is_separate_from_course_editing(self):
        source = courses.__file__
        with open(source, encoding="utf-8") as handle:
            code = handle.read()
        self.assertIn('require_permission("courses.publish")', code)
        self.assertIn("_reject_direct_course_publication(requested_status)", code)
        self.assertIn("_require_draft_course_creation(status)", code)


if __name__ == "__main__":
    unittest.main()
