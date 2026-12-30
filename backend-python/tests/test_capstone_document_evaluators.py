import io
import unittest
import zipfile

from defusedxml.common import DefusedXmlException
from services.capstone_document_evaluators import inspect_document


class CapstoneDocumentEvaluatorTests(unittest.TestCase):
    def test_markdown_written_submission_extracts_structure_and_text(self):
        result = inspect_document(
            "business-plan.md",
            b"# Executive Summary\nA plan for a local service.\n\n## Market\nTarget customers are small firms.",
        )
        self.assertEqual(result["specialist"], "written_document_static_v1")
        self.assertEqual(result["evidence"]["heading_count"], 2)
        self.assertIn("Target customers", result["evidence"]["text_excerpt"])

    def test_docx_extracts_text_without_running_embedded_content(self):
        stream = io.BytesIO()
        document = b'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Business strategy</w:t></w:r></w:p></w:body></w:document>'
        with zipfile.ZipFile(stream, "w") as archive:
            archive.writestr("word/document.xml", document)
        result = inspect_document("strategy.docx", stream.getvalue())
        self.assertEqual(result["specialist"], "report_document_static_v1")
        self.assertIn("Business strategy", result["evidence"]["extracted_text"])
        self.assertTrue(result["requires_human_visual_review"])

    def test_pptx_extracts_slide_text_and_requires_visual_review(self):
        stream = io.BytesIO()
        slide = b'<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:t>Campaign results</a:t></p:sld>'
        with zipfile.ZipFile(stream, "w") as archive:
            archive.writestr("ppt/slides/slide1.xml", slide)
        result = inspect_document("campaign.pptx", stream.getvalue())
        self.assertEqual(result["specialist"], "presentation_document_static_v1")
        self.assertIn("Campaign results", result["evidence"]["extracted_text"])
        self.assertTrue(result["requires_human_visual_review"])

    def test_pdf_is_not_misrepresented_as_text_inspected(self):
        result = inspect_document("portfolio.pdf", b"%PDF-1.7 fake but signature-valid")
        self.assertEqual(result["specialist"], "visual_document_review_v1")
        self.assertTrue(result["requires_human_visual_review"])
        self.assertIn("not extracted", result["limitations"][0])

    def test_rejects_zip_path_traversal(self):
        stream = io.BytesIO()
        with zipfile.ZipFile(stream, "w") as archive:
            archive.writestr("../outside.xml", "<root>unsafe</root>")
            archive.writestr("word/document.xml", "<root>safe text</root>")
        with self.assertRaises(ValueError):
            inspect_document("safe.docx", stream.getvalue())

    def test_rejects_xml_entity_expansion_payload(self):
        stream = io.BytesIO()
        payload = b'<!DOCTYPE root [<!ENTITY secret "expanded">]><w:document xmlns:w="urn:test"><w:body><w:p><w:r><w:t>&secret;</w:t></w:r></w:p></w:body></w:document>'
        with zipfile.ZipFile(stream, "w") as archive:
            archive.writestr("word/document.xml", payload)
        with self.assertRaises(DefusedXmlException):
            inspect_document("unsafe.docx", stream.getvalue())

    def test_rejects_duplicate_archive_paths(self):
        stream = io.BytesIO()
        with zipfile.ZipFile(stream, "w") as archive:
            archive.writestr("word/document.xml", "<root>one</root>")
            archive.writestr("word/document.xml", "<root>two</root>")
        with self.assertRaises(ValueError):
            inspect_document("duplicate.docx", stream.getvalue())
        self.assertNotIn("unsafe", result["evidence"]["extracted_text"])


if __name__ == "__main__":
    unittest.main()
