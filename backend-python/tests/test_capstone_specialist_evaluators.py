import io
import json
import zipfile

import pytest

from services.capstone_specialist_evaluators import inspect_capstone_artifact


def test_csv_adapter_profiles_rows_without_executing_content():
    result = inspect_capstone_artifact(
        "sales.csv", "text/csv",
        b"region,sales\nNorth,10\nSouth,\nNorth,10\n",
    )
    assert result["specialist"] == "dataset_csv_v1"
    assert result["evidence"]["inspected_rows"] == 3
    assert result["evidence"]["missing_values_by_column"]["sales"] == 1
    assert result["evidence"]["duplicate_rows_in_sample"] == 1


def test_python_adapter_reports_syntax_without_execution():
    result = inspect_capstone_artifact(
        "analysis.py", "text/x-python",
        b"def calculate_total(values):\n    return sum(values)\n",
    )
    assert result["specialist"] == "python_static_code_v1"
    assert result["evidence"]["syntax_valid"] is True
    assert "calculate_total" in result["evidence"]["function_names"]


def test_invalid_python_is_not_executed_or_treated_as_pass():
    result = inspect_capstone_artifact("broken.py", "text/x-python", b"def broken(:\n")
    assert result["evidence"]["syntax_valid"] is False
    assert result["evidence"]["syntax_error"]


def test_html_adapter_extracts_basic_web_signals():
    result = inspect_capstone_artifact(
        "index.html", "text/html",
        b"<html><head><title>Portfolio</title></head><body><h1>Work</h1><a href='/about'>About</a></body></html>",
    )
    assert result["specialist"] == "web_project_static_v1"
    assert result["evidence"]["title"] == "Portfolio"
    assert result["evidence"]["heading_count"] == 1


def test_pbix_adapter_extracts_report_structure_and_requires_visual_review():
    stream = io.BytesIO()
    layout = {"sections": [{"displayName": "Overview", "visualContainers": [{"config": json.dumps({"singleVisual": {"visualType": "barChart"}})}]}]}
    with zipfile.ZipFile(stream, "w") as archive:
        archive.writestr("Report/Layout", json.dumps(layout))
        archive.writestr("DataModelSchema", "{}")
    result = inspect_capstone_artifact("report.pbix", "application/octet-stream", stream.getvalue())
    assert result["specialist"] == "power_bi_dashboard_static_v1"
    assert result["evidence"]["visual_count"] == 1
    assert result["requires_human_visual_review"] is True


def test_zip_traversal_paths_are_ignored():
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, "w") as archive:
        archive.writestr("../outside.py", "raise RuntimeError('never execute')")
        archive.writestr("index.html", "<title>Safe</title>")
    result = inspect_capstone_artifact("project.zip", "application/zip", stream.getvalue())
    assert result["specialist"] == "web_project_static_v1"
    assert all("outside.py" not in item for item in result["evidence"]["archive_files"])


def test_unsupported_files_are_routed_to_human_review_by_caller():
    with pytest.raises(ValueError, match="No specialist adapter"):
        inspect_capstone_artifact("design.psd", "image/vnd.adobe.photoshop", b"data")
