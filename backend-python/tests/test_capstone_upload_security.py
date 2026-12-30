import io
import os
import unittest
import zipfile

from services.file_security import ScannerUnavailable, UnsafeUpload, scan_for_malware, validate_upload


def make_docx(extra_files=None):
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, "w") as archive:
        archive.writestr("[Content_Types].xml", "<Types/>")
        archive.writestr("word/document.xml", "<document/>")
        for name, value in (extra_files or {}).items():
            archive.writestr(name, value)
    return stream.getvalue()


class CapstoneUploadSecurityTests(unittest.TestCase):
    def test_accepts_minimal_structurally_valid_docx(self):
        self.assertEqual(
            validate_upload("brief.docx", make_docx()),
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        )

    def test_rejects_office_macro_payload(self):
        with self.assertRaises(UnsafeUpload):
            validate_upload("brief.docx", make_docx({"word/vbaProject.bin": b"macro"}))

    def test_rejects_embedded_active_objects(self):
        with self.assertRaises(UnsafeUpload):
            validate_upload("brief.docx", make_docx({"word/embeddings/oleObject1.bin": b"object"}))

    def test_rejects_external_document_relationships(self):
        relationships = b'<Relationships><Relationship TargetMode="External" Target="https://example.invalid"/></Relationships>'
        with self.assertRaises(UnsafeUpload):
            validate_upload("brief.docx", make_docx({"word/_rels/document.xml.rels": relationships}))

    def test_rejects_high_compression_ratio_archives(self):
        stream = io.BytesIO()
        with zipfile.ZipFile(stream, "w", compression=zipfile.ZIP_DEFLATED) as archive:
            archive.writestr("[Content_Types].xml", "<Types/>")
            archive.writestr("word/document.xml", "A" * 100_000)
        with self.assertRaises(UnsafeUpload):
            validate_upload("brief.docx", stream.getvalue())

    def test_malware_scanner_unconfigured_fails_closed(self):
        old_url = os.environ.pop("FILE_SCANNER_URL", None)
        old_token = os.environ.pop("FILE_SCANNER_TOKEN", None)
        try:
            with self.assertRaises(ScannerUnavailable):
                scan_for_malware(b"plain text")
        finally:
            if old_url is not None:
                os.environ["FILE_SCANNER_URL"] = old_url
            if old_token is not None:
                os.environ["FILE_SCANNER_TOKEN"] = old_token


if __name__ == "__main__":
    unittest.main()
