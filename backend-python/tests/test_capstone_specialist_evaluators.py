import io
import json
import unittest
import zipfile

from services.capstone_specialist_evaluators import inspect_capstone_artifact


class CapstoneSpecialistEvaluatorTests(unittest.TestCase):
    def test_csv_adapter_profiles_rows_without_executing_content(self):
        result = inspect_capstone_artifact(
            "sales.csv", "text/csv",
            b"region,sales\nNorth,10\nSouth,\nNorth,10\n",
        )
        self.assertEqual(result["specialist"], "dataset_csv_v1")
        self.assertEqual(result["evidence"]["inspected_rows"], 3)
        self.assertEqual(result["evidence"]["missing_values_by_column"]["sales"], 1)
        self.assertEqual(result["evidence"]["duplicate_rows_in_sample"], 1)

    def test_python_adapter_reports_syntax_without_execution(self):
        result = inspect_capstone_artifact(
            "analysis.py", "text/x-python",
            b"def calculate_total(values):\n    return sum(values)\n",
        )
        self.assertEqual(result["specialist"], "python_static_code_v1")
        self.assertTrue(result["evidence"]["syntax_valid"])
        self.assertIn("calculate_total", result["evidence"]["function_names"])

    def test_invalid_python_is_not_executed_or_treated_as_pass(self):
        result = inspect_capstone_artifact("broken.py", "text/x-python", b"def broken(:\n")
        self.assertFalse(result["evidence"]["syntax_valid"])
        self.assertTrue(result["evidence"]["syntax_error"])

    def test_sql_adapter_extracts_query_structure_without_database_access(self):
        result = inspect_capstone_artifact(
            "analysis.sql", "text/x-sql",
            b"WITH totals AS (SELECT region, SUM(sales) AS amount FROM orders GROUP BY region) SELECT * FROM totals WHERE amount > 0;",
        )
        self.assertEqual(result["specialist"], "sql_static_query_v1")
        self.assertIn("orders", result["evidence"]["referenced_table_names"])
        self.assertEqual(result["evidence"]["join_count"], 0)
        self.assertEqual(result["evidence"]["group_by_count"], 1)

    def test_notebook_adapter_extracts_code_and_markdown_without_outputs(self):
        notebook = {
            "nbformat": 4,
            "cells": [
                {"cell_type": "markdown", "source": ["# Sales analysis\n", "Clean and inspect the data."]},
                {"cell_type": "code", "source": ["import pandas as pd\n", "def summarise(values):\n", "    return values.mean()"], "outputs": [{"output_type": "stream", "text": ["SECRET OUTPUT"]}]},
            ],
        }
        result = inspect_capstone_artifact("analysis.ipynb", "application/x-ipynb+json", json.dumps(notebook).encode())
        self.assertEqual(result["specialist"], "python_notebook_static_v1")
        self.assertEqual(result["evidence"]["code_cell_count"], 1)
        self.assertIn("pandas", result["evidence"]["imports"])
        self.assertIn("summarise", result["evidence"]["function_names"])
        self.assertEqual(result["evidence"]["markdown_headings"], ["Sales analysis"])
        self.assertNotIn("SECRET OUTPUT", json.dumps(result))

    def test_notebook_adapter_rejects_invalid_notebook_structure(self):
        with self.assertRaisesRegex(ValueError, "valid cell list"):
            inspect_capstone_artifact("broken.ipynb", "application/x-ipynb+json", b'{"nbformat":4,"cells":"invalid"}')

    def test_html_adapter_extracts_basic_web_signals(self):
        result = inspect_capstone_artifact(
            "index.html", "text/html",
            b"<html><head><title>Portfolio</title></head><body><h1>Work</h1><a href='/about'>About</a></body></html>",
        )
        self.assertEqual(result["specialist"], "web_project_static_v1")
        self.assertEqual(result["evidence"]["title"], "Portfolio")
        self.assertEqual(result["evidence"]["heading_count"], 1)

    def test_pbix_adapter_extracts_report_structure_and_requires_visual_review(self):
        stream = io.BytesIO()
        layout = {"sections": [{"displayName": "Overview", "visualContainers": [{"config": json.dumps({"singleVisual": {"visualType": "barChart"}})}]}]}
        with zipfile.ZipFile(stream, "w") as archive:
            archive.writestr("Report/Layout", json.dumps(layout))
            archive.writestr("DataModelSchema", "{}")
        result = inspect_capstone_artifact("report.pbix", "application/octet-stream", stream.getvalue())
        self.assertEqual(result["specialist"], "power_bi_dashboard_static_v1")
        self.assertEqual(result["evidence"]["visual_count"], 1)
        self.assertTrue(result["requires_human_visual_review"])

    def test_zip_mixed_project_inspects_dataset_and_business_report(self):
        document = io.BytesIO()
        document_xml = b'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Market strategy</w:t></w:r></w:p></w:body></w:document>'
        with zipfile.ZipFile(document, "w") as word:
            word.writestr("word/document.xml", document_xml)
        project = io.BytesIO()
        with zipfile.ZipFile(project, "w") as archive:
            archive.writestr("data/sales.csv", "region,sales\nNorth,10\nSouth,20")
            archive.writestr("reports/strategy.docx", document.getvalue())
        result = inspect_capstone_artifact("mixed-project.zip", "application/zip", project.getvalue())
        self.assertEqual(result["specialist"], "mixed_project_static_v1")
        self.assertEqual(result["evidence"]["inspected_artifact_count"], 2)
        specialists = {item["specialist"] for item in result["evidence"]["artifacts"]}
        self.assertEqual(specialists, {"dataset_csv_v1", "report_document_static_v1"})
        self.assertTrue(any(item["path"].endswith("strategy.docx") for item in result["evidence"]["artifacts"]))

    def test_zip_traversal_paths_are_rejected(self):
        stream = io.BytesIO()
        with zipfile.ZipFile(stream, "w") as archive:
            archive.writestr("../outside.py", "raise RuntimeError('never execute')")
            archive.writestr("..\\outside.rs", "unsafe")
            archive.writestr("index.html", "<title>Safe</title>")
        with self.assertRaises(ValueError):
            inspect_capstone_artifact("project.zip", "application/zip", stream.getvalue())

    def test_xlsx_adapter_profiles_first_worksheet(self):
        stream = io.BytesIO()
        worksheet = """<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>region</t></is></c><c r="B1" t="inlineStr"><is><t>sales</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>North</t></is></c><c r="B2"><v>10</v></c></row></sheetData></worksheet>"""
        workbook = """<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheets><sheet name="Sales" sheetId="1" state="visible"/></sheets></workbook>"""
        with zipfile.ZipFile(stream, "w") as archive:
            archive.writestr("xl/workbook.xml", workbook)
            archive.writestr("xl/worksheets/sheet1.xml", worksheet)
        result = inspect_capstone_artifact("sales.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", stream.getvalue())
        self.assertEqual(result["specialist"], "dataset_xlsx_v1")
        self.assertEqual(result["evidence"]["column_names"], ["region", "sales"])
        self.assertEqual(result["evidence"]["inspected_rows"], 1)

    def test_xlsx_adapter_profiles_multiple_worksheets_and_formulas(self):
        stream = io.BytesIO()
        workbook = """<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheets><sheet name="Sales" sheetId="1" state="visible"/><sheet name="Summary" sheetId="2" state="hidden"/></sheets></workbook>"""
        sales = """<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>region</t></is></c><c r="B1" t="inlineStr"><is><t>sales</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>North</t></is></c><c r="B2"><f>SUM(B3:B4)</f><v>10</v></c></row></sheetData></worksheet>"""
        summary = """<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>total</t></is></c></row><row r="2"><c r="A2"><f>SUM(Sales!B2:B10)</f><v>10</v></c></row></sheetData></worksheet>"""
        with zipfile.ZipFile(stream, "w") as archive:
            archive.writestr("xl/workbook.xml", workbook)
            archive.writestr("xl/worksheets/sheet1.xml", sales)
            archive.writestr("xl/worksheets/sheet2.xml", summary)
        result = inspect_capstone_artifact("sales.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", stream.getvalue())
        evidence = result["evidence"]
        self.assertEqual(evidence["worksheet_count"], 2)
        self.assertEqual(evidence["inspected_worksheet_count"], 2)
        self.assertEqual(evidence["worksheets"][0]["worksheet_name"], "Sales")
        self.assertEqual(evidence["worksheets"][1]["visibility"], "hidden")
        self.assertEqual(evidence["worksheets"][0]["formula_count"], 1)
        self.assertEqual(evidence["worksheets"][0]["formula_samples"][0]["cell"], "B2")
        self.assertEqual(evidence["worksheets"][0]["formula_samples"][0]["formula"], "SUM(B3:B4)")

    def test_markdown_document_is_dispatched_to_written_document_inspector(self):
        result = inspect_capstone_artifact("business-plan.md", "text/markdown", b"# Summary\\nA practical plan.")
        self.assertEqual(result["specialist"], "written_document_static_v1")
        self.assertEqual(result["evidence"]["heading_count"], 1)

    def test_tableau_workbook_extracts_metadata_and_requires_visual_review(self):
        workbook = b"""<workbook><datasources><datasource name="ds1" caption="Sales Data"><column name="[calc]" caption="Profit"><calculation formula="[Revenue] - [Cost]"/></column></datasource></datasources><worksheets><worksheet name="Overview"/></worksheets><dashboards><dashboard name="Executive Dashboard"/></dashboards><filters><filter/></filters></workbook>"""
        result = inspect_capstone_artifact("sales.twb", "application/xml", workbook)
        self.assertEqual(result["specialist"], "tableau_workbook_static_v1")
        self.assertEqual(result["evidence"]["dashboard_names"], ["Executive Dashboard"])
        self.assertEqual(result["evidence"]["calculated_fields"][0]["formula_excerpt"], "[Revenue] - [Cost]")
        self.assertTrue(result["requires_human_visual_review"])

    def test_tableau_packaged_workbook_ignores_extract_files(self):
        stream = io.BytesIO()
        workbook = b"<workbook><worksheets><worksheet name='Sheet 1'/></worksheets></workbook>"
        with zipfile.ZipFile(stream, "w") as archive:
            archive.writestr("Sales.twb", workbook)
            archive.writestr("Data/Extract.hyper", b"not inspected")
        result = inspect_capstone_artifact("sales.twbx", "application/zip", stream.getvalue())
        self.assertEqual(result["specialist"], "tableau_workbook_static_v1")
        self.assertEqual(result["evidence"]["worksheet_count"], 1)
        self.assertNotIn("Extract.hyper", json.dumps(result))

    def test_javascript_adapter_extracts_functions_without_execution(self):
        result = inspect_capstone_artifact("app.js", "text/javascript", b"import React from 'react';\nfunction calculateTotal(items) { return items.length; }")
        self.assertEqual(result["specialist"], "code_static_source_v1")
        self.assertIn("calculateTotal", result["evidence"]["function_names"])

    def test_zip_with_notebook_is_inspected_as_data_analytics_deliverable(self):
        stream = io.BytesIO()
        notebook = {"nbformat": 4, "cells": [{"cell_type": "code", "source": ["print(1 + 1)"], "outputs": []}]}
        with zipfile.ZipFile(stream, "w") as archive:
            archive.writestr("analysis.ipynb", json.dumps(notebook))
        result = inspect_capstone_artifact("analysis.zip", "application/zip", stream.getvalue())
        self.assertEqual(result["specialist"], "python_notebook_static_v1")
        self.assertEqual(result["evidence"]["code_cell_count"], 1)
        self.assertEqual(result["evidence"]["entrypoint_path"], "analysis.ipynb")

    def test_unsupported_files_are_routed_to_human_review_by_caller(self):
        with self.assertRaisesRegex(ValueError, "No specialist adapter"):
            inspect_capstone_artifact("design.psd", "image/vnd.adobe.photoshop", b"data")


if __name__ == "__main__":
    unittest.main()
