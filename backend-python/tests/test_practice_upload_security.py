"""Regression tests for Practice Lab upload content validation."""
import io
import unittest
import zipfile
from unittest.mock import patch

from services.file_security import ScannerUnavailable, UnsafeUpload, canonical_mime, scan_for_malware, sha256_hex, validate_upload


class PracticeUploadValidationTests(unittest.TestCase):
    def test_server_uses_canonical_mime_not_browser_claim(self):
        self.assertEqual(canonical_mime("analysis.xlsx"), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        with self.assertRaises(UnsafeUpload):
            canonical_mime("payload.html")

    def test_rejects_pdf_extension_with_non_pdf_content(self):
        with self.assertRaises(UnsafeUpload):
            validate_upload("report.pdf", b"<html><script>alert(1)</script></html>")

    def test_accepts_csv_as_utf8_text(self):
        self.assertEqual(validate_upload("sales.csv", "region,sales\nLagos,120\n".encode()), "text/csv")

    def test_rejects_binary_data_disguised_as_python(self):
        with self.assertRaises(UnsafeUpload):
            validate_upload("payload.py", b"print('ok')\x00\xff")

    def test_rejects_malformed_jupyter_notebook(self):
        with self.assertRaises(UnsafeUpload):
            validate_upload("analysis.ipynb", b'{"cells": "not-a-list", "nbformat": 4}')

    def test_rejects_deeply_nested_json_without_crashing(self):
        nested = (b'{"a":' * 1500) + b"0" + (b"}" * 1500)
        with self.assertRaises(UnsafeUpload):
            validate_upload("nested.json", nested)

    def test_accepts_structurally_valid_notebook_json(self):
        notebook = b'{"cells": [], "metadata": {}, "nbformat": 4, "nbformat_minor": 5}'
        self.assertEqual(validate_upload("analysis.ipynb", notebook), "application/x-ipynb+json")

    def test_rejects_zip_path_traversal(self):
        output = io.BytesIO()
        with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive:
            archive.writestr("../outside.txt", "not safe to extract")
        with self.assertRaises(UnsafeUpload):
            validate_upload("submission.zip", output.getvalue())

    def test_rejects_office_macro_payloads(self):
        output = io.BytesIO()
        with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive:
            archive.writestr("[Content_Types].xml", "<Types/>")
            archive.writestr("xl/workbook.xml", "<workbook/>")
            archive.writestr("xl/vbaProject.bin", b"macro payload")
        with self.assertRaises(UnsafeUpload):
            validate_upload("report.xlsx", output.getvalue())

    def test_rejects_archive_bomb_ratio(self):
        output = io.BytesIO()
        with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive:
            archive.writestr("large.txt", "A" * 2_000_000)
        with self.assertRaises(UnsafeUpload):
            validate_upload("submission.zip", output.getvalue())

    def test_sha256_is_stable(self):
        self.assertEqual(sha256_hex(b"learnora"), sha256_hex(b"learnora"))
        self.assertEqual(len(sha256_hex(b"learnora")), 64)

    @patch.dict("os.environ", {"FILE_SCANNER_URL": "https://scanner.example", "FILE_SCANNER_TOKEN": "unit-test-secret"})
    @patch("services.file_security.httpx.post")
    def test_malware_verdict_blocks_the_upload(self, post):
        post.return_value.status_code = 200
        post.return_value.json.return_value = {"status": "infected"}
        with self.assertRaises(UnsafeUpload):
            scan_for_malware(b"test payload")

    @patch.dict("os.environ", {"FILE_SCANNER_URL": "https://scanner.example", "FILE_SCANNER_TOKEN": "unit-test-secret"})
    @patch("services.file_security.httpx.post")
    def test_clean_verdict_allows_the_file_to_continue(self, post):
        post.return_value.status_code = 200
        post.return_value.json.return_value = {"status": "clean"}
        scan_for_malware(b"test payload")

    @patch.dict("os.environ", {"FILE_SCANNER_URL": "https://scanner.example", "FILE_SCANNER_TOKEN": "unit-test-secret"})
    @patch("services.file_security.time.sleep")
    @patch("services.file_security.httpx.post")
    def test_scanner_retries_transient_unavailability(self, post, sleep):
        unavailable = type("Response", (), {"status_code": 503})()
        clean = type("Response", (), {"status_code": 200, "json": lambda self: {"status": "clean"}})()
        post.side_effect = [unavailable, clean]
        scan_for_malware(b"test payload")
        self.assertEqual(post.call_count, 2)
        sleep.assert_called_once_with(2)

    @patch.dict("os.environ", {}, clear=True)
    def test_missing_scanner_configuration_fails_closed(self):
        with self.assertRaises(ScannerUnavailable):
            scan_for_malware(b"test payload")


if __name__ == "__main__":
    unittest.main()
