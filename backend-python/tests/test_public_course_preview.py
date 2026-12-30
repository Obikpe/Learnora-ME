"""Public course previews expose Module summaries and never Lesson identities or content."""

import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")

from routers import public_directory


class _Query:
    def __init__(self, table_name):
        self.table_name = table_name
        self.filters = []
        self.selected = ""

    def select(self, value):
        self.selected = value
        return self

    def eq(self, key, value):
        self.filters.append(("eq", key, value))
        return self

    def in_(self, key, value):
        self.filters.append(("in", key, value))
        return self

    def order(self, *args, **kwargs):
        return self

    def limit(self, value):
        return self

    def execute(self):
        if self.table_name == "course_modules":
            self.assert_safe_module_select()
            return SimpleNamespace(data=[{
                "id": "module-1", "course_id": "course-1",
                "title": "Module One", "description": "Safe module summary",
                "order_index": 0, "status": "published",
            }])
        if self.table_name == "learnora_lessons":
            self.assert_safe_lesson_aggregate_select()
            return SimpleNamespace(data=[
                {"module_id": "module-1", "duration_minutes": 5},
                {"module_id": "module-1", "duration_minutes": 8},
            ])
        if self.table_name == "learnora_catalogue_programme_courses":
            return SimpleNamespace(data=[])
        raise AssertionError(f"Unexpected table: {self.table_name}")

    def assert_safe_module_select(self):
        self_test = {"id", "course_id", "title", "description", "order_index", "status"}
        assert set(self.selected.split(",")) == self_test
        assert ("eq", "status", "published") in self.filters

    def assert_safe_lesson_aggregate_select(self):
        assert set(self.selected.split(",")) == {"module_id", "duration_minutes"}
        assert ("eq", "status", "published") in self.filters
        assert not any(name in self.selected for name in ("title", "slug", "description", "content"))


class PublicCoursePreviewTests(unittest.TestCase):
    def test_compatibility_preview_returns_module_metadata_and_aggregates_only(self):
        with patch.object(public_directory, "_public_course_lookup", return_value={
            "id": "course-1", "title": "Course", "slug": "course", "settings": {},
        }), patch.object(public_directory.supabase, "table", side_effect=lambda name: _Query(name)):
            result = public_directory.public_course_preview("course-1", None)

        self.assertTrue(result["success"])
        self.assertEqual(len(result["modules"]), 1)
        module = result["modules"][0]
        self.assertEqual(module["title"], "Module One")
        self.assertEqual(module["description"], "Safe module summary")
        self.assertEqual(module["lesson_count"], 2)
        self.assertEqual(module["duration_minutes"], 13)
        self.assertNotIn("lessons", module)
        self.assertNotIn("content", module)

    def test_structure_endpoint_never_returns_lesson_titles_or_content(self):
        with patch.object(public_directory, "_public_course_lookup", return_value={
            "id": "course-1", "title": "Course", "slug": "course", "settings": {},
        }), patch.object(public_directory.supabase, "table", side_effect=lambda name: _Query(name)):
            result = public_directory.public_course_structure("course-1", None)

        serialised = str(result)
        self.assertNotIn("Preview lesson", serialised)
        self.assertNotIn("lesson content", serialised)
        self.assertNotIn('"lessons"', serialised)


if __name__ == "__main__":
    unittest.main()
