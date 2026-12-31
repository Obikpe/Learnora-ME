import os
import unittest
from pathlib import Path
from unittest.mock import patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")

from fastapi import HTTPException

from routers.capstones import _capstone_upload_is_attachable
from routers.internal_capstones import (
    _capstone_clean_storage_path,
    _practice_clean_storage_path,
    _require_capstone_inspector,
    _storage_signed_url,
    _capstone_has_ai_assessable_evidence,
)


class CapstoneInspectionApiTests(unittest.TestCase):
    def test_written_response_can_be_assessed_without_unscanned_files_for_any_project_type(self):
        self.assertTrue(_capstone_has_ai_assessable_evidence(
            "I analysed the regional sales trends and explain my recommendations.",
            [],
        ))

    def test_empty_written_response_without_inspected_artifacts_requires_staff_review(self):
        self.assertFalse(_capstone_has_ai_assessable_evidence("", []))
        self.assertFalse(_capstone_has_ai_assessable_evidence("   ", []))

    def test_verified_artifact_evidence_can_be_assessed_without_written_response(self):
        self.assertTrue(_capstone_has_ai_assessable_evidence(
            "",
            [{"file_name": "analysis.csv", "specialist": "dataset_csv_v1"}],
        ))
    def test_browser_checked_queued_upload_can_be_attached_for_staff_review(self):
        self.assertTrue(_capstone_upload_is_attachable({
            "scan_status": "queued",
            "inspection_version": None,
            "inspection_report": None,
        }))

    def test_clean_upload_requires_a_trusted_inspection_report(self):
        self.assertTrue(_capstone_upload_is_attachable({
            "scan_status": "clean",
            "inspection_version": "learnora-capstone-inspector-v1",
            "inspection_report": {"specialist": "report_document_static_v1"},
        }))
        self.assertFalse(_capstone_upload_is_attachable({
            "scan_status": "clean",
            "inspection_version": None,
            "inspection_report": None,
        }))

    def test_in_progress_or_rejected_upload_cannot_be_attached(self):
        for status in ("pending", "scanning", "rejected", "error"):
            with self.subTest(status=status):
                self.assertFalse(_capstone_upload_is_attachable({"scan_status": status}))

    def test_fastapi_upload_routes_never_parse_or_scan_file_bytes(self):
        root = Path(__file__).resolve().parents[1]
        for relative in (
            "routers/capstones.py",
            "routers/evidence.py",
            "routers/internal_capstones.py",
        ):
            source = (root / relative).read_text(encoding="utf-8")
            for forbidden in (
                "scan_for_malware(",
                "validate_upload(",
                "inspect_capstone_artifact(",
                ".download(",
            ):
                with self.subTest(router=relative, operation=forbidden):
                    self.assertNotIn(forbidden, source)

    def test_inspector_authentication_fails_closed_without_a_long_secret(self):
        with patch.dict(os.environ, {"CAPSTONE_INSPECTOR_TOKEN": "short"}, clear=False):
            with self.assertRaises(HTTPException) as raised:
                _require_capstone_inspector("Bearer short")
        self.assertEqual(raised.exception.status_code, 401)

    def test_inspector_authentication_requires_exact_bearer_secret(self):
        token = "x" * 48
        with patch.dict(os.environ, {"CAPSTONE_INSPECTOR_TOKEN": token}, clear=False):
            _require_capstone_inspector(f"Bearer {token}")
            with self.assertRaises(HTTPException):
                _require_capstone_inspector(f"Bearer {token}wrong")

    def test_clean_storage_path_is_server_derived_and_filename_sanitised(self):
        path = _capstone_clean_storage_path({
            "id": "upload-id",
            "user_id": "learner-id",
            "capstone_version_id": "version-id",
            "file_name": "../../report final.docx",
        })
        self.assertEqual(
            path,
            "capstone-submissions/learner-id/version-id/upload-id-.._.._report_final.docx",
        )

    def test_staff_resource_clean_path_uses_version_scoped_resource_prefix(self):
        path = _capstone_clean_storage_path({
            "id": "upload-id",
            "user_id": "staff-user-id",
            "capstone_version_id": "version-id",
            "file_name": "dataset.csv",
            "upload_kind": "staff_resource",
        })
        self.assertEqual(path, "capstone-resources/version-id/upload-id-dataset.csv")

    def test_practice_lab_clean_path_is_scoped_to_learner_and_project(self):
        path = _practice_clean_storage_path({
            "id": "upload-id",
            "user_id": "learner-id",
            "project_id": "project-id",
            "file_name": "analysis notebook.ipynb",
        })
        self.assertEqual(
            path,
            "practice-submissions/learner-id/project-id/upload-id-analysis_notebook.ipynb",
        )

    def test_signed_url_supports_supabase_response_shapes(self):
        self.assertEqual(
            _storage_signed_url({"data": {"signedUrl": "https://storage.example/signed"}}),
            "https://storage.example/signed",
        )
        self.assertEqual(
            _storage_signed_url({"signed_url": "https://storage.example/upload"}),
            "https://storage.example/upload",
        )


if __name__ == "__main__":
    unittest.main()
