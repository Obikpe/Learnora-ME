import unittest
from types import SimpleNamespace

from services.programme_capstone_access import programme_capstone_access


class Query:
    def __init__(self, table, fixtures):
        self.table = table
        self.fixtures = fixtures
        self.filters = []

    def select(self, *_args, **_kwargs):
        return self

    def eq(self, key, value):
        self.filters.append(("eq", key, value))
        return self

    def in_(self, key, values):
        self.filters.append(("in", key, set(values)))
        return self

    def lt(self, key, value):
        self.filters.append(("lt", key, value))
        return self

    def is_(self, key, value):
        self.filters.append(("is", key, value))
        return self

    def order(self, *_args, **_kwargs):
        return self

    def limit(self, *_args, **_kwargs):
        return self

    def execute(self):
        rows = list(self.fixtures.get(self.table, []))
        for kind, key, value in self.filters:
            if kind == "eq":
                rows = [row for row in rows if row.get(key) == value]
            elif kind == "in":
                rows = [row for row in rows if row.get(key) in value]
            elif kind == "lt":
                rows = [row for row in rows if row.get(key, 0) < value]
            elif kind == "is" and value == "null":
                rows = [row for row in rows if row.get(key) is None]
        return SimpleNamespace(data=rows)


class FakeSupabase:
    def __init__(self, fixtures):
        self.fixtures = fixtures

    def table(self, name):
        return Query(name, self.fixtures)


class ProgrammeCapstoneAccessTests(unittest.TestCase):
    def setUp(self):
        self.fixtures = {
            "learnora_programme_enrolments": [{"id": "pe-1", "status": "active", "user_id": "learner-1", "programme_id": "programme-1"}],
            "learnora_catalogue_programme_courses": [
                {"programme_id": "programme-1", "course_id": "course-a", "order_index": 0, "required": True},
                {"programme_id": "programme-1", "course_id": "course-b", "order_index": 1, "required": True},
                {"programme_id": "programme-1", "course_id": "course-optional", "order_index": 2, "required": False},
                {"programme_id": "programme-1", "course_id": "capstone-1", "order_index": 3, "required": True},
            ],
            "learnora_enrolments": [
                {"user_id": "learner-1", "course_id": "course-a", "status": "completed", "organisation_id": None, "cohort_id": None},
                {"user_id": "learner-1", "course_id": "capstone-1", "status": "active", "organisation_id": None, "cohort_id": None},
            ],
            "learnora_courses": [{"id": "course-b", "title": "Data Analytics"}],
        }
        self.course = {
            "id": "capstone-1",
            "settings": {"programme_capstone": True, "programme_id": "programme-1"},
        }

    def check(self):
        return programme_capstone_access(FakeSupabase(self.fixtures), "learner-1", self.course)

    def test_non_programme_capstone_has_no_additional_gate(self):
        self.assertIsNone(programme_capstone_access(FakeSupabase({}), "learner-1", {"id": "course-x", "settings": {}}))

    def test_requires_active_programme_enrolment(self):
        self.fixtures["learnora_programme_enrolments"] = []
        self.assertEqual(self.check()["status"], "programme_not_enrolled")

    def test_requires_capstone_course_enrolment(self):
        self.fixtures["learnora_enrolments"] = [
            row for row in self.fixtures["learnora_enrolments"]
            if row["course_id"] != "capstone-1"
        ]
        self.assertEqual(self.check()["status"], "course_not_enrolled")

    def test_requires_every_preceding_required_course_to_be_completed(self):
        result = self.check()
        self.assertFalse(result["allowed"])
        self.assertEqual(result["status"], "prerequisites_incomplete")
        self.assertEqual(result["missing_courses"], ["Data Analytics"])

    def test_optional_courses_do_not_block_capstone(self):
        self.fixtures["learnora_enrolments"].append({
            "user_id": "learner-1", "course_id": "course-b", "status": "completed",
            "organisation_id": None, "cohort_id": None,
        })
        result = self.check()
        self.assertTrue(result["allowed"])
        self.assertEqual(result["status"], "ready")

    def test_active_course_enrolment_is_not_completion(self):
        self.fixtures["learnora_enrolments"].append({
            "user_id": "learner-1", "course_id": "course-b", "status": "active",
            "organisation_id": None, "cohort_id": None,
        })
        self.assertEqual(self.check()["status"], "prerequisites_incomplete")

    def test_tenant_scoped_completion_does_not_unlock_individual_programme(self):
        self.fixtures["learnora_enrolments"].extend([
            {"user_id": "learner-1", "course_id": "course-b", "status": "completed",
             "organisation_id": "org-1", "cohort_id": None},
            {"user_id": "learner-1", "course_id": "course-b", "status": "completed",
             "organisation_id": None, "cohort_id": "cohort-1"},
        ])
        self.assertEqual(self.check()["status"], "prerequisites_incomplete")

    def test_missing_programme_capstone_mapping_fails_closed(self):
        self.fixtures["learnora_catalogue_programme_courses"] = [
            row for row in self.fixtures["learnora_catalogue_programme_courses"]
            if row["course_id"] != "capstone-1"
        ]
        self.assertEqual(self.check()["status"], "not_configured")


if __name__ == "__main__":
    unittest.main()
