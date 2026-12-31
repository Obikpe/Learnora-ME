import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch
from uuid import uuid4

from routers.internal_capstones import list_capstone_review_queue


class CapstoneStaffReviewQueueTests(unittest.TestCase):
    @staticmethod
    def query_with(rows):
        query = MagicMock()
        for method in ("select", "in_", "eq", "order", "limit"):
            getattr(query, method).return_value = query
        query.execute.return_value.data = rows
        return query

    @patch("routers.internal_capstones.supabase")
    def test_queue_includes_brief_rubric_guidance_and_verified_files(self, supabase):
        submission_id = str(uuid4())
        version_id = str(uuid4())
        capstone_id = str(uuid4())
        course_id = str(uuid4())
        upload_id = str(uuid4())

        queries = [
            self.query_with([{
                "id": submission_id,
                "capstone_id": capstone_id,
                "capstone_version_id": version_id,
                "user_id": str(uuid4()),
                "submission_number": 1,
                "status": "needs_review",
                "text_response": "I cleaned the dataset and compared regional sales.",
                "submitted_at": "2026-12-30T10:00:00+00:00",
            }]),
            self.query_with([{
                "id": version_id,
                "title": "Regional Sales Analysis",
                "brief_markdown": "Analyse the supplied sales dataset and explain the recommendations.",
                "submission_requirements": {"files": ["analysis.xlsx"], "text_response": True},
                "passing_score": 70,
                "project_type": "data_analytics",
                "version": 2,
                "capstone_id": capstone_id,
            }]),
            self.query_with([{"id": capstone_id, "course_id": course_id}]),
            self.query_with([{"id": course_id, "title": "Data Analytics Foundations"}]),
            self.query_with([{
                "capstone_version_id": version_id,
                "criterion_key": "analysis",
                "title": "Analysis quality",
                "description": "Uses appropriate methods and explains findings.",
                "weight": 40,
                "scoring_guide": {"excellent": "Clear, accurate, well-supported analysis."},
                "evidence_requirements": ["A reproducible calculation", "A supported finding"],
                "order_index": 0,
            }]),
            self.query_with([{
                "id": str(uuid4()),
                "submission_id": submission_id,
                "evaluator_kind": "ai",
                "score": 82.5,
                "confidence": 0.84,
                "criterion_results": [{"criterion_key": "analysis", "score": 82.5}],
                "feedback": "Preliminary assessment only.",
                "limitations": ["Workbook calculations were not executed."],
                "status": "needs_review",
                "created_at": "2026-12-30T10:05:00+00:00",
            }]),
            self.query_with([{"submission_id": submission_id, "upload_id": upload_id}]),
            self.query_with([{
                "id": upload_id,
                "file_name": "analysis.xlsx",
                "content_type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                "byte_size": 4096,
                "scan_status": "queued",
                "storage_path": "capstone-quarantine/user/version/analysis.xlsx",
                "clean_storage_path": None,
                "storage_bucket": "learnora-resources",
            }]),
        ]
        supabase.table.side_effect = queries
        supabase.storage.from_.return_value.create_signed_url.return_value = {
            "data": {"signedUrl": "https://storage.example.test/signed/analysis.xlsx"}
        }

        result = list_capstone_review_queue(SimpleNamespace(user_id=str(uuid4())))

        self.assertTrue(result["success"])
        self.assertEqual(len(result["submissions"]), 1)
        item = result["submissions"][0]
        self.assertIn("Analyse the supplied sales dataset", item["capstone_brief"])
        self.assertEqual(item["submission_requirements"]["files"], ["analysis.xlsx"])
        self.assertEqual(item["passing_score"], 70)
        self.assertEqual(item["rubric"][0]["scoring_guide"]["excellent"], "Clear, accurate, well-supported analysis.")
        self.assertEqual(item["rubric"][0]["evidence_requirements"], ["A reproducible calculation", "A supported finding"])
        self.assertEqual(item["ai_assessment"]["score"], 82.5)
        self.assertEqual(item["attachments"][0]["scan_status"], "queued")
        self.assertEqual(item["attachments"][0]["download_url"], "https://storage.example.test/signed/analysis.xlsx")
        self.assertNotIn("clean_storage_path", item["attachments"][0])
        self.assertNotIn("storage_bucket", item["attachments"][0])


if __name__ == "__main__":
    unittest.main()
