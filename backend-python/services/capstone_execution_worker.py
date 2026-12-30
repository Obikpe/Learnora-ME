"""Orchestration for isolated course-capstone execution jobs.

This worker is deliberately provider-neutral. It runs in the trusted Learnora
backend, never in the sandbox host. A provider receives only clean learner
files and a public runtime manifest; it never receives Supabase credentials,
AI keys, hidden tests, or application secrets.
"""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import PurePosixPath
from typing import Any, Mapping, Protocol
import hashlib
import re


MAX_EXECUTION_FILES = 10
MAX_EXECUTION_INPUT_BYTES = 50 * 1024 * 1024
MAX_EXECUTION_FILENAME_LENGTH = 180
SHA256_RE = re.compile(r"^sha256:[a-f0-9]{64}$")


class ExecutionWorkerError(RuntimeError):
    """Raised when a claimed execution job violates the trusted input contract."""


@dataclass(frozen=True)
class ExecutionInputFile:
    name: str
    content: bytes
    sha256: str


class ExecutionProvider(Protocol):
    """A remote provider adapter; implementations must create and destroy a fresh sandbox."""

    provider_key: str

    async def execute(
        self,
        *,
        runtime: Mapping[str, Any],
        files: list[ExecutionInputFile],
        resource_profile: str,
        job_id: str,
    ) -> Mapping[str, Any]:
        """Execute using a fixed, allowlisted command and return a bounded result."""
        ...


def _response_data(response: Any) -> Any:
    if isinstance(response, dict):
        return response.get("data")
    return getattr(response, "data", None)


def _safe_relative_filename(value: Any) -> str:
    if not isinstance(value, str):
        raise ExecutionWorkerError("An uploaded file has an invalid filename.")
    name = value.replace("\\", "/")
    path = PurePosixPath(name)
    if (
        not name
        or len(name) > MAX_EXECUTION_FILENAME_LENGTH
        or "\x00" in name
        or path.is_absolute()
        or name.endswith("/")
        or not path.parts
        or any(part in {"", ".", ".."} or ":" in part for part in path.parts)
    ):
        raise ExecutionWorkerError("An uploaded file has an unsafe filename.")
    return path.as_posix()


def _load_clean_submission_files(db: Any, submission: Mapping[str, Any]) -> list[ExecutionInputFile]:
    links = (
        db.table("course_capstone_submission_files")
        .select("upload_id")
        .eq("submission_id", str(submission["id"]))
        .limit(MAX_EXECUTION_FILES + 1)
        .execute()
    )
    link_rows = _response_data(links) or []
    if not link_rows or len(link_rows) > MAX_EXECUTION_FILES:
        raise ExecutionWorkerError("The execution job must contain between one and ten uploaded files.")

    upload_ids = [str(row.get("upload_id") or "") for row in link_rows]
    if any(not item for item in upload_ids) or len(set(upload_ids)) != len(upload_ids):
        raise ExecutionWorkerError("The submission contains an invalid or duplicate file reference.")

    uploads_response = (
        db.table("course_capstone_uploads")
        .select("id,user_id,file_name,scan_status,clean_storage_path,storage_bucket,byte_size,sha256")
        .in_("id", upload_ids)
        .eq("user_id", str(submission["user_id"]))
        .execute()
    )
    uploads = _response_data(uploads_response) or []
    by_id = {str(row.get("id")): row for row in uploads}
    if len(by_id) != len(upload_ids):
        raise ExecutionWorkerError("A submitted file is missing or does not belong to this learner.")

    files: list[ExecutionInputFile] = []
    total_bytes = 0
    for upload_id in upload_ids:
        row = by_id[upload_id]
        if row.get("scan_status") != "clean":
            raise ExecutionWorkerError("Only malware-scanned clean files can enter an execution sandbox.")
        if row.get("storage_bucket") != "learnora-resources":
            raise ExecutionWorkerError("The submitted file is stored in an unexpected bucket.")
        storage_path = row.get("clean_storage_path")
        if not isinstance(storage_path, str) or not storage_path or storage_path.startswith("/"):
            raise ExecutionWorkerError("A clean storage reference is missing or invalid.")

        name = _safe_relative_filename(row.get("file_name"))
        content = db.storage.from_("learnora-resources").download(storage_path)
        if not isinstance(content, bytes) or not content:
            raise ExecutionWorkerError("A submitted file could not be retrieved.")
        if len(content) > MAX_EXECUTION_INPUT_BYTES:
            raise ExecutionWorkerError("A submitted file exceeds the execution input limit.")
        expected_size = row.get("byte_size")
        if expected_size is not None and int(expected_size) != len(content):
            raise ExecutionWorkerError("A submitted file's size does not match its upload record.")

        digest = hashlib.sha256(content).hexdigest()
        expected_digest = row.get("sha256")
        if expected_digest and str(expected_digest).lower() not in {digest, f"sha256:{digest}"}:
            raise ExecutionWorkerError("A submitted file's integrity check failed.")
        total_bytes += len(content)
        if total_bytes > MAX_EXECUTION_INPUT_BYTES:
            raise ExecutionWorkerError("The combined execution input exceeds 50 MB.")
        files.append(ExecutionInputFile(name=name, content=content, sha256=digest))

    return files


def _rpc_bool(db: Any, name: str, args: dict[str, Any]) -> bool:
    response = db.rpc(name, args).execute()
    data = _response_data(response)
    return data is True or data == [True]


async def process_one_execution_job(
    db: Any,
    provider: ExecutionProvider,
    *,
    worker_id: str,
    lease_seconds: int = 600,
) -> dict[str, Any]:
    """Claim and process at most one job; infrastructure failures remain retryable.

    The queue migration must be applied before this function can be enabled.
    Provider execution is remote and must enforce its own process, memory, disk,
    wall-time, output and network limits.
    """
    if not isinstance(worker_id, str) or not worker_id.strip() or len(worker_id) > 120:
        raise ExecutionWorkerError("A valid execution worker identifier is required.")
    if not 30 <= lease_seconds <= 600:
        raise ExecutionWorkerError("Execution job leases must be between 30 and 600 seconds.")

    claimed_response = db.rpc(
        "claim_course_capstone_execution_job",
        {"p_worker_id": worker_id.strip(), "p_lease_seconds": lease_seconds},
    ).execute()
    claimed = _response_data(claimed_response) or []
    if isinstance(claimed, dict):
        job = claimed
    elif isinstance(claimed, list) and claimed:
        job = claimed[0]
    else:
        return {"success": True, "processed": 0, "status": "idle"}

    job_id = str(job.get("id") or "")
    lease_token = str(job.get("lease_token") or "")
    submission_id = str(job.get("submission_id") or "")
    capstone_version_id = str(job.get("capstone_version_id") or "")
    if not all((job_id, lease_token, submission_id, capstone_version_id)):
        raise ExecutionWorkerError("The claimed execution job is missing required identity or lease fields.")

    request = job.get("request_manifest")
    if not isinstance(request, dict):
        raise ExecutionWorkerError("The execution request manifest is invalid.")
    if request.get("submission_id") != submission_id or request.get("capstone_version_id") != capstone_version_id:
        raise ExecutionWorkerError("The execution request does not match its claimed job.")
    policy = request.get("input_policy")
    if not isinstance(policy, dict) or policy != {
        "source": "clean_submission_files_only",
        "network": "deny_all",
        "secrets": "none",
        "hidden_tests": "excluded",
    }:
        raise ExecutionWorkerError("The execution job does not satisfy Learnora's sandbox input policy.")

    runtime = request.get("runtime")
    if not isinstance(runtime, dict):
        raise ExecutionWorkerError("The execution job has no trusted runtime declaration.")
    if runtime.get("provider_key") != provider.provider_key:
        raise ExecutionWorkerError("The execution job is assigned to a different provider.")
    if not SHA256_RE.fullmatch(str(runtime.get("image_digest") or "")):
        raise ExecutionWorkerError("The execution runtime image is not pinned by digest.")

    submission_response = (
        db.table("course_capstone_submissions")
        .select("id,user_id,capstone_version_id")
        .eq("id", submission_id)
        .limit(1)
        .execute()
    )
    submissions = _response_data(submission_response) or []
    if not submissions:
        raise ExecutionWorkerError("The capstone submission for this execution job no longer exists.")
    submission = submissions[0]
    if str(submission.get("capstone_version_id")) != capstone_version_id:
        raise ExecutionWorkerError("The execution job does not match the submission's immutable capstone version.")

    # Renew immediately before the remote call. Provider wall-time must remain
    # below the lease; long-running execution requires a heartbeat-capable adapter.
    if not _rpc_bool(db, "heartbeat_course_capstone_execution_job", {
        "p_job_id": job_id,
        "p_lease_token": lease_token,
        "p_lease_seconds": lease_seconds,
    }):
        return {"success": True, "processed": 0, "status": "lease_lost"}

    try:
        files = _load_clean_submission_files(db, submission)
        provider_payload = await provider.execute(
            runtime=runtime,
            files=files,
            resource_profile=str(runtime.get("resource_profile") or "small"),
            job_id=job_id,
        )
        from services.capstone_execution_jobs import normalise_execution_result
        result = normalise_execution_result(provider_payload)
    except ExecutionWorkerError as exc:
        # Input-integrity failures are recorded as technical failures for staff
        # review, not learner pass/fail. No untrusted bytes are executed.
        result_payload = {
            "status": "failed",
            "exit_code": None,
            "stdout": "",
            "stderr": "",
            "result_manifest": {"worker_error": str(exc)[:500]},
            "resource_usage": {},
            "failure_code": "input_validation_failed",
        }
        from services.capstone_execution_jobs import normalise_execution_result
        result = normalise_execution_result(result_payload)
    except Exception:
        # Provider/network failures are deliberately not finalised. The lease
        # expires and the queue's bounded retry policy can reclaim the job.
        return {"success": False, "processed": 1, "status": "retryable_provider_error"}

    finished = _rpc_bool(db, "finish_course_capstone_execution_job", {
        "p_job_id": job_id,
        "p_lease_token": lease_token,
        "p_status": result.status,
        "p_exit_code": result.exit_code,
        "p_result_manifest": result.result_manifest,
        "p_stdout_excerpt": result.stdout,
        "p_stderr_excerpt": result.stderr,
        "p_resource_usage": result.resource_usage,
        "p_failure_code": result.failure_code,
    })
    if not finished:
        return {"success": True, "processed": 1, "status": "lease_lost"}
    return {
        "success": True,
        "processed": 1,
        "status": result.status,
        "job_id": job_id,
        "failure_code": result.failure_code,
    }
