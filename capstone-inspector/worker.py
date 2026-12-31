from __future__ import annotations

import hashlib
import json
import logging
import os
import shutil
import signal
import threading
import time
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit
from uuid import UUID

import httpx

API_BASE = os.getenv("LEARNORA_INTERNAL_API_URL", "").strip().rstrip("/")
API_TOKEN = os.getenv("CAPSTONE_INSPECTOR_TOKEN", "").strip()
POLL_SECONDS = float(os.getenv("INSPECTOR_POLL_SECONDS", "3"))
MAX_JOBS = max(0, int(os.getenv("INSPECTOR_MAX_JOBS", "0")))
SHARED_ROOT = Path(os.getenv("INSPECTION_SHARED_ROOT", "/shared"))
INBOX = SHARED_ROOT / "inbox"
PROCESSING = SHARED_ROOT / "processing"
OUTBOX = SHARED_ROOT / "outbox"
MAX_FILE_BYTES = 50 * 1024 * 1024
MAX_REPORT_BYTES = 256 * 1024
STORAGE_HOST = os.getenv("CAPSTONE_STORAGE_HOST", "").strip().lower()
SHUTDOWN = threading.Event()


class InspectionWorkerError(RuntimeError):
    pass


def _validate_service_url(value: str, label: str):
    try:
        parsed = urlsplit(value)
        _ = parsed.port
    except ValueError as exc:
        raise InspectionWorkerError(f"The {label} service binding is invalid.") from exc
    if (
        parsed.scheme not in {"https", "http"}
        or not parsed.hostname
        or parsed.hostname.lower() in {"localhost", "127.0.0.1", "::1"}
        or parsed.username
        or parsed.password
        or parsed.path not in {"", "/"}
        or parsed.query
        or parsed.fragment
    ):
        raise InspectionWorkerError(f"The {label} service binding is invalid.")
    return parsed


def _headers() -> dict[str, str]:
    _validate_service_url(API_BASE, "internal inspection API")
    if len(API_TOKEN) < 32:
        raise InspectionWorkerError("Inspector API configuration is incomplete.")
    return {"Authorization": f"Bearer {API_TOKEN}"}


def _validate_storage_url(value: str, route_prefix: str) -> str:
    parsed = urlsplit(value)
    decoded_path = unquote(parsed.path)
    query = parse_qs(parsed.query, keep_blank_values=True)
    path_parts = decoded_path.split("/")
    object_path = decoded_path[len(route_prefix):] if decoded_path.startswith(route_prefix) else ""
    if (
        not STORAGE_HOST
        or parsed.scheme != "https"
        or parsed.hostname is None
        or parsed.hostname.lower() != STORAGE_HOST
        or parsed.port not in {None, 443}
        or parsed.username
        or parsed.password
        or parsed.fragment
        or not parsed.path.startswith(route_prefix)
        or not object_path
        or "\\" in decoded_path
        or "\x00" in decoded_path
        or "//" in decoded_path
        or any(part in {".", ".."} for part in path_parts)
        or set(query) != {"token"}
        or len(query["token"]) != 1
        or not query["token"][0]
    ):
        raise InspectionWorkerError("The signed storage URL is outside the configured storage boundary.")
    return object_path


def _write_parser_job(upload_id: str, filename: str, content_type: str, data: bytes, digest: str) -> dict:
    parsed_id = str(UUID(upload_id))
    job_dir = INBOX / parsed_id
    staging_dir = INBOX / f".{parsed_id}.uploading"
    (OUTBOX / f"{parsed_id}.json").unlink(missing_ok=True)
    (OUTBOX / f"{parsed_id}.tmp").unlink(missing_ok=True)
    if staging_dir.exists():
        shutil.rmtree(staging_dir, ignore_errors=True)
    staging_dir.mkdir(mode=0o750, parents=False, exist_ok=False)
    os.chmod(staging_dir, 0o750)
    input_path = staging_dir / "input.bin"
    input_path.write_bytes(data)
    os.chmod(input_path, 0o400)
    metadata = {
        "upload_id": parsed_id,
        "filename": filename,
        "content_type": content_type,
        "byte_size": len(data),
        "sha256": digest,
    }
    metadata_path = staging_dir / "job.json"
    metadata_path.write_text(json.dumps(metadata), encoding="utf-8")
    os.chmod(metadata_path, 0o400)
    os.replace(staging_dir, job_dir)
    return metadata


def _parser_job_exists(upload_id: str) -> bool:
    for root in (INBOX, PROCESSING):
        candidate = root / upload_id
        try:
            if candidate.is_dir() and not candidate.is_symlink():
                return True
        except OSError:
            continue
    return False


def _wait_for_parser(upload_id: str, timeout_seconds: int = 180) -> dict:
    result_path = OUTBOX / f"{UUID(upload_id)}.json"
    deadline = time.monotonic() + timeout_seconds
    while time.monotonic() < deadline:
        if result_path.is_file():
            raw = result_path.read_bytes()
            result_path.unlink(missing_ok=True)
            if len(raw) > MAX_REPORT_BYTES:
                raise InspectionWorkerError("The inspection result exceeded its size limit.")
            result = json.loads(raw.decode("utf-8"))
            if not isinstance(result, dict):
                raise InspectionWorkerError("The inspection result was malformed.")
            return result
        time.sleep(0.25)
    raise TimeoutError("The isolated document inspector did not finish before its deadline.")


def _download_limited(client: httpx.Client, signed_url: str, expected_size: int) -> bytes:
    content = bytearray()
    with client.stream("GET", signed_url, timeout=httpx.Timeout(180.0, connect=10.0)) as response:
        response.raise_for_status()
        declared_size = response.headers.get("content-length")
        if declared_size and int(declared_size) != expected_size:
            raise InspectionWorkerError("The quarantined file size did not match its upload record.")
        for chunk in response.iter_bytes(chunk_size=1024 * 1024):
            content.extend(chunk)
            if len(content) > expected_size or len(content) > MAX_FILE_BYTES:
                raise InspectionWorkerError("The quarantined file exceeds its registered size.")
    if len(content) != expected_size:
        raise InspectionWorkerError("The quarantined file size did not match its upload record.")
    return bytes(content)


def _upload_clean_copy(client: httpx.Client, signed_upload_url: str, data: bytes, content_type: str) -> None:
    response = client.put(
        signed_upload_url,
        content=data,
        headers={"Content-Type": content_type, "Cache-Control": "no-store"},
        timeout=httpx.Timeout(180.0, connect=10.0),
    )
    if response.status_code not in {200, 201}:
        raise InspectionWorkerError("The verified file could not be written to its private clean location.")


def _complete(client: httpx.Client, job: dict, digest: str, report: dict) -> None:
    response = client.post(
        f"{API_BASE}/api/internal/capstones/inspection/complete",
        headers=_headers(),
        json={
            "job_type": job.get("job_type", "capstone_upload"),
            "upload_id": job["upload_id"],
            "claim_token": job["claim_token"],
            "sha256": digest,
            "clean_storage_path": job["clean_storage_path"],
            "inspection_version": "learnora-capstone-inspector-v1",
            "inspection_report": report,
        },
        timeout=30,
    )
    response.raise_for_status()


def _fail(client: httpx.Client, job: dict, reason: str, rejected: bool, infected: bool = False) -> None:
    response = client.post(
        f"{API_BASE}/api/internal/capstones/inspection/fail",
        headers=_headers(),
        json={
            "job_type": job.get("job_type", "capstone_upload"),
            "upload_id": job["upload_id"],
            "claim_token": job["claim_token"],
            "rejected": rejected,
            "infected": infected,
            "reason": reason[:900],
        },
        timeout=30,
    )
    response.raise_for_status()


def process_job(client: httpx.Client, job: dict) -> None:
    upload_id = str(UUID(str(job["upload_id"])))
    download_url = str(job.get("download_url") or "")
    clean_upload_url = str(job.get("clean_upload_url") or "")
    filename = str(job.get("file_name") or "")
    content_type = str(job.get("content_type") or "")
    expected_size = int(job.get("byte_size") or 0)
    download_path = _validate_storage_url(download_url, "/storage/v1/object/sign/learnora-resources/")
    clean_upload_path = _validate_storage_url(clean_upload_url, "/storage/v1/object/upload/sign/learnora-resources/")
    if (
        download_path != str(job.get("quarantine_storage_path") or "")
        or clean_upload_path != str(job.get("clean_storage_path") or "")
    ):
        raise InspectionWorkerError("The signed URLs do not match the registered quarantine and clean paths.")
    if not 0 < expected_size <= MAX_FILE_BYTES:
        raise InspectionWorkerError("The inspection job file size is outside the accepted range.")

    data = _download_limited(client, download_url, expected_size)
    digest = hashlib.sha256(data).hexdigest()

    scanner_url = os.getenv("FILE_SCANNER_URL", "").strip().rstrip("/")
    scanner_token = os.getenv("FILE_SCANNER_TOKEN", "").strip()
    _validate_service_url(scanner_url, "malware scanner")
    if not scanner_token:
        raise InspectionWorkerError("The malware scanning service is not configured securely.")
    scan_response = client.post(
        scanner_url + "/scan",
        content=data,
        headers={"Authorization": f"Bearer {scanner_token}", "Content-Type": "application/octet-stream"},
        timeout=httpx.Timeout(180.0, connect=10.0),
    )
    if scan_response.status_code != 200:
        raise InspectionWorkerError("The malware scanning service could not confirm this file is safe.")
    verdict = scan_response.json().get("status")
    if verdict == "infected":
        _fail(client, job, "The malware scanner detected a threat.", True, infected=True)
        return
    if verdict != "clean":
        raise InspectionWorkerError("The malware scanner returned an inconclusive result.")

    if not _parser_job_exists(upload_id):
        _write_parser_job(upload_id, filename, content_type, data, digest)
    parser_result = _wait_for_parser(upload_id)
    if parser_result.get("status") == "rejected":
        _fail(client, job, str(parser_result.get("reason") or "The file failed structural security checks."), True)
        return
    if parser_result.get("status") != "clean" or not isinstance(parser_result.get("report"), dict):
        raise InspectionWorkerError("The isolated document inspector returned an invalid result.")
    if parser_result.get("sha256") != digest or parser_result.get("upload_id") != upload_id:
        raise InspectionWorkerError("The isolated document inspector result did not match the submitted file.")
    report_bytes = json.dumps(parser_result["report"], ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    if len(report_bytes) > MAX_REPORT_BYTES:
        raise InspectionWorkerError("The inspection evidence exceeded its storage limit.")

    _upload_clean_copy(client, clean_upload_url, data, content_type)
    _complete(client, job, digest, parser_result["report"])


def run() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    signal.signal(signal.SIGTERM, lambda _signum, _frame: SHUTDOWN.set())
    _headers()
    scanner_url = os.getenv("FILE_SCANNER_URL", "").strip().rstrip("/")
    _validate_service_url(scanner_url, "malware scanner")
    if not os.getenv("FILE_SCANNER_TOKEN", "").strip() or not STORAGE_HOST:
        raise InspectionWorkerError("The scanner or storage configuration is incomplete.")
    logging.info("Capstone inspection worker started; private backend and scanner bindings validated.")
    INBOX.mkdir(parents=True, exist_ok=True)
    OUTBOX.mkdir(parents=True, exist_ok=True)
    processed_jobs = 0
    last_poll_error_at = 0.0
    with httpx.Client(follow_redirects=False, trust_env=False, limits=httpx.Limits(max_connections=4, max_keepalive_connections=2)) as client:
        while not SHUTDOWN.is_set():
            try:
                response = client.post(
                    f"{API_BASE}/api/internal/capstones/inspection/claim",
                    headers=_headers(),
                    timeout=30,
                )
                response.raise_for_status()
                job = response.json().get("job")
                if not job:
                    if MAX_JOBS:
                        break
                    SHUTDOWN.wait(POLL_SECONDS)
                    continue
                try:
                    process_job(client, job)
                except (httpx.HTTPError, TimeoutError, ValueError, KeyError, InspectionWorkerError):
                    _fail(client, job, "The file could not be verified. It remains private and unapproved.", False)
                except Exception:
                    _fail(client, job, "The file inspection service encountered an internal error.", False)
                processed_jobs += 1
                if MAX_JOBS and processed_jobs >= MAX_JOBS:
                    break
            except Exception as exc:
                if MAX_JOBS:
                    raise
                now = time.monotonic()
                if now - last_poll_error_at >= 60:
                    logging.warning("Capstone inspection queue poll failed (%s).", type(exc).__name__)
                    last_poll_error_at = now
                SHUTDOWN.wait(max(POLL_SECONDS, 5))


if __name__ == "__main__":
    run()
