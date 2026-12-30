import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")

from routers import public_directory


class FakeSupabase:
    def rpc(self, _name):
        return self

    def execute(self):
        return SimpleNamespace(data=[
            {"id": "course-1", "title": "Data Analytics", "settings": {}, "tracks": []},
            {"id": "course-2", "title": "Programme Capstone", "settings": {"programme_capstone": True}, "tracks": []},
        ])


class ProgrammeCapstoneCatalogueTests(unittest.TestCase):
    @patch.object(public_directory, "supabase", FakeSupabase())
    @patch.object(public_directory, "_guard_public_discovery")
    def test_generated_programme_capstone_is_not_a_standalone_catalogue_card(self, _guard):
        result = public_directory.public_courses(user=None)
        self.assertEqual(result["count"], 1)
        self.assertEqual([course["id"] for course in result["courses"]], ["course-1"])


if __name__ == "__main__":
    unittest.main()
