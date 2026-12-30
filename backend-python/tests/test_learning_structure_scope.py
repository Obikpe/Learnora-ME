"""Tenant and instructor boundaries for programme and learning-path composition."""
import os
import unittest
from types import SimpleNamespace

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")
os.environ.setdefault("JWT_SECRET", "unit-test-jwt-secret-at-least-32-characters")

from fastapi import HTTPException
from routers.learning_structure import _require_track_composition_manager, _validate_course_link_scope


class LearningStructureScopeTests(unittest.TestCase):
    def test_instructor_cannot_change_programme_or_path_composition(self):
        instructor = SimpleNamespace(is_platform_admin=False, organisation_role="instructor")
        with self.assertRaises(HTTPException) as raised:
            _require_track_composition_manager(instructor)
        self.assertEqual(raised.exception.status_code, 403)

    def test_organisation_manager_can_manage_composition(self):
        manager = SimpleNamespace(is_platform_admin=False, organisation_role="admin")
        _require_track_composition_manager(manager)

    def test_global_learnora_course_can_be_linked_to_an_organisation_structure(self):
        _validate_course_link_scope(
            {"id": "global-course", "ownership": "learnora", "organisation_id": None},
            "org-a",
        )

    def test_same_organisation_course_can_be_linked(self):
        _validate_course_link_scope(
            {"id": "org-course", "ownership": "organisation", "organisation_id": "org-a"},
            "org-a",
        )

    def test_cross_organisation_course_is_rejected(self):
        with self.assertRaises(HTTPException) as raised:
            _validate_course_link_scope(
                {"id": "org-b-course", "ownership": "organisation", "organisation_id": "org-b"},
                "org-a",
            )
        self.assertEqual(raised.exception.status_code, 403)

    def test_organisation_course_cannot_be_linked_to_personal_path(self):
        with self.assertRaises(HTTPException) as raised:
            _validate_course_link_scope(
                {"id": "org-course", "ownership": "organisation", "organisation_id": "org-a"},
                None,
            )
        self.assertEqual(raised.exception.status_code, 403)

    def test_creator_owned_global_course_is_not_linked_as_learnora_global_content(self):
        with self.assertRaises(HTTPException) as raised:
            _validate_course_link_scope(
                {"id": "creator-course", "ownership": "creator", "organisation_id": None},
                "org-a",
            )
        self.assertEqual(raised.exception.status_code, 403)


if __name__ == "__main__":
    unittest.main()
