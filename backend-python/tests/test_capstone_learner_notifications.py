import unittest
from unittest.mock import patch

from routers.internal_capstones import _notify_capstone_submission_status


class CapstoneLearnerNotificationTests(unittest.TestCase):
    @patch("services.notification_service.create_learner_notification_with_email")
    @patch("routers.internal_capstones.supabase")
    def test_review_notice_uses_submission_scoped_idempotency_key(self, supabase, notify):
        supabase.table.return_value.select.return_value.eq.return_value.limit.return_value.execute.side_effect = [
            type("Result", (), {"data": [{"course_id": "course-1"}]})(),
            type("Result", (), {"data": [{"title": "Data Analytics Foundations"}]})(),
        ]

        _notify_capstone_submission_status(
            {"id": "submission-1", "capstone_id": "capstone-1", "user_id": "learner-1"},
            "needs_review",
        )

        notify.assert_called_once()
        kwargs = notify.call_args.kwargs
        self.assertEqual(kwargs["user_id"], "learner-1")
        self.assertEqual(kwargs["event_key"], "course-capstone:submission-1:needs_review:v1")
        self.assertEqual(kwargs["action_url"], "/courses/course-1/capstone")
        self.assertIn("awaiting review", kwargs["title"].lower())

    @patch("services.notification_service.create_learner_notification_with_email")
    @patch("routers.internal_capstones.supabase")
    def test_final_outcome_includes_score_and_does_not_expose_private_artifacts(self, supabase, notify):
        supabase.table.return_value.select.return_value.eq.return_value.limit.return_value.execute.side_effect = [
            type("Result", (), {"data": [{"course_id": "course-2"}]})(),
            type("Result", (), {"data": [{"title": "Web Development"}]})(),
        ]

        _notify_capstone_submission_status(
            {"id": "submission-2", "capstone_id": "capstone-2", "user_id": "learner-2"},
            "failed",
            62.5,
        )

        kwargs = notify.call_args.kwargs
        self.assertEqual(kwargs["notification_type"], "course_capstone_failed")
        self.assertIn("62.5%", kwargs["body"])
        self.assertNotIn("repository_url", str(kwargs["data"]))
        self.assertEqual(kwargs["data"]["submission_id"], "submission-2")

    @patch("routers.internal_capstones.supabase")
    def test_technical_error_is_not_reported_as_learner_failure(self, supabase):
        _notify_capstone_submission_status(
            {"id": "submission-3", "capstone_id": "capstone-3", "user_id": "learner-3"},
            "error",
        )
        supabase.table.assert_not_called()


if __name__ == "__main__":
    unittest.main()
