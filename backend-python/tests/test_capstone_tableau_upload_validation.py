import io
import unittest
import zipfile

from services.file_security import UnsafeUpload, validate_upload


class TableauUploadValidationTests(unittest.TestCase):
    def test_accepts_tableau_workbook_xml(self):
        payload = b"<workbook><worksheets><worksheet name='Overview'/></worksheets></workbook>"
        self.assertEqual(validate_upload("overview.twb", payload), "application/xml")

    def test_accepts_tableau_packaged_workbook(self):
        stream = io.BytesIO()
        with zipfile.ZipFile(stream, "w") as archive:
            archive.writestr("workbook.twb", "<workbook/>")
            archive.writestr("Data/Extract.hyper", b"extract")
        self.assertEqual(validate_upload("overview.twbx", stream.getvalue()), "application/zip")

    def test_rejects_tableau_package_with_path_traversal(self):
        stream = io.BytesIO()
        with zipfile.ZipFile(stream, "w") as archive:
            archive.writestr("../outside.twb", "<workbook/>")
        with self.assertRaises(UnsafeUpload):
            validate_upload("unsafe.twbx", stream.getvalue())

    def test_rejects_non_xml_tableau_workbook(self):
        with self.assertRaises(UnsafeUpload):
            validate_upload("broken.twb", b"not XML\\x00")

    def test_rejects_xml_that_is_not_a_tableau_workbook(self):
        with self.assertRaisesRegex(UnsafeUpload, "workbook definition"):
            validate_upload("not-a-workbook.twb", b"<document><text>not a workbook</text></document>")

    def test_rejects_tableau_xml_entity_declarations(self):
        payload = b'<!DOCTYPE workbook [<!ENTITY x "expanded">]><workbook>&x;</workbook>'
        with self.assertRaises(UnsafeUpload):
            validate_upload("unsafe.twb", payload)


if __name__ == "__main__":
    unittest.main()
