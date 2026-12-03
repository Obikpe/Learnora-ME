"""Tests for confirmed track-level tutor assignment workflow."""
import os
import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")
os.environ.setdefault("JWT_SECRET", "unit-test-jwt-secret-at-least-32-characters")

from fastapi import HTTPException
from routers import cohort_learning


def query_with(data=None, upsert_data=None):
    query = MagicMock()
    for method in ("select", "eq", "in_", "limit", "order", "update", "upsert", "insert"):
        getattr(query, method).return_value = query
    query.execute.return_value = SimpleNamespace(data=data or [])
    if upsert_data is not None:
        query.execute.return_value = SimpleNamespace(data=upsert_data)
    return query


class CohortTrackTutorTests(unittest.TestCase):
    def setUp(self):
        self.context = SimpleNamespace(user_id="manager-1")
        self.tutor_id = "11111111-1111-4111-8111-111111111111"
        self.body = cohort_learning.TrackTutorAssignmentIn(tutor_user_id=self.tutor_id)
        self.option = query_with([{"id": "track-option-1"}])
        self.membership = query_with([{"id": "member-1", "role": "instructor", "status": "active"}])

    def invoke(self, queries, body=None):
        db = MagicMock()
        db.table.side_effect = lambda _name: queries.pop(0)
        with patch.object(cohort_learning, "_scope"), patch.object(
            cohort_learning, "_cohort", return_value={"id": "cohort-1", "organisation_id": "org-1"}
        ), patch.object(cohort_learning, "supabase", db):
            return cohort_learning.assign_tutor_to_track(
                "org-1", "cohort-1", "track-1", body or self.body, self.context
            )

    def test_new_tutor_assignment_is_saved_when_no_confirmation_is_needed(self):
        current = query_with([])
        other = query_with([])
        saved = query_with([{"id": "assignment-1", "status": "active"}])
        result = self.invoke([self.option, self.membership, current, other, saved])
        self.assertTrue(result["success"])
        self.assertFalse(result["confirmation_required"])
        payload = saved.insert.call_args.args[0]
        self.assertEqual(payload["organisation_id"], "org-1")
        self.assertEqual(payload["cohort_id"], "cohort-1")
        self.assertEqual(payload["track_id"], "track-1")
        self.assertEqual(payload["tutor_user_id"], self.tutor_id)

    def test_existing_tutor_on_track_requires_explicit_confirmation(self):
        current = query_with([{"id": "existing-assignment", "tutor_user_id": "other-tutor"}])
        other = query_with([])
        existing_users = query_with([{"id": "other-tutor", "name": "Existing tutor"}])
        result = self.invoke([self.option, self.membership, current, other, existing_users])
        self.assertFalse(result["success"])
        self.assertTrue(result["confirmation_required"])
        self.assertEqual(result["warnings"][0]["type"], "track_already_has_tutor")

    def test_instructor_already_teaching_another_track_requires_confirmation(self):
        current = query_with([])
        other = query_with([{"cohort_id": "cohort-1", "track_id": "track-other"}])
        track_names = query_with([{"id": "track-other", "name": "Track Other"}])
        result = self.invoke([self.option, self.membership, current, other, track_names])
        self.assertTrue(result["confirmation_required"])
        self.assertEqual(result["warnings"][0]["type"], "tutor_already_teaches_other_tracks")

    def test_confirmation_allows_additional_track_assignment(self):
        body = cohort_learning.TrackTutorAssignmentIn(
            tutor_user_id=self.tutor_id,
            confirm_additional_assignment=True,
        )
        current = query_with([])
        other = query_with([{"cohort_id": "cohort-1", "track_id": "track-other"}])
        track_names = query_with([{"id": "track-other", "name": "Track Other"}])
        saved = query_with([{"id": "assignment-2", "status": "active"}])
        result = self.invoke([self.option, self.membership, current, other, track_names, saved], body)
        self.assertTrue(result["success"])
        self.assertFalse(result["confirmation_required"])

    def test_instructor_workspace_returns_track_roster_without_legacy_course_rows(self):
        membership = query_with([{"organisation_id": "org-1", "role": "instructor", "status": "active"}])
        organisations = query_with([{"id": "org-1", "name": "Example Org", "is_active": True}])
        legacy_rows = query_with([])
        track_rows = query_with([])
        roster = [{
            "cohort": {"id": "cohort-1", "name": "Cohort One"},
            "track": {"id": "track-1", "name": "Analytics"},
            "learner_count": 1,
            "learners": [{"member_id": "member-1", "name": "Learner"}],
            "course_count": 1,
            "courses": [{"id": "course-1", "title": "Analytics Basics"}],
        }]
        db = MagicMock()
        db.table.side_effect = [membership, organisations, legacy_rows, track_rows]
        user = SimpleNamespace(id="11111111-1111-4111-8111-111111111111", account_type="individual")
        with patch.object(cohort_learning, "supabase", db), patch.object(
            cohort_learning, "_load_instructor_track_rosters",
            return_value=({("cohort-1", "track-1")}, roster),
        ):
            result = cohort_learning.my_instructor_assignments(user)
        self.assertEqual(result["assignments"], [])
        self.assertEqual(result["track_assignments"], roster)

    def test_non_instructor_members_cannot_be_assigned_as_tutors(self):
        self.membership.execute.return_value = SimpleNamespace(data=[])
        with patch.object(cohort_learning, "_scope"), patch.object(
            cohort_learning, "_cohort", return_value={"id": "cohort-1", "organisation_id": "org-1"}
        ), patch.object(cohort_learning, "supabase", MagicMock(table=MagicMock(side_effect=[self.option, self.membership]))):
            with self.assertRaises(HTTPException) as raised:
                cohort_learning.assign_tutor_to_track("org-1", "cohort-1", "track-1", self.body, self.context)
        self.assertEqual(raised.exception.status_code, 400)


if __name__ == "__main__":
    unittest.main()
