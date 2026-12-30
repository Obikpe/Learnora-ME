"""Bounded document evidence extraction for non-code capstone submissions.

This module never executes macros, scripts, embedded objects or learner code.
"""
from __future__ import annotations

import io
import os
import re
import stat
import zipfile
from defusedxml import ElementTree as ET
from typing import Any

MAX_DOCUMENT_TEXT = 24000
MAX_PACKAGE_ENTRIES = 250
MAX_PACKAGE_BYTES = 25 * 1024 * 1024


def _package_members(data: bytes) -> dict[str, bytes]:
    members: dict[str, bytes] = {}
    total = 0
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        infos = archive.infolist()
        if len(infos) > MAX_PACKAGE_ENTRIES:
            raise ValueError("The document package contains too many entries.")
        seen_names: set[str] = set()
        for info in infos:
            name = info.filename.replace("\\", "/")
            parts = name.split("/")
            if (
                name.startswith("/")
                or re.match(r"^[A-Za-z]:", name)
                or ".." in parts
                or info.is_dir()
            ):
                raise ValueError("The document package contains an unsafe path.")
            if name in seen_names:
                raise ValueError("The document package contains duplicate paths.")
            seen_names.add(name)
            if info.flag_bits & 0x1:
                raise ValueError("Password-protected document packages cannot be inspected.")
            if stat.S_ISLNK(info.external_attr >> 16):
                raise ValueError("Symbolic links are not accepted in document packages.")
            if info.file_size > 0 and info.compress_size == 0:
                raise ValueError("The document package contains an invalid compressed entry.")
            if info.compress_size > 0 and info.file_size / info.compress_size > 100:
                raise ValueError("The document package has an unsafe compression ratio.")
            total += info.file_size
            if total > MAX_PACKAGE_BYTES:
                raise ValueError("The document package exceeds the inspection limit.")
            if info.file_size <= 1500000:
                members[name] = archive.read(info)
    return members


def _xml_text(data: bytes) -> str:
    try:
        root = ET.fromstring(data)
    except ET.ParseError:
        return ""
    return " ".join(value.strip() for value in root.itertext() if value and value.strip())


def inspect_document(filename: str, data: bytes) -> dict[str, Any]:
    extension = os.path.splitext(filename.lower())[1]
    if not data:
        raise ValueError("The submitted document is empty.")
    if len(data) > 50 * 1024 * 1024:
        raise ValueError("The submitted document exceeds the inspection limit.")

    if extension in {".docx", ".odt", ".pptx"}:
        members = _package_members(data)
        if extension == ".docx":
            names = [name for name in members if name == "word/document.xml" or re.fullmatch(r"word/(header|footer)[0-9]+.xml", name)]
            specialist = "report_document_static_v1"
        elif extension == ".odt":
            names = ["content.xml"] if "content.xml" in members else []
            specialist = "report_document_static_v1"
        else:
            names = sorted(name for name in members if re.fullmatch(r"ppt/slides/slide[0-9]+.xml", name))
            specialist = "presentation_document_static_v1"
        parts = [{"part": name, "text": _xml_text(members[name])[:12000]} for name in names[:100]]
        parts = [part for part in parts if part["text"]]
        extracted = "\\n".join(part["text"] for part in parts)
        if not extracted:
            raise ValueError("No readable text was found in the document.")
        return {
            "specialist": specialist,
            "evidence": {
                "filename": filename,
                "part_count": len(names),
                "inspected_part_count": len(parts),
                "text_character_count": len(extracted),
                "extracted_text": extracted[:MAX_DOCUMENT_TEXT],
                "parts": parts[:30],
            },
            "limitations": [
                "Text was extracted from the document package; visual layout, charts, images, speaker notes and animations were not fully assessed.",
                "Staff must review visual quality and requirements represented primarily by images or charts.",
            ],
            "requires_human_visual_review": True,
        }

    if extension in {".txt", ".md", ".markdown"}:
        text = data.decode("utf-8-sig", errors="replace")
        headings = [line.strip().lstrip("#").strip() for line in text.splitlines() if line.lstrip().startswith("#")]
        paragraphs = [part.strip() for part in re.split(r"\n\s*\n", text) if part.strip()]
        return {
            "specialist": "written_document_static_v1",
            "evidence": {
                "filename": filename,
                "character_count": len(text),
                "word_count": len(re.findall(r"\b[\w’'-]+\b", text)),
                "line_count": len(text.splitlines()),
                "headings": headings[:100],
                "heading_count": len(headings),
                "paragraph_count": len(paragraphs),
                "text_excerpt": text[:MAX_DOCUMENT_TEXT],
            },
            "limitations": [
                "Text can be assessed against the brief, but factual accuracy, originality, citations and external claims may require independent verification."
            ],
        }

    if extension == ".pdf":
        if not data.startswith(b"%PDF-"):
            raise ValueError("The file does not have a valid PDF signature.")
        return {
            "specialist": "visual_document_review_v1",
            "evidence": {"filename": filename, "file_size_bytes": len(data), "pdf_signature_valid": True},
            "limitations": ["PDF text and layout are not extracted by this adapter; staff must review the complete PDF."],
            "requires_human_visual_review": True,
        }

    if extension in {".png", ".jpg", ".jpeg", ".webp", ".gif"}:
        return {
            "specialist": "visual_document_review_v1",
            "evidence": {"filename": filename, "file_size_bytes": len(data), "image_format": extension[1:]},
            "limitations": ["Image contents are not interpreted by this adapter; staff must visually inspect the original image."],
            "requires_human_visual_review": True,
        }

    raise ValueError("No document inspection adapter is available for this file type.")
