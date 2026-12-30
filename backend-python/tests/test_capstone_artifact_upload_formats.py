import json
import unittest

from services.file_security import UnsafeUpload, canonical_mime, validate_upload


class CapstoneArtifactUploadFormatTests(unittest.TestCase):
    def test_python_notebook_uses_server_controlled_mime_and_validates_structure(self):
        notebook = {
            "nbformat": 4,
            "nbformat_minor": 5,
            "cells": [{"cell_type": "code", "source": ["print(1 + 1)"], "outputs": [], "execution_count": None}],
        }
        payload = json.dumps(notebook).encode("utf-8")
        self.assertEqual(canonical_mime("analysis.ipynb"), "application/x-ipynb+json")
        self.assertEqual(validate_upload("analysis.ipynb", payload), "application/x-ipynb+json")

    def test_web_and_dashboard_source_formats_use_non_executable_text_mime(self):
        for filename in ("app.js", "component.tsx", "index.html", "styles.css"):
            self.assertEqual(canonical_mime(filename), "text/plain")
            with self.assertRaisesRegex(UnsafeUpload, "contains binary data"):
                validate_upload(filename, bytes([0]))
        self.assertEqual(canonical_mime("report.pbix"), "application/octet-stream")

    def test_web_source_files_are_rejected_when_binary(self):
        for filename in ("app.js", "component.tsx", "index.html", "styles.css"):
            with self.subTest(filename=filename):
                with self.assertRaisesRegex(UnsafeUpload, "contains binary data"):
                    validate_upload(filename, bytes([0]))

    def test_sql_file_is_accepted_as_utf8_text(self):
        payload = b"SELECT region, SUM(sales) FROM orders GROUP BY region;"
        self.assertEqual(canonical_mime("analysis.sql"), "text/x-sql")
        self.assertEqual(validate_upload("analysis.sql", payload), "text/x-sql")

    def test_invalid_notebook_structure_is_rejected(self):
        with self.assertRaisesRegex(UnsafeUpload, "valid Jupyter notebook structure"):
            validate_upload("broken.ipynb", b'{"nbformat":4,"cells":"invalid"}')


if __name__ == "__main__":
    unittest.main()
