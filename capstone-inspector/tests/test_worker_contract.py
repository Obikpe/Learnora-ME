import os
import sys
import unittest
from pathlib import Path

os.environ.setdefault("CAPSTONE_STORAGE_HOST", "gihfupzvdpyrmynqgukz.supabase.co")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from worker import InspectionWorkerError, _validate_storage_url


class InspectorWorkerUrlTests(unittest.TestCase):
    def test_accepts_path_scoped_signed_storage_download(self):
        self.assertEqual(
            _validate_storage_url(
                "https://gihfupzvdpyrmynqgukz.supabase.co/storage/v1/object/sign/learnora-resources/quarantine/a.csv?token=abc",
                "/storage/v1/object/sign/learnora-resources/",
            ),
            "quarantine/a.csv",
        )

    def test_accepts_path_scoped_signed_storage_upload(self):
        self.assertEqual(
            _validate_storage_url(
                "https://gihfupzvdpyrmynqgukz.supabase.co/storage/v1/object/upload/sign/learnora-resources/clean/a.csv?token=abc",
                "/storage/v1/object/upload/sign/learnora-resources/",
            ),
            "clean/a.csv",
        )

    def test_rejects_external_host(self):
        with self.assertRaises(InspectionWorkerError):
            _validate_storage_url(
                "https://attacker.example/storage/v1/object/sign/learnora-resources/a.csv?token=abc",
                "/storage/v1/object/sign/learnora-resources/",
            )

    def test_rejects_missing_signed_token(self):
        with self.assertRaises(InspectionWorkerError):
            _validate_storage_url(
                "https://gihfupzvdpyrmynqgukz.supabase.co/storage/v1/object/sign/learnora-resources/a.csv",
                "/storage/v1/object/sign/learnora-resources/",
            )

    def test_rejects_path_traversal_in_signed_url(self):
        with self.assertRaises(InspectionWorkerError):
            _validate_storage_url(
                "https://gihfupzvdpyrmynqgukz.supabase.co/storage/v1/object/sign/learnora-resources/%2e%2e/private?token=abc",
                "/storage/v1/object/sign/learnora-resources/",
            )

    def test_rejects_fragment_and_unexpected_query_parameters(self):
        for url in (
            "https://gihfupzvdpyrmynqgukz.supabase.co/storage/v1/object/sign/learnora-resources/a.csv?token=abc#fragment",
            "https://gihfupzvdpyrmynqgukz.supabase.co/storage/v1/object/sign/learnora-resources/a.csv?token=abc&redirect=https://attacker.example",
        ):
            with self.assertRaises(InspectionWorkerError):
                _validate_storage_url(url, "/storage/v1/object/sign/learnora-resources/")

    def test_rejects_wrong_storage_operation(self):
        with self.assertRaises(InspectionWorkerError):
            _validate_storage_url(
                "https://gihfupzvdpyrmynqgukz.supabase.co/storage/v1/object/public/learnora-resources/a.csv?token=abc",
                "/storage/v1/object/sign/learnora-resources/",
            )


if __name__ == "__main__":
    unittest.main()
