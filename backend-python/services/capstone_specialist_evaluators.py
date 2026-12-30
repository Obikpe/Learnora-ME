"""Bounded, non-executing inspection adapters for capstone artefacts.

These adapters extract verifiable structural evidence only. They never execute
learner code, open network connections, or treat an archive path as trusted.
"""
from __future__ import annotations

import ast
import csv
import io
import json
import os
import zipfile
from collections import Counter
from html.parser import HTMLParser
from pathlib import PurePosixPath
from typing import Any

MAX_ARCHIVE_MEMBERS = 250
MAX_ARCHIVE_EXPANDED_BYTES = 25 * 1024 * 1024
MAX_TEXT_BYTES = 1_500_000
MAX_ROWS = 5_000
TEXT_EXTENSIONS = {".py", ".js", ".jsx", ".ts", ".tsx", ".html", ".css", ".sql", ".md", ".json"}


class _HTMLSignals(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.title = ""
        self.headings = 0
        self.forms = 0
        self.images = 0
        self.links = 0
        self.scripts = 0
        self._in_title = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag = tag.lower()
        self._in_title = tag == "title"
        self.headings += int(tag in {"h1", "h2", "h3"})
        self.forms += int(tag == "form")
        self.images += int(tag == "img")
        self.links += int(tag == "a")
        self.scripts += int(tag == "script")

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == "title":
            self._in_title = False

    def handle_data(self, data: str) -> None:
        if self._in_title:
            self.title += data.strip()[:200]


def _decode(data: bytes) -> str:
    if len(data) > MAX_TEXT_BYTES:
        raise ValueError("The text artefact exceeds the inspection limit.")
    return data.decode("utf-8-sig", errors="replace")


def _inspect_csv(data: bytes) -> dict[str, Any]:
    text = _decode(data)
    reader = csv.DictReader(io.StringIO(text))
    headers = reader.fieldnames or []
    if not headers:
        raise ValueError("The CSV file has no header row.")
    rows: list[dict[str, str | None]] = []
    for row in reader:
        rows.append(row)
        if len(rows) >= MAX_ROWS:
            break
    missing = {key: sum(1 for row in rows if row.get(key) in (None, "")) for key in headers}
    duplicates = len(rows) - len({tuple((row.get(key) or "") for key in headers) for row in rows})
    preview = rows[:8]
    return {
        "specialist": "dataset_csv_v1",
        "evidence": {
            "column_names": headers,
            "inspected_rows": len(rows),
            "row_limit_reached": len(rows) >= MAX_ROWS,
            "missing_values_by_column": missing,
            "duplicate_rows_in_sample": duplicates,
            "sample_rows": preview,
        },
        "limitations": ["Only the first 5,000 rows are profiled.", "CSV values are treated as untrusted data, not instructions."],
    }


def _inspect_python(filename: str, data: bytes) -> dict[str, Any]:
    source = _decode(data)
    try:
        tree = ast.parse(source, filename=filename)
        syntax_valid = True
        syntax_error = None
    except SyntaxError as exc:
        tree = None
        syntax_valid = False
        syntax_error = f"Line {exc.lineno or '?'}: {exc.msg}"
    functions = [node.name for node in ast.walk(tree) if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))] if tree else []
    classes = [node.name for node in ast.walk(tree) if isinstance(node, ast.ClassDef)] if tree else []
    imports = sorted({
        node.module if isinstance(node, ast.ImportFrom) else alias.name
        for node in ast.walk(tree) if isinstance(node, (ast.Import, ast.ImportFrom))
        for alias in (node.names if isinstance(node, ast.Import) else [type("Alias", (), {"name": node.module or ""})()])
    }) if tree else []
    return {
        "specialist": "python_static_code_v1",
        "evidence": {
            "filename": filename,
            "syntax_valid": syntax_valid,
            "syntax_error": syntax_error,
            "function_names": functions[:100],
            "class_names": classes[:100],
            "imports": imports[:100],
            "source_excerpt": source[:12000],
        },
        "limitations": ["Source was parsed but never executed.", "Runtime behaviour, dependencies and test outcomes are not verified."],
    }


def _inspect_html(filename: str, data: bytes) -> dict[str, Any]:
    source = _decode(data)
    parser = _HTMLSignals()
    parser.feed(source)
    return {
        "specialist": "web_project_static_v1",
        "evidence": {
            "filename": filename,
            "title": parser.title,
            "heading_count": parser.headings,
            "form_count": parser.forms,
            "image_count": parser.images,
            "link_count": parser.links,
            "script_count": parser.scripts,
            "source_excerpt": source[:12000],
        },
        "limitations": ["HTML was inspected statically; scripts and remote assets were not executed or fetched."],
    }


def _safe_zip(data: bytes) -> list[tuple[str, bytes]]:
    members: list[tuple[str, bytes]] = []
    total = 0
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        infos = archive.infolist()
        if len(infos) > MAX_ARCHIVE_MEMBERS:
            raise ValueError("The archive contains too many files.")
        for info in infos:
            path = PurePosixPath(info.filename)
            if path.is_absolute() or ".." in path.parts or info.is_dir():
                continue
            total += info.file_size
            if total > MAX_ARCHIVE_EXPANDED_BYTES:
                raise ValueError("The archive expands beyond the inspection limit.")
            if info.flag_bits & 0x1:
                raise ValueError("Password-protected archives cannot be inspected.")
            if path.suffix.lower() in TEXT_EXTENSIONS and info.file_size <= MAX_TEXT_BYTES:
                members.append((str(path), archive.read(info)))
    return members


def _inspect_pbix(data: bytes) -> dict[str, Any]:
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        names = archive.namelist()
        layout_name = next((name for name in names if name.lower() == "report/layout"), None)
        layout = None
        if layout_name:
            raw = archive.read(layout_name)
            try:
                layout = json.loads(raw.decode("utf-8-sig", errors="replace"))
            except (ValueError, UnicodeDecodeError):
                layout = None
    pages = layout.get("sections", []) if isinstance(layout, dict) else []
    visual_types: list[str] = []
    page_names: list[str] = []
    for page in pages if isinstance(pages, list) else []:
        if isinstance(page, dict):
            page_names.append(str(page.get("displayName") or page.get("name") or "Untitled page"))
            containers = page.get("visualContainers") or []
            for container in containers if isinstance(containers, list) else []:
                try:
                    config = json.loads(container.get("config") or "{}")
                    visual_types.append(str(((config.get("singleVisual") or {}).get("visualType")) or "unknown"))
                except (ValueError, TypeError):
                    visual_types.append("unreadable")
    return {
        "specialist": "power_bi_dashboard_static_v1",
        "evidence": {
            "contains_report_layout": bool(layout_name),
            "contains_data_model": any("datamodelschema" in name.lower() for name in names),
            "report_pages": page_names[:50],
            "visual_count": len(visual_types),
            "visual_types": dict(Counter(visual_types)),
            "archive_entries": len(names),
        },
        "limitations": ["Power BI visual rendering, DAX correctness and data refresh were not executed; staff visual review remains required."],
        "requires_human_visual_review": True,
    }


def inspect_capstone_artifact(filename: str, content_type: str, content: bytes) -> dict[str, Any]:
    """Return bounded evidence for supported artefacts, or a safe unsupported result."""
    if not content:
        raise ValueError("The submitted artefact is empty.")
    if len(content) > 50 * 1024 * 1024:
        raise ValueError("The submitted artefact exceeds the 50 MB limit.")
    extension = os.path.splitext(filename.lower())[1]
    if extension == ".csv":
        return _inspect_csv(content)
    if extension == ".py":
        return _inspect_python(filename, content)
    if extension in {".html", ".htm"}:
        return _inspect_html(filename, content)
    if extension == ".pbix":
        return _inspect_pbix(content)
    if extension == ".zip":
        members = _safe_zip(content)
        by_name = {name.lower(): (name, data) for name, data in members}
        if "index.html" in by_name:
            return {
                "specialist": "web_project_static_v1",
                "evidence": {
                    "archive_files": [name for name, _ in members[:100]],
                    "entrypoint": _inspect_html(*by_name["index.html"])["evidence"],
                    "source_files": [{"path": name, "excerpt": _decode(data)[:5000]} for name, data in members if PurePosixPath(name).suffix.lower() in {".js", ".jsx", ".ts", ".tsx", ".css"}][:20],
                },
                "limitations": ["Project files were inspected without installing dependencies, executing code or fetching remote assets."],
            }
        python_files = [(name, data) for name, data in members if name.lower().endswith(".py")]
        if python_files:
            return {
                "specialist": "python_static_code_v1",
                "evidence": {"archive_files": [name for name, _ in members[:100]], "python_files": [_inspect_python(name, data)["evidence"] for name, data in python_files[:20]]},
                "limitations": ["Source was parsed but never executed.", "Only the first 20 Python files are inspected."],
            }
        raise ValueError("The archive does not contain a recognised web or Python project entry point.")
    raise ValueError(f"No specialist adapter is available for {extension or content_type or 'this file type'}.")
