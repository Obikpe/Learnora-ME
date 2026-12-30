"""File validation and authenticated malware-scanner client helpers.

Untrusted capstone, staff-resource and Practice Lab files are validated only by
the isolated parser container. FastAPI must not download, validate or inspect
uploaded file bytes. The scanner health helper may send its fixed test payload
to the separately deployed ClamAV gateway.
"""
from __future__ import annotations

import hashlib
import io
import json
import os
import re
import stat
import time
import zipfile

import httpx
from defusedxml import ElementTree as ET
from defusedxml.common import DefusedXmlException


MAX_FILE_BYTES = 50 * 1024 * 1024
MAX_ARCHIVE_ENTRIES = 1000
MAX_ARCHIVE_UNPACKED_BYTES = 200 * 1024 * 1024
MAX_ARCHIVE_RATIO = 100
MAX_JSON_DEPTH = 100

MIME_TYPES = {
    "pdf": "application/pdf",
    "doc": "application/msword",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "xls": "application/vnd.ms-excel",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "csv": "text/csv",
    "ods": "application/vnd.oasis.opendocument.spreadsheet",
    "ppt": "application/vnd.ms-powerpoint",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "py": "text/x-python",
    "ipynb": "application/x-ipynb+json",
    "txt": "text/plain",
    "json": "application/json",
    "zip": "application/zip",
    "png": "image/png",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "webp": "image/webp",
    "gif": "image/gif",
    "md": "text/markdown",
    "sql": "text/x-sql",
    "r": "text/plain", "rmd": "text/markdown", "jl": "text/plain",
    "java": "text/plain", "kt": "text/plain", "kts": "text/plain",
    "scala": "text/plain", "sc": "text/plain", "c": "text/plain",
    "h": "text/plain", "cc": "text/plain", "cpp": "text/plain",
    "hpp": "text/plain", "cs": "text/plain", "go": "text/plain",
    "rs": "text/plain", "rb": "text/plain", "php": "text/plain",
    "swift": "text/plain", "dart": "text/plain", "lua": "text/plain",
    "pl": "text/plain", "pm": "text/plain", "sh": "text/plain",
    "bash": "text/plain", "ps1": "text/plain",
    "odt": "application/vnd.oasis.opendocument.text",
    "markdown": "text/markdown",
    "js": "text/plain",
    "jsx": "text/plain",
    "ts": "text/plain",
    "tsx": "text/plain",
    "html": "text/plain",
    "htm": "text/plain",
    "css": "text/plain",
    "pbix": "application/octet-stream",
    "twb": "application/xml",
    "twbx": "application/zip",
}

TEXT_EXTENSIONS = {"csv", "py", "txt", "json", "md", "sql", "r", "rmd", "jl", "java", "kt", "kts", "scala", "sc", "c", "h", "cc", "cpp", "hpp", "cs", "go", "rs", "rb", "php", "swift", "dart", "lua", "pl", "pm", "sh", "bash", "ps1", "markdown", "twb", "js", "jsx", "ts", "tsx", "html", "htm", "css"}
OLE_EXTENSIONS = {"doc", "xls", "ppt"}
OFFICE_ZIP_MARKERS = {
    "docx": "word/document.xml",
    "xlsx": "xl/workbook.xml",
    "pptx": "ppt/presentation.xml",
}


class UnsafeUpload(ValueError):
    """The supplied file does not match a supported, safe-to-handle format."""


class ScannerUnavailable(RuntimeError):
    """The malware scanner is missing, unreachable, or inconclusive."""


def _validate_zip(data: bytes, extension: str) -> None:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            entries = archive.infolist()
            if not entries or len(entries) > MAX_ARCHIVE_ENTRIES:
                raise UnsafeUpload("The archive is empty or contains too many files.")
            unpacked = 0
            for entry in entries:
                name = entry.filename.replace("\\", "/")
                if name.startswith("/") or re.match(r"^[A-Za-z]:", name) or any(part == ".." for part in name.split("/")):
                    raise UnsafeUpload("The archive contains an unsafe file path.")
                if entry.flag_bits & 0x1:
                    raise UnsafeUpload("Password-protected archives are not accepted.")
                if stat.S_ISLNK(entry.external_attr >> 16):
                    raise UnsafeUpload("Archives containing symbolic links are not accepted.")
                lower_name = name.casefold()
                active_content_paths = (
                    lower_name.endswith("vbaproject.bin")
                    or "/activex/" in f"/{lower_name}"
                    or "/embeddings/" in f"/{lower_name}"
                    or lower_name.startswith(("scripts/", "basic/", "macros/"))
                    or "/objectreplacements/" in f"/{lower_name}"
                    or lower_name.startswith("xl/externallinks/")
                )
                if active_content_paths:
                    raise UnsafeUpload("Office macros, embedded objects and external workbook links are not accepted.")
                if lower_name.endswith(".rels"):
                    if entry.file_size > 2 * 1024 * 1024:
                        raise UnsafeUpload("The document relationship metadata is too large.")
                    relationship_xml = archive.read(entry)
                    if re.search(rb"TargetMode\s*=\s*[\"']External[\"']", relationship_xml, re.IGNORECASE):
                        raise UnsafeUpload("Documents containing external relationships are not accepted.")
                unpacked += entry.file_size
                if unpacked > MAX_ARCHIVE_UNPACKED_BYTES:
                    raise UnsafeUpload("The archive expands beyond the permitted size.")
                if entry.file_size > 0 and entry.compress_size == 0:
                    raise UnsafeUpload("The archive contains an invalid compressed entry.")
                if entry.compress_size > 0 and entry.file_size / entry.compress_size > MAX_ARCHIVE_RATIO:
                    raise UnsafeUpload("The archive has an unsafe compression ratio.")
            names = set(archive.namelist())
            if extension in OFFICE_ZIP_MARKERS:
                if "[Content_Types].xml" not in names or OFFICE_ZIP_MARKERS[extension] not in names:
                    raise UnsafeUpload("The file is not a valid Office document of the selected type.")
                with archive.open("[Content_Types].xml") as source:
                    if len(source.read(2 * 1024 * 1024 + 1)) > 2 * 1024 * 1024:
                        raise UnsafeUpload("The Office document metadata is too large.")
            elif extension in {"ods", "odt"}:
                if "mimetype" not in names:
                    raise UnsafeUpload("The file is not a valid OpenDocument file.")
                expected_mime = (
                    "application/vnd.oasis.opendocument.spreadsheet"
                    if extension == "ods"
                    else "application/vnd.oasis.opendocument.text"
                )
                with archive.open("mimetype") as source:
                    if source.read(128).decode("ascii", errors="ignore") != expected_mime:
                        raise UnsafeUpload("The file is not a valid OpenDocument file.")
    except UnsafeUpload:
        raise
    except Exception:
        raise UnsafeUpload("The archive is damaged or invalid.") from None


def canonical_mime(filename: str) -> str:
    """Return the server-controlled MIME type for an allowed extension."""
    extension = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if extension not in MIME_TYPES:
        raise UnsafeUpload("This file type is not supported.")
    return MIME_TYPES[extension]


def _validate_json_depth(text: str) -> None:
    """Reject pathological nesting before invoking the JSON parser."""
    depth = 0
    in_string = False
    escaped = False
    for character in text:
        if in_string:
            if escaped:
                escaped = False
            elif character == "\\":
                escaped = True
            elif character == '"':
                in_string = False
            continue
        if character == '"':
            in_string = True
        elif character in "[{":
            depth += 1
            if depth > MAX_JSON_DEPTH:
                raise UnsafeUpload("The JSON structure is nested too deeply.")
        elif character in "]}":
            depth -= 1
            if depth < 0:
                raise UnsafeUpload("The JSON structure is malformed.")


def validate_upload(filename: str, data: bytes) -> str:
    """Verify extension, signature and basic structure; return canonical MIME."""
    extension = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    content_type = canonical_mime(filename)
    if not data:
        raise UnsafeUpload("The selected file is empty.")
    if len(data) > MAX_FILE_BYTES:
        raise UnsafeUpload("Each attachment must be 50 MB or smaller.")

    if extension == "pdf":
        valid = data.startswith(b"%PDF-")
    elif extension in OLE_EXTENSIONS:
        valid = data.startswith(bytes.fromhex("D0CF11E0A1B11AE1"))
    elif extension in {"docx", "xlsx", "pptx", "ods", "odt", "zip", "twbx", "pbix"}:
        valid = data.startswith(b"PK\x03\x04") or data.startswith(b"PK\x05\x06")
        if valid:
            _validate_zip(data, extension)
    elif extension == "png":
        valid = data.startswith(b"\x89PNG\r\n\x1a\n")
    elif extension in {"jpg", "jpeg"}:
        valid = data.startswith(b"\xff\xd8\xff") and data.rstrip().endswith(b"\xff\xd9")
    elif extension == "gif":
        valid = data.startswith((b"GIF87a", b"GIF89a")) and data.endswith(b";")
    elif extension == "webp":
        valid = len(data) >= 12 and data.startswith(b"RIFF") and data[8:12] == b"WEBP"
    else:
        valid = True

    if not valid:
        raise UnsafeUpload("The file contents do not match the selected file type.")

    if extension in TEXT_EXTENSIONS or extension == "ipynb":
        if b"\x00" in data:
            raise UnsafeUpload("The selected text file contains binary data.")
        try:
            text = data.decode("utf-8-sig")
        except UnicodeDecodeError:
            raise UnsafeUpload("Text, code and notebook files must use UTF-8 encoding.") from None
        if extension == "twb":
            try:
                root = ET.fromstring(data)
            except (ET.ParseError, DefusedXmlException, ValueError):
                raise UnsafeUpload("The Tableau workbook must contain valid, safe XML.") from None
            if root.tag.rsplit("}", 1)[-1].lower() != "workbook":
                raise UnsafeUpload("The Tableau XML file does not contain a workbook definition.")
        if extension in {"json", "ipynb"}:
            _validate_json_depth(text)
            try:
                parsed = json.loads(text)
            except (json.JSONDecodeError, RecursionError):
                raise UnsafeUpload("The JSON file is malformed or nested too deeply.") from None
            if extension == "ipynb":
                if not isinstance(parsed, dict) or not isinstance(parsed.get("cells"), list) or not isinstance(parsed.get("nbformat"), int):
                    raise UnsafeUpload("The notebook does not have a valid Jupyter notebook structure.")

    return content_type


def scan_for_malware(data: bytes) -> None:
    """Ask the private ClamAV gateway to scan bytes; fail closed on every error."""
    endpoint = os.getenv("FILE_SCANNER_URL", "").strip().rstrip("/")
    token = os.getenv("FILE_SCANNER_TOKEN", "").strip()
    if not endpoint or not token:
        raise ScannerUnavailable("The file security scanner is not configured.")

    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/octet-stream",
    }
    for attempt, delay in enumerate((0, 2, 4, 6, 8, 10)):
        if delay:
            time.sleep(delay)
        try:
            response = httpx.post(
                endpoint + "/scan",
                content=data,
                headers=headers,
                timeout=httpx.Timeout(180.0, connect=8.0),
            )
        except httpx.HTTPError:
            continue

        if response.status_code == 200:
            try:
                verdict = response.json().get("status")
            except (ValueError, AttributeError):
                verdict = None
            if verdict == "clean":
                return
            if verdict == "infected":
                raise UnsafeUpload("The file was blocked because the malware scanner detected a threat.")
            continue
        if response.status_code in {502, 503, 504}:
            continue
        raise ScannerUnavailable("The file security scanner could not confirm that this file is safe.")

    raise ScannerUnavailable("The file security scanner is not ready. The upload remains quarantined.")


def check_scanner_health() -> None:
    """Verify scanner readiness and confirm its EICAR test signature is active."""
    endpoint = os.getenv("FILE_SCANNER_URL", "").strip().rstrip("/")
    token = os.getenv("FILE_SCANNER_TOKEN", "").strip()
    if not endpoint or not token:
        raise ScannerUnavailable("The file security scanner is not configured.")
    headers = {"Authorization": f"Bearer {token}"}
    eicar = b"X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"
    for attempt, delay in enumerate((0, 2, 4, 6, 8, 10)):
        if delay:
            time.sleep(delay)
        try:
            health = httpx.get(endpoint + "/health", headers=headers, timeout=httpx.Timeout(10.0, connect=5.0))
            if health.status_code != 200 or health.json().get("status") != "ready":
                continue
            test = httpx.post(
                endpoint + "/scan",
                content=eicar,
                headers={**headers, "Content-Type": "application/octet-stream"},
                timeout=httpx.Timeout(20.0, connect=5.0),
            )
            if test.status_code == 200 and test.json().get("status") == "infected":
                return
        except (httpx.HTTPError, ValueError, AttributeError):
            continue
    raise ScannerUnavailable("The scanner failed its malware-signature self-test.")


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()
