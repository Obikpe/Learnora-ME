from __future__ import annotations

import hashlib
import json
import os
import shutil
import time
from pathlib import Path
from uuid import UUID

from services.file_security import UnsafeUpload, validate_upload
from services.capstone_specialist_evaluators import inspect_capstone_artifact

ROOT = Path(os.getenv("INSPECTION_SHARED_ROOT", "/shared"))
INBOX = ROOT / "inbox"
PROCESSING = ROOT / "processing"
OUTBOX = ROOT / "outbox"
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
    target = OUTBOX / f"{upload_id}.json"
    temporary = OUTBOX / f"{upload_id}.tmp"
    temporary.write_bytes(payload)
    os.replace(temporary, target)


def process_directory(directory: Path) -> None:
    upload_id = str(UUID(directory.name))
    try:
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
    except UnsafeUpload as exc:
        _write_result(upload_id, {"upload_id": upload_id, "status": "rejected", "reason": str(exc)[:900]})
    except Exception:
        _write_result(upload_id, {
            "upload_id": upload_id,
            "status": "rejected",
            "reason": "The file could not be safely inspected.",
        })
    finally:
        shutil.rmtree(directory, ignore_errors=True)


def run() -> None:
    for folder in (INBOX, PROCESSING, OUTBOX):
        folder.mkdir(parents=True, exist_ok=True)
    while True:
        pending = sorted(path for path in INBOX.iterdir() if path.is_dir())
        if not pending:
            time.sleep(0.25)
            continue
        for source in pending:
            target = PROCESSING / source.name
            try:
                os.replace(source, target)
            except OSError:
                continue
            process_directory(target)


if __name__ == "__main__":
    run()
