import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch
from uuid import uuid4

from routers.internal_capstones import HumanReviewIn, review_capstone_submission


class CapstoneFinalisationRecoveryTests(unittest.TestCase):
    @patch("routers.internal_capstones.log_audit_event")
    @patch("routers.internal_capstones._sync_capstone_course_completion")
    @patch("routers.internal_capstones._notify_capstone_submission_status")
    @patch("routers.internal_capstones.supabase")
    def test_saved_final_decision_reconciles_processing_submission(
        self, supabase, notify, sync_completion, audit
    ):
        submission_id = str(uuid4())
        submission = {
            "id": submission_id,
            "capstone_id": str(uuid4()),
            "capstone_version_id": str(uuid4()),
            "user_id": str(uuid4()),
            "status": "processing",
        }

        submission_query = MagicMock()
        submission_query.select.return_value.eq.return_value.limit.return_value.execute.return_value.data = [
            submission
        ]
        final_query = MagicMock()
        final_query.select.return_value.eq.return_value.eq.return_value.limit.return_value.execute.return_value.data = [
            {"id": str(uuid4()), "score": 86.5, "passed": True}
        ]
        update_query = MagicMock()
        update_query.update.return_value.eq.return_value.in_.return_value.execute.return_value.data = [
            {"id": submission_id, "status": "passed"}
        ]
        supabase.table.side_effect = [submission_query, final_query, update_query]

        staff = SimpleNamespace(
            user_id=str(uuid4()),
            staff_id=str(uuid4()),
            email="reviewer@example.test",
        )
        body = HumanReviewIn(
            criterion_results=[{"criterion_key": "analysis", "score": 86.5, "evidence": ["The final evaluation was already saved."]}],
            feedback="Already recorded by the earlier review request.",
            override_reason="Reconcile the saved final decision after a response interruption.",
        )

        result = review_capstone_submission(submission_id, body, staff)

        self.assertTrue(result["success"])
        self.assertTrue(result["reconciled"])
        self.assertEqual(result["status"], "passed")
        self.assertEqual(result["score"], 86.5)
        notify.assert_called_once()
        self.assertEqual(notify.call_args.args[1], "passed")
        sync_completion.assert_called_once_with(submission)
        audit.assert_called_once()
        self.assertEqual(
            audit.call_args.kwargs["action"],
            "course_capstone_human_review_reconciled",
        )


if __name__ == "__main__":
    unittest.main()
