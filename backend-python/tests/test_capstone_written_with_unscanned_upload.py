import json
import unittest
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

from routers.internal_capstones import process_capstone_evaluation_queue


def query_with(data):
    query = MagicMock()
    for method in ("select", "eq", "in_", "order", "limit", "update", "insert"):
        getattr(query, method).return_value = query
    query.execute.return_value.data = data
    return query


class CapstoneWrittenWithUnscannedUploadTests(unittest.IsolatedAsyncioTestCase):
    @patch.dict("os.environ", {"CRON_SECRET": "c" * 48}, clear=False)
    @patch("routers.internal_capstones._notify_capstone_submission_status")
    @patch("routers.internal_capstones.generate", new_callable=AsyncMock)
    @patch("routers.internal_capstones.can_send_file_evidence_to_ai", return_value=False)
    @patch("routers.internal_capstones.supabase")
    async def test_ai_receives_only_written_response_then_submission_enters_staff_review(
        self, supabase, file_evidence_enabled, generate, notify
    ):
        submission_id = str(uuid4())
        version_id = str(uuid4())
        learner_text = "I compared monthly sales and identified a regional decline."
        private_file_name = "confidential-unscanned.xlsx"
        submission = {
            "id": submission_id,
            "capstone_id": str(uuid4()),
            "capstone_version_id": version_id,
            "user_id": str(uuid4()),
            "text_response": learner_text,
            "repository_url": None,
            "live_url": None,
            "source_commit_sha": None,
            "status": "submitted",
        }
        rubric = [{
            "criterion_key": "analysis",
            "title": "Analysis",
            "description": "Explain the sales findings.",
            "weight": 100,
            "scoring_guide": {},
            "evidence_requirements": ["A supported finding"],
            "order_index": 0,
        }]
        ai_response = {
            "confidence": 0.9,
            "criterion_results": [{
                "criterion_key": "analysis",
                "score": 80,
                "evidence": [learner_text],
            }],
            "feedback": "The response identifies a relevant sales trend.",
            "limitations": ["The attached workbook was not inspected."],
        }
        generate.return_value = {
            "status": "success",
            "model": "test-free-model",
            "content": json.dumps(ai_response),
        }
        supabase.table.side_effect = [
            query_with([]),                         # stale processing/error rows
            query_with([submission]),                # next submitted item
            query_with([submission]),                # claim submission
            query_with([{
                "id": version_id,
                "version": 1,
                "title": "Regional Sales Analysis",
                "brief_markdown": "Analyse sales trends and explain the findings.",
                "project_type": "data_analytics",
                "submission_requirements": {},
                "passing_score": 70,
            }]),
            query_with(rubric),                      # rubric
            query_with([{"id": str(uuid4()), "upload_id": str(uuid4())}]),  # attachment link only
            query_with([{"id": str(uuid4())}]),       # save AI evaluation
            query_with([{"id": submission_id, "status": "needs_review"}]), # final queue state
        ]

        result = await process_capstone_evaluation_queue("Bearer " + "c" * 48)

        self.assertTrue(result["success"])
        self.assertEqual(result["status"], "needs_review")
        file_evidence_enabled.assert_called_once()
        generate.assert_awaited_once()
        user_message = generate.call_args.args[1][-1]["content"]
        assessment_payload = json.loads(user_message)
        evidence = assessment_payload["learner_submission_and_verified_artefact_evidence"]
        self.assertEqual(evidence, learner_text)
        self.assertNotIn(private_file_name, user_message)
        self.assertNotIn("confidential", user_message)
        evaluation_insert = supabase.table.call_args_list[-2]
        self.assertEqual(evaluation_insert.args[0], "course_capstone_evaluations")
        self.assertEqual(evaluation_insert.kwargs if evaluation_insert.kwargs else {}, {})
        notify.assert_called_once()
        self.assertEqual(notify.call_args.args[1], "needs_review")

    @patch.dict("os.environ", {"CRON_SECRET": "d" * 48}, clear=False)
    @patch("routers.internal_capstones._notify_capstone_submission_status")
    @patch("routers.internal_capstones.generate", new_callable=AsyncMock)
    @patch("routers.internal_capstones.can_send_file_evidence_to_ai", return_value=False)
    @patch("routers.internal_capstones.supabase")
    async def test_unscanned_upload_without_written_response_goes_directly_to_staff_review(
        self, supabase, file_evidence_enabled, generate, notify
    ):
        submission_id = str(uuid4())
        submission = {
            "id": submission_id,
            "capstone_id": str(uuid4()),
            "capstone_version_id": str(uuid4()),
            "user_id": str(uuid4()),
            "text_response": None,
            "repository_url": None,
            "live_url": None,
            "source_commit_sha": None,
            "status": "submitted",
        }
        supabase.table.side_effect = [
            query_with([]),
            query_with([submission]),
            query_with([submission]),
            query_with([{
                "id": submission["capstone_version_id"],
                "version": 1,
                "title": "Regional Sales Analysis",
                "brief_markdown": "Analyse sales trends and explain the findings.",
                "project_type": "data_analytics",
                "submission_requirements": {},
                "passing_score": 70,
            }]),
            query_with([{
                "criterion_key": "analysis",
                "title": "Analysis",
                "description": "Explain the findings.",
                "weight": 100,
                "scoring_guide": {},
                "evidence_requirements": [],
                "order_index": 0,
            }]),
            query_with([{"id": str(uuid4()), "upload_id": str(uuid4())}]),
            query_with([{"id": submission_id, "status": "needs_review"}]),
        ]

        result = await process_capstone_evaluation_queue("Bearer " + "d" * 48)

        self.assertEqual(result["status"], "needs_review")
        generate.assert_not_awaited()
        notify.assert_called_once()
        self.assertEqual(notify.call_args.args[1], "needs_review")


if __name__ == "__main__":
    unittest.main()
