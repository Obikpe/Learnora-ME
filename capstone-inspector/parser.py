from __future__ import annotations

import json
import os
import resource
import subprocess
import sys
import time
from pathlib import Path
from uuid import UUID

ROOT = Path(os.getenv("INSPECTION_SHARED_ROOT", "/shared"))
INBOX = ROOT / "inbox"
PROCESSING = ROOT / "processing"
OUTBOX = ROOT / "outbox"
PARSER_TIMEOUT_SECONDS = 120


def _apply_parser_limits() -> None:
    resource.setrlimit(resource.RLIMIT_CPU, (110, 115))
    resource.setrlimit(resource.RLIMIT_AS, (640 * 1024 * 1024, 640 * 1024 * 1024))
    resource.setrlimit(resource.RLIMIT_FSIZE, (2 * 1024 * 1024, 2 * 1024 * 1024))
    resource.setrlimit(resource.RLIMIT_NOFILE, (64, 64))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))


def _write_failure(upload_id: str, reason: str) -> None:
    result = {
        "upload_id": upload_id,
        "status": "error",
        "reason": reason[:900],
    }
    target = OUTBOX / f"{upload_id}.json"
    temporary = OUTBOX / f"{upload_id}.tmp"
    temporary.write_text(json.dumps(result, separators=(",", ":")), encoding="utf-8")
    os.replace(temporary, target)


def _process_one(source: Path) -> None:
    try:
        upload_id = str(UUID(source.name))
    except ValueError:
        return
    target = PROCESSING / upload_id
    try:
        os.replace(source, target)
    except OSError:
        return
    try:
        completed = subprocess.run(
            [sys.executable, "/app/parse_once.py", str(target)],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=PARSER_TIMEOUT_SECONDS,
            check=False,
            cwd="/tmp",
            preexec_fn=_apply_parser_limits,
            env={
                "PATH": os.getenv("PATH", "/usr/local/bin:/usr/bin:/bin"),
                "PYTHONPATH": "/app",
                "PYTHONDONTWRITEBYTECODE": "1",
                "INSPECTION_SHARED_ROOT": str(ROOT),
            },
        )
        if completed.returncode != 0:
            _write_failure(upload_id, "The file could not be safely inspected.")
    except subprocess.TimeoutExpired:
        _write_failure(upload_id, "The file inspection exceeded the permitted processing time.")
    except Exception:
        _write_failure(upload_id, "The file could not be safely inspected.")
    finally:
        import shutil
        shutil.rmtree(target, ignore_errors=True)


def run() -> None:
    for folder in (INBOX, PROCESSING, OUTBOX):
        folder.mkdir(parents=True, exist_ok=True)
    for interrupted in PROCESSING.iterdir():
        if interrupted.is_dir():
            try:
                UUID(interrupted.name)
                pending = INBOX / interrupted.name
                if pending.exists():
                    import shutil
                    shutil.rmtree(interrupted, ignore_errors=True)
                else:
                    os.replace(interrupted, pending)
            except (ValueError, OSError):
                continue
    while True:
        pending = sorted(path for path in INBOX.iterdir() if path.is_dir())
        if not pending:
            time.sleep(0.25)
            continue
        for source in pending:
            _process_one(source)


if __name__ == "__main__":
    run()
