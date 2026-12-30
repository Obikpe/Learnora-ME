import os
import unittest
from pathlib import Path
from unittest.mock import patch

os.environ.setdefault("APP_ENV", "development")
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "unit-test-service-key")

from fastapi import HTTPException

from routers.internal_capstones import (
    _capstone_clean_storage_path,
    _practice_clean_storage_path,
    _require_capstone_inspector,
    _storage_signed_url,
)


class CapstoneInspectionApiTests(unittest.TestCase):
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
