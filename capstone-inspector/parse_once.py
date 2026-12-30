from __future__ import annotations

import hashlib
import json
import os
import sys
from pathlib import Path
from uuid import UUID
import zipfile

from defusedxml.common import DefusedXmlException
from services.file_security import UnsafeUpload, validate_upload
from services.capstone_specialist_evaluators import inspect_capstone_artifact

MAX_FILE_BYTES = 50 * 1024 * 1024
MAX_REPORT_BYTES = 256 * 1024


def _write_result(upload_id: str, result: dict) -> None:
    payload = json.dumps(result, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    if len(payload) > MAX_REPORT_BYTES:
        result = {
            "upload_id": upload_id,
            "status": "rejected",
            "reason": "The extracted evidence exceeded the permitted size.",
        }
        payload = json.dumps(result, separators=(",", ":")).encode("utf-8")
    root = Path(os.getenv("INSPECTION_SHARED_ROOT", "/shared"))
    target = root / "outbox" / f"{upload_id}.json"
    temporary = root / "outbox" / f"{upload_id}.tmp"
    temporary.write_bytes(payload)
    os.replace(temporary, target)


def main(directory: Path) -> int:
    upload_id = str(UUID(directory.name))
    metadata = json.loads((directory / "job.json").read_text(encoding="utf-8"))
    if str(UUID(str(metadata.get("upload_id")))) != upload_id:
        raise ValueError("The inspection job identity is invalid.")
    filename = str(metadata.get("filename") or "")
    content_type = str(metadata.get("content_type") or "")
    expected_size = int(metadata.get("byte_size") or 0)
    expected_hash = str(metadata.get("sha256") or "")
    file_path = directory / "input.bin"
    if not file_path.is_file() or not 0 < expected_size <= MAX_FILE_BYTES:
        raise ValueError("The uploaded file is missing or exceeds the inspection limit.")
    data = file_path.read_bytes()
    if len(data) != expected_size:
        raise ValueError("The uploaded file size changed before inspection.")
    digest = hashlib.sha256(data).hexdigest()
    if digest != expected_hash:
        raise ValueError("The uploaded file hash changed before inspection.")
    detected_type = validate_upload(filename, data)
    if detected_type != content_type:
        raise ValueError("The file contents do not match the selected file type.")
    report = inspect_capstone_artifact(filename, content_type, data)
    _write_result(upload_id, {
        "upload_id": upload_id,
        "sha256": digest,
        "status": "clean",
        "report": report,
    })
    return 0


if __name__ == "__main__":
    directory = Path(sys.argv[1])
    try:
        raise SystemExit(main(directory))
    except (UnsafeUpload, ValueError, DefusedXmlException, zipfile.BadZipFile) as exc:
        upload_id = str(UUID(directory.name))
        _write_result(upload_id, {"upload_id": upload_id, "status": "rejected", "reason": str(exc)[:900]})
        raise SystemExit(0)
    except Exception:
        upload_id = str(UUID(directory.name))
        _write_result(upload_id, {"upload_id": upload_id, "status": "error", "reason": "The isolated parser could not complete this inspection."})
        raise SystemExit(0)
