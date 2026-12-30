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
import re
from defusedxml import ElementTree as ET
import zipfile
from collections import Counter
from html.parser import HTMLParser
from pathlib import PurePosixPath
from typing import Any

from services.capstone_document_evaluators import inspect_document

MAX_ARCHIVE_MEMBERS = 250
MAX_ARCHIVE_EXPANDED_BYTES = 25 * 1024 * 1024
MAX_TEXT_BYTES = 1_500_000
MAX_ROWS = 5_000
TEXT_EXTENSIONS = {".csv", ".xlsx", ".docx", ".pptx", ".odt", ".pdf", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".pbix", ".twbx", ".py", ".r", ".rmd", ".jl", ".sql", ".js", ".jsx", ".ts", ".tsx", ".java", ".kt", ".kts", ".scala", ".sc", ".c", ".h", ".cc", ".cpp", ".hpp", ".cs", ".go", ".rs", ".rb", ".php", ".swift", ".dart", ".lua", ".pl", ".pm", ".sh", ".bash", ".ps1", ".html", ".htm", ".css", ".xml", ".twb", ".md", ".markdown", ".txt", ".json", ".ipynb"}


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


def _inspect_xlsx(data: bytes) -> dict[str, Any]:
    """Profile multiple worksheets and formulas without recalculating the workbook."""
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        _safe_zip(data)
        names = set(archive.namelist())
        shared: list[str] = []
        if "xl/sharedStrings.xml" in names:
            root = ET.fromstring(archive.read("xl/sharedStrings.xml"))
            ns = {"x": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
            shared = ["".join(node.itertext()) for node in root.findall("x:si", ns)]
        workbook_root = ET.fromstring(archive.read("xl/workbook.xml"))
        ns = {"x": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
        declared_sheets = []
        for sheet in workbook_root.findall(".//x:sheets/x:sheet", ns):
            declared_sheets.append({
                "name": sheet.get("name") or "Unnamed",
                "state": sheet.get("state") or "visible",
            })
        sheet_paths = sorted(
            name for name in names
            if re.fullmatch(r"xl/worksheets/sheet\d+\.xml", name)
        )
        if not sheet_paths:
            raise ValueError("The workbook has no readable worksheet.")
        profiles = []
        for index, sheet_path in enumerate(sheet_paths[:10]):
            root = ET.fromstring(archive.read(sheet_path))
            rows = []
            formula_count = 0
            formula_samples = []
            for row in root.findall(".//x:sheetData/x:row", ns)[:MAX_ROWS + 1]:
                values = []
                for cell in row.findall("x:c", ns):
                    formula_node = cell.find("x:f", ns)
                    formula_count += int(formula_node is not None)
                    value_node = cell.find("x:v", ns)
                    value = value_node.text if value_node is not None else ""
                    if formula_node is not None and len(formula_samples) < 100:
                        formula_samples.append({
                            "cell": (cell.get("r") or "")[:30],
                            "formula": (formula_node.text or "")[:500],
                            "cached_value": (value or "")[:200],
                        })
                    if cell.get("t") == "s" and value.isdigit() and int(value) < len(shared):
                        value = shared[int(value)]
                    elif cell.get("t") == "inlineStr":
                        inline = cell.find("x:is", ns)
                        value = "".join(inline.itertext()) if inline is not None else ""
                    values.append(value or "")
                rows.append(values)
            if not rows or not any(rows[0]):
                profiles.append({
                    "worksheet_path": sheet_path,
                    "worksheet_name": declared_sheets[index]["name"] if index < len(declared_sheets) else sheet_path,
                    "empty_or_unreadable": True,
                    "formula_count": formula_count,
                    "formula_samples": formula_samples,
                })
                continue
            headers = [str(value) or f"column_{column + 1}" for column, value in enumerate(rows[0])]
            records = [
                dict(zip(headers, row + [""] * max(0, len(headers) - len(row))))
                for row in rows[1:]
            ][:MAX_ROWS]
            missing = {key: sum(1 for record in records if record.get(key) in (None, "")) for key in headers}
            duplicates = len(records) - len({tuple(record.get(key, "") for key in headers) for record in records})
            profiles.append({
                "worksheet_path": sheet_path,
                "worksheet_name": declared_sheets[index]["name"] if index < len(declared_sheets) else sheet_path,
                "visibility": declared_sheets[index]["state"] if index < len(declared_sheets) else "unknown",
                "column_names": headers,
                "inspected_rows": len(records),
                "row_limit_reached": len(rows) > MAX_ROWS,
                "formula_count": formula_count,
                "formula_samples": formula_samples,
                "missing_values_by_column": missing,
                "duplicate_rows_in_sample": duplicates,
                "sample_rows": records[:5],
            })
        return {
            "specialist": "dataset_xlsx_v1",
            "evidence": {
                "worksheet_count": len(sheet_paths),
                "inspected_worksheet_count": len(profiles),
                "worksheet_limit_reached": len(sheet_paths) > 10,
                "worksheets": profiles,
                "column_names": profiles[0].get("column_names", []),
                "inspected_rows": profiles[0].get("inspected_rows", 0),
                "missing_values_by_column": profiles[0].get("missing_values_by_column", {}),
                "duplicate_rows_in_sample": profiles[0].get("duplicate_rows_in_sample", 0),
                "sample_rows": profiles[0].get("sample_rows", []),
                "defined_name_count": len(workbook_root.findall(".//x:definedName", ns)),
                "contains_external_links": any(name.startswith("xl/externalLinks/") for name in names),
            },
            "limitations": [
                "At most 10 worksheets and the first 5,000 data rows per worksheet are profiled.",
                "Formula expressions are counted but not recalculated; cached values may be stale.",
                "Charts, pivot tables, formatting, macros and workbook visual quality are not fully assessed.",
            ],
        }


def _inspect_source(filename: str, data: bytes) -> dict[str, Any]:
    source = _decode(data)
    extension = os.path.splitext(filename.lower())[1]
    imports = re.findall(r'^\s*(?:import|from)\s+([^\s;]+)', source, flags=re.MULTILINE)
    functions = re.findall(r'^\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)|^\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(', source, flags=re.MULTILINE)
    names = [left or right for left, right in functions]
    classes = re.findall(r'^\s*(?:export\s+)?class\s+([A-Za-z_$][\w$]*)', source, flags=re.MULTILINE)
    return {'specialist': 'code_static_source_v1', 'evidence': {'filename': filename, 'language_extension': extension, 'import_statements': imports[:100], 'function_names': names[:100], 'class_names': classes[:100], 'source_excerpt': source[:12000]}, 'limitations': ['Source was inspected statically; no compiler, runtime or dependency installation was invoked.']}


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



def _inspect_ipynb(filename: str, data: bytes) -> dict[str, Any]:
    """Extract bounded notebook structure without reading outputs or executing cells."""
    notebook = json.loads(_decode(data))
    cells = notebook.get("cells")
    if not isinstance(cells, list):
        raise ValueError("The notebook does not contain a valid cell list.")
    inspected = cells[:200]
    code_cells = 0
    markdown_cells = 0
    syntax_errors: list[dict[str, Any]] = []
    imports: set[str] = set()
    functions: list[str] = []
    classes: list[str] = []
    headings: list[str] = []
    code_excerpts: list[dict[str, str]] = []
    for index, cell in enumerate(inspected):
        if not isinstance(cell, dict):
            continue
        cell_type = cell.get("cell_type")
        raw_source = cell.get("source", "")
        source = "".join(raw_source) if isinstance(raw_source, list) else str(raw_source or "")
        if cell_type == "markdown":
            markdown_cells += 1
            for line in source.splitlines():
                match = re.match(r"^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$", line)
                if match and len(headings) < 100:
                    headings.append(match.group(2)[:200])
        elif cell_type == "code":
            code_cells += 1
            if len(source.encode("utf-8")) > MAX_TEXT_BYTES:
                syntax_errors.append({"cell": index, "error": "Cell exceeds the static inspection limit."})
                continue
            try:
                tree = ast.parse(source, filename=f"{filename}:cell-{index}")
            except SyntaxError as exc:
                syntax_errors.append({"cell": index, "error": f"Line {exc.lineno or '?'}: {exc.msg}"})
                tree = None
            if tree is not None:
                for node in ast.walk(tree):
                    if isinstance(node, ast.Import):
                        imports.update(alias.name for alias in node.names)
                    elif isinstance(node, ast.ImportFrom) and node.module:
                        imports.add(node.module)
                    elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and len(functions) < 100:
                        functions.append(node.name)
                    elif isinstance(node, ast.ClassDef) and len(classes) < 100:
                        classes.append(node.name)
            if len(code_excerpts) < 20 and source.strip():
                code_excerpts.append({"cell": str(index), "source": source[:3000]})
    return {
        "specialist": "python_notebook_static_v1",
        "evidence": {
            "filename": filename,
            "notebook_format": notebook.get("nbformat"),
            "cell_count": len(cells),
            "inspected_cell_count": len(inspected),
            "row_limit_reached": len(cells) > len(inspected),
            "code_cell_count": code_cells,
            "markdown_cell_count": markdown_cells,
            "markdown_headings": headings,
            "imports": sorted(imports)[:100],
            "function_names": functions,
            "class_names": classes,
            "syntax_errors": syntax_errors[:50],
            "code_excerpts": code_excerpts,
        },
        "limitations": [
            "Notebook code was parsed statically and never executed.",
            "Cell outputs, execution state, external data and runtime dependencies were not verified.",
            "Only the first 200 cells and first 20 non-empty code excerpts are included.",
        ],
    }



def _inspect_sql(filename: str, data: bytes) -> dict[str, Any]:
    """Extract query structure without connecting to or querying a database."""
    source = _decode(data)
    without_comments = re.sub(r"/\*.*?\*/|--[^\r\n]*", " ", source, flags=re.DOTALL)
    statement_types = re.findall(
        r"(?i)\b(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|WITH|MERGE)\b",
        without_comments,
    )
    tables = re.findall(
        r"(?i)\b(?:FROM|JOIN|INTO|UPDATE|TABLE)\s+([A-Za-z_][\w$]*(?:\.[A-Za-z_][\w$]*)?)",
        without_comments,
    )
    return {
        "specialist": "sql_static_query_v1",
        "evidence": {
            "filename": filename,
            "statement_keywords": [value.upper() for value in statement_types[:200]],
            "statement_keyword_counts": dict(Counter(value.upper() for value in statement_types)),
            "referenced_table_names": list(dict.fromkeys(tables))[:100],
            "join_count": len(re.findall(r"(?i)\bJOIN\b", without_comments)),
            "where_clause_count": len(re.findall(r"(?i)\bWHERE\b", without_comments)),
            "group_by_count": len(re.findall(r"(?i)\bGROUP\s+BY\b", without_comments)),
            "order_by_count": len(re.findall(r"(?i)\bORDER\s+BY\b", without_comments)),
            "common_table_expression_count": len(re.findall(r"(?i)\bWITH\s+[A-Za-z_]", without_comments)),
            "source_excerpt": source[:12000],
        },
        "limitations": [
            "SQL was inspected as text only; it was not parsed against a database dialect or executed.",
            "Table names and clause counts are structural hints, not proof of query correctness or result accuracy.",
        ],
    }


CODE_LANGUAGE_EXTENSIONS = {
    ".r": "R", ".rmd": "R Markdown", ".jl": "Julia", ".java": "Java",
    ".kt": "Kotlin", ".kts": "Kotlin", ".scala": "Scala", ".sc": "Scala",
    ".c": "C", ".h": "C/C header", ".cc": "C++", ".cpp": "C++",
    ".hpp": "C++ header", ".cs": "C#", ".go": "Go", ".rs": "Rust",
    ".rb": "Ruby", ".php": "PHP", ".swift": "Swift", ".dart": "Dart",
    ".lua": "Lua", ".pl": "Perl", ".pm": "Perl", ".sh": "Shell",
    ".bash": "Bash", ".ps1": "PowerShell", ".css": "CSS",
}


def _inspect_rmarkdown(filename: str, data: bytes) -> dict[str, Any]:
    """Inspect R Markdown prose and fenced code chunks without execution."""
    source = _decode(data)
    lines = source.splitlines()
    headings = [
        match.group(1).strip()[:200]
        for line in lines
        if (match := re.match(r"^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$", line))
    ]
    chunks = []
    current_language = None
    current_lines: list[str] = []
    for line in lines:
        if current_language is None:
            match = re.match(r"^\s*\x60{3}\s*\{\s*([A-Za-z0-9_+-]+)", line)
            if match:
                current_language = match.group(1).lower()
                current_lines = []
        elif re.match(r"^\s*\x60{3}\s*$", line):
            chunks.append({
                "language": current_language,
                "line_count": len(current_lines),
                "source_excerpt": "\n".join(current_lines)[:3000],
            })
            current_language = None
            current_lines = []
        else:
            current_lines.append(line)
    prose_lines = []
    in_chunk = False
    for line in lines:
        if not in_chunk and re.match(r"^\s*\x60{3}\s*\{", line):
            in_chunk = True
            continue
        if in_chunk:
            if re.match(r"^\s*\x60{3}\s*$", line):
                in_chunk = False
            continue
        prose_lines.append(line)
    prose = "\n".join(prose_lines).strip()
    return {
        "specialist": "code_language_static_v1",
        "evidence": {
            "filename": filename,
            "language": "R Markdown",
            "heading_count": len(headings),
            "headings": headings[:100],
            "prose_word_count": len(re.findall(r"\b[\w’'-]+\b", prose)),
            "prose_excerpt": prose[:10000],
            "code_chunk_count": len(chunks),
            "code_chunk_languages": dict(Counter(chunk["language"] for chunk in chunks)),
            "code_chunks": chunks[:30],
            "unclosed_code_chunk": current_language is not None,
        },
        "limitations": [
            "R Markdown prose and fenced code were inspected statically; chunks were not knitted or executed.",
            "Plots, generated tables, package availability, runtime results and external data were not verified.",
        ],
    }


def _inspect_general_code(filename: str, data: bytes) -> dict[str, Any]:
    source = _decode(data)
    extension = os.path.splitext(filename.lower())[1]
    language = CODE_LANGUAGE_EXTENSIONS.get(extension, "Unknown")
    lines = source.splitlines()
    dependencies = [
        line.strip()[:300] for line in lines
        if re.match(r"^(import\s|from\s+\S+\s+import\s|#include\s|using\s+|use\s+|require\(|library\(|source\()", line.strip())
    ]
    functions = []
    patterns = [
        r"^\s*(?:async\s+)?def\s+([A-Za-z_]\w*)",
        r"^\s*(?:pub\s+)?(?:async\s+)?fn\s+([A-Za-z_]\w*)",
        r"^\s*(?:function|func|fun|sub)\s+([A-Za-z_]\w*)",
        r"^\s*([A-Za-z_]\w*)\s*(?:<-|=)\s*function\s*\(",
    ]
    for line in lines:
        for pattern in patterns:
            match = re.search(pattern, line)
            if match:
                functions.append(match.group(1))
                break
    classes = re.findall(r"(?m)^\s*(?:export\s+)?(?:public\s+|private\s+)?class\s+([A-Za-z_]\w*)", source)
    return {
        "specialist": "code_language_static_v1",
        "evidence": {
            "filename": filename, "language": language, "language_extension": extension,
            "line_count": len(lines), "non_empty_line_count": sum(bool(line.strip()) for line in lines),
            "import_or_dependency_lines": dependencies[:100],
            "function_or_method_names": list(dict.fromkeys(functions))[:100],
            "class_names": classes[:100], "source_excerpt": source[:12000],
        },
        "limitations": [
            f"{language} source was inspected as text only; it was not compiled, interpreted or executed.",
            "Extracted declarations and imports are structural signals, not proof of correctness or working behaviour.",
        ],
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
        seen_paths: set[str] = set()
        for info in infos:
            normalised_name = info.filename.replace("\\", "/")
            path = PurePosixPath(normalised_name)
            if path.is_absolute() or re.match(r"^[A-Za-z]:", normalised_name) or ".." in path.parts:
                raise ValueError("The archive contains an unsafe path.")
            if info.is_dir():
                continue
            if str(path) in seen_paths:
                raise ValueError("The archive contains duplicate paths.")
            seen_paths.add(str(path))
            if info.flag_bits & 0x1:
                raise ValueError("Password-protected archives cannot be inspected.")
            if info.external_attr >> 28 & 0xF == 0xA:
                raise ValueError("Symbolic links are not accepted in project archives.")
            if info.file_size > 0 and info.compress_size == 0:
                raise ValueError("The archive contains an invalid compressed entry.")
            if info.compress_size > 0 and info.file_size / info.compress_size > 100:
                raise ValueError("The archive has an unsafe compression ratio.")
            total += info.file_size
            if total > MAX_ARCHIVE_EXPANDED_BYTES:
                raise ValueError("The archive expands beyond the inspection limit.")
            if path.suffix.lower() in TEXT_EXTENSIONS and info.file_size <= MAX_ARCHIVE_EXPANDED_BYTES:
                members.append((str(path), archive.read(info)))
    return members


def _inspect_tableau_xml(filename: str, data: bytes) -> dict[str, Any]:
    """Inspect Tableau workbook metadata while excluding extracts and connection secrets."""
    try:
        root = ET.fromstring(data)
    except ET.ParseError:
        raise ValueError("The Tableau workbook XML is malformed.") from None
    local_name = lambda element: element.tag.rsplit("}", 1)[-1].lower()
    worksheets = []
    dashboards = []
    datasources = []
    calculated_fields = []
    filters = 0
    for element in root.iter():
        tag = local_name(element)
        if tag == "worksheet":
            name = element.get("name") or element.get("caption") or "Unnamed worksheet"
            worksheets.append(name[:200])
        elif tag == "dashboard":
            dashboards.append((element.get("name") or element.get("caption") or "Unnamed dashboard")[:200])
        elif tag == "datasource":
            datasources.append((element.get("caption") or element.get("name") or "Unnamed data source")[:200])
        elif tag == "column" and element.find(".//{*}calculation") is not None:
            calculation = element.find(".//{*}calculation")
            calculated_fields.append({
                "name": (element.get("caption") or element.get("name") or "Unnamed field")[:200],
                "formula_excerpt": (calculation.get("formula") or "")[:500],
            })
        elif tag == "filter":
            filters += 1
    return {
        "specialist": "tableau_workbook_static_v1",
        "evidence": {
            "filename": filename,
            "worksheet_names": worksheets[:100],
            "worksheet_count": len(worksheets),
            "dashboard_names": dashboards[:100],
            "dashboard_count": len(dashboards),
            "data_source_names": list(dict.fromkeys(datasources))[:100],
            "calculated_fields": calculated_fields[:100],
            "filter_count": filters,
        },
        "limitations": [
            "Only workbook XML metadata was inspected. Tableau visual rendering, calculations against live data, extract contents, refresh behaviour and interactivity were not verified.",
            "Data extracts and connection details are deliberately excluded from assessment evidence.",
            "Staff must open the workbook in Tableau to verify dashboard appearance and behaviour.",
        ],
        "requires_human_visual_review": True,
    }


def _inspect_tableau(filename: str, data: bytes) -> dict[str, Any]:
    extension = os.path.splitext(filename.lower())[1]
    if extension == ".twb":
        return _inspect_tableau_xml(filename, data)
    members = _safe_zip(data)
    workbook = next(((name, content) for name, content in members if name.lower().endswith(".twb")), None)
    if not workbook:
        raise ValueError("The Tableau packaged workbook does not contain a readable .twb definition.")
    result = _inspect_tableau_xml(workbook[0], workbook[1])
    result["evidence"]["filename"] = filename
    result["evidence"]["workbook_definition_path"] = workbook[0]
    result["evidence"]["package_file_count"] = len(members)
    result["limitations"].append("The packaged workbook may contain extracts or supporting files that were not inspected.")
    return result


def _inspect_pbix(data: bytes) -> dict[str, Any]:
    _safe_zip(data)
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
    if extension == ".xlsx":
        return _inspect_xlsx(content)
    if extension == ".py":
        return _inspect_python(filename, content)
    if extension == ".rmd":
        return _inspect_rmarkdown(filename, content)
    if extension in CODE_LANGUAGE_EXTENSIONS:
        return _inspect_general_code(filename, content)
    if extension == ".ipynb":
        return _inspect_ipynb(filename, content)
    if extension == ".sql":
        return _inspect_sql(filename, content)
    if extension in {".js", ".jsx", ".ts", ".tsx"}:
        return _inspect_source(filename, content)
    if extension in {".html", ".htm"}:
        return _inspect_html(filename, content)
    if extension == ".pbix":
        return _inspect_pbix(content)
    if extension in {".twb", ".twbx"}:
        return _inspect_tableau(filename, content)
    if extension in {".docx", ".odt", ".pptx", ".pdf", ".txt", ".md", ".markdown", ".png", ".jpg", ".jpeg", ".webp", ".gif"}:
        return inspect_document(filename, content)
    if extension == ".zip":
        members = _safe_zip(content)
        supported = {
            ".csv", ".xlsx", ".py", ".r", ".rmd", ".jl", ".sql",
            ".js", ".jsx", ".ts", ".tsx", ".java", ".kt", ".kts",
            ".scala", ".sc", ".c", ".h", ".cc", ".cpp", ".hpp",
            ".cs", ".go", ".rs", ".rb", ".php", ".swift", ".dart",
            ".lua", ".pl", ".pm", ".sh", ".bash", ".ps1", ".html",
            ".htm", ".css", ".ipynb", ".pbix", ".twb", ".twbx", ".docx",
            ".odt", ".pptx", ".pdf", ".txt", ".md", ".markdown",
            ".png", ".jpg", ".jpeg", ".webp", ".gif",
        }
        reports = []
        for member_name, member_data in members:
            member_extension = PurePosixPath(member_name).suffix.lower()
            if member_extension not in supported or member_extension == ".zip":
                continue
            try:
                report = inspect_capstone_artifact(member_name, "application/octet-stream", member_data)
            except (ValueError, zipfile.BadZipFile, ET.ParseError):
                continue
            reports.append({"path": member_name, **report})
            if len(reports) >= 20:
                break
        if not reports:
            raise ValueError("The archive does not contain a recognised project artefact.")
        archive_names = [name for name, _ in members[:100]]
        if len(reports) == 1:
            report = reports[0]
            report["evidence"]["archive_files"] = archive_names
            report["evidence"]["entrypoint_path"] = report.pop("path")
            return report
        return {
            "specialist": "mixed_project_static_v1",
            "evidence": {
                "archive_files": archive_names,
                "inspected_artifact_count": len(reports),
                "artifacts": reports,
            },
            "limitations": [
                "Multiple deliverable types were inspected independently; no learner code was executed and no application was rendered.",
                "Each nested artefact retains its own inspection limitations. Visual quality, runtime behaviour, external facts and calculations may require staff verification.",
                "Only the first 20 recognised artefacts and text/package members within the archive inspection limits are inspected.",
            ],
            "requires_human_visual_review": any(report.get("requires_human_visual_review") for report in reports),
        }
    raise ValueError(f"No specialist adapter is available for {extension or content_type or 'this file type'}.")
