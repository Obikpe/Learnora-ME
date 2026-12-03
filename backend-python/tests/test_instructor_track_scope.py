"""Fail-closed tests for instructor course visibility in assigned cohort tracks."""
import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")
os.environ.setdefault("JWT_SECRET", "unit-test-jwt-secret-at-least-32-characters")

from fastapi import HTTPException
from routers import permissions, courses, cohort_learning, course_content


class Query:
    def __init__(self, rows):
        self.rows = rows
        self.filters = []
    def select(self, *_args, **_kwargs): return self
    def eq(self, key, value):
        self.filters.append(("eq", key, value)); return self
    def in_(self, key, values):
        self.filters.append(("in", key, set(values))); return self
    def order(self, *_args, **_kwargs): return self
    def limit(self, *_args, **_kwargs): return self
    def execute(self):
        rows = list(self.rows)
        for kind, key, value in self.filters:
            if kind == "eq": rows = [row for row in rows if str(row.get(key)) == str(value)]
            else: rows = [row for row in rows if str(row.get(key)) in value]
        return SimpleNamespace(data=rows)


class FakeSupabase:
    def __init__(self, fixtures): self.fixtures = fixtures
    def table(self, name): return Query(self.fixtures.get(name, []))


def instructor():
    return SimpleNamespace(
        is_platform_admin=False,
        organisation_role="instructor",
        user_id="tutor-1",
        organisation_id="org-1",
    )


class InstructorTrackScopeTests(unittest.TestCase):
    def setUp(self):
        self.fixtures = {
            "organisation_members": [{
                "id": "membership-1",
                "organisation_id": "org-1",
                "user_id": "tutor-1",
                "role": "instructor",
                "status": "active",
            }],
            "cohort_track_tutor_assignments": [{
                "organisation_id": "org-1",
                "cohort_id": "cohort-1",
                "track_id": "track-a",
                "tutor_user_id": "tutor-1",
                "status": "active",
            }],
            "cohorts": [{"id": "cohort-1", "organisation_id": "org-1", "status": "active"}],
            "learnora_tracks": [{"id": "track-a", "status": "active"}],
            "cohort_track_options": [{
                "cohort_id": "cohort-1",
                "track_id": "track-a",
                "status": "active",
            }],
            "cohort_track_courses": [{
                "cohort_id": "cohort-1",
                "track_id": "track-a",
                "course_id": "course-a",
                "status": "active",
            }],
        }

    def test_instructor_receives_only_explicit_active_assigned_courses(self):
        with patch.object(permissions, "supabase", FakeSupabase(self.fixtures)):
            self.assertEqual(permissions.instructor_assigned_course_ids(instructor()), {"course-a"})

    def test_instructor_cannot_access_a_different_track_course(self):
        with patch.object(permissions, "supabase", FakeSupabase(self.fixtures)):
            with self.assertRaises(HTTPException) as raised:
                permissions.assert_instructor_course_scope(instructor(), "course-b")
        self.assertEqual(raised.exception.status_code, 403)

    def test_inactive_or_changed_instructor_membership_revokes_scope(self):
        fixtures = {**self.fixtures, "organisation_members": [{**self.fixtures["organisation_members"][0], "status": "inactive"}]}
        with patch.object(permissions, "supabase", FakeSupabase(fixtures)):
            self.assertEqual(permissions.instructor_assigned_course_ids(instructor()), set())

    def test_inactive_track_course_does_not_grant_course_access(self):
        fixtures = {**self.fixtures, "cohort_track_courses": [{**self.fixtures["cohort_track_courses"][0], "status": "inactive"}]}
        with patch.object(permissions, "supabase", FakeSupabase(fixtures)):
            self.assertEqual(permissions.instructor_assigned_course_ids(instructor()), set())

    def test_revoked_track_assignment_does_not_grant_course_access(self):
        fixtures = {**self.fixtures, "cohort_track_tutor_assignments": [{**self.fixtures["cohort_track_tutor_assignments"][0], "status": "inactive"}]}
        with patch.object(permissions, "supabase", FakeSupabase(fixtures)):
            self.assertEqual(permissions.instructor_assigned_course_ids(instructor()), set())

    def test_instructor_roster_contains_all_active_learners_on_assigned_track(self):
        fixtures = {
            "cohort_track_tutor_assignments": [{
                "id": "assignment-1",
                "organisation_id": "org-1",
                "cohort_id": "cohort-1",
                "track_id": "track-a",
                "tutor_user_id": "tutor-1",
                "status": "active",
                "assigned_at": "2026-12-03T06:00:00Z",
            }],
            "cohorts": [{
                "id": "cohort-1", "name": "Cohort One", "organisation_id": "org-1",
                "status": "active", "start_date": None, "end_date": None,
            }],
            "learnora_tracks": [{"id": "track-a", "name": "Analytics", "slug": "analytics", "status": "active"}],
            "cohort_track_options": [{"cohort_id": "cohort-1", "track_id": "track-a", "status": "active"}],
            "cohort_track_courses": [{"cohort_id": "cohort-1", "track_id": "track-a", "course_id": "course-a", "status": "active"}],
            "learnora_courses": [{"id": "course-a", "title": "Data Analytics", "slug": "data-analytics", "status": "published", "estimated_hours": 10}],
            "cohort_members": [{
                "id": "member-a", "cohort_id": "cohort-1", "track_id": "track-a",
                "cohort_account_id": "account-a", "user_id": None, "status": "active",
            }],
            "cohort_accounts": [{
                "id": "account-a", "first_name": "Ada", "last_name": "Learner",
                "username": "ada", "status": "active",
            }],
        }
        with patch.object(cohort_learning, "supabase", FakeSupabase(fixtures)):
            pairs, rosters = cohort_learning._load_instructor_track_rosters(
                "tutor-1", {"org-1": {"name": "Example Organisation"}}
            )
        self.assertEqual(pairs, {("cohort-1", "track-a")})
        self.assertEqual(len(rosters), 1)
        self.assertEqual(rosters[0]["learner_count"], 1)
        self.assertEqual(rosters[0]["learners"][0]["name"], "Ada Learner")
        self.assertEqual(rosters[0]["courses"][0]["title"], "Data Analytics")

    def test_non_instructor_uses_normal_permission_path(self):
        context = SimpleNamespace(
            is_platform_admin=False,
            organisation_role="admin",
            user_id="manager-1",
            organisation_id="org-1",
        )
        self.assertIsNone(permissions.instructor_assigned_course_ids(context))


    def test_instructor_course_library_query_is_limited_to_assigned_course_ids(self):
        context = instructor()
        db = FakeSupabase({
            "learnora_courses": [
                {"id": "course-a", "title": "Assigned course", "organisation_id": "org-1"},
                {"id": "course-b", "title": "Unassigned course", "organisation_id": "org-1"},
            ],
        })
        with patch.object(courses, "supabase", db), patch.object(
            courses, "instructor_assigned_course_ids", return_value={"course-a"}
        ):
            result = courses.list_courses(organisation_id=None, status=None, ownership=None, context=context)
        self.assertEqual([row["id"] for row in result["courses"]], ["course-a"])

    def test_instructor_can_read_assigned_global_course_but_cannot_edit_it(self):
        context = SimpleNamespace(
            is_platform_admin=False,
            organisation_role="instructor",
            organisation_id="org-1",
            user_id="tutor-1",
            user=SimpleNamespace(account_type="staff", role="staff"),
        )
        with patch.object(courses, "assert_instructor_course_scope"):
            courses._check_course_organisation_access(
                context, None, "global-course", allow_assigned_global=True
            )
        with self.assertRaises(HTTPException) as raised:
            courses._check_course_organisation_access(context, None, "global-course")
        self.assertEqual(raised.exception.status_code, 403)

        with patch.object(course_content, "assert_instructor_course_scope"):
            with patch.object(course_content, "supabase", FakeSupabase({})):
                course_content._check_course_view_access(context, {
                    "id": "global-course",
                    "ownership": "learnora",
                    "organisation_id": None,
                    "status": "published",
                })
        with self.assertRaises(HTTPException) as raised:
            course_content._check_course_access(context, {
                "id": "global-course",
                "ownership": "learnora",
                "organisation_id": None,
            })
        self.assertEqual(raised.exception.status_code, 403)

    def test_instructor_cannot_use_generic_course_creation_route(self):
        with self.assertRaises(HTTPException) as raised:
            courses._check_course_organisation_access(instructor(), "org-1")
        self.assertEqual(raised.exception.status_code, 403)


if __name__ == "__main__":
    unittest.main()
