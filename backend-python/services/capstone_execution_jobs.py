"""Durable capstone execution job contracts.

This module contains validation and state-transition rules only. Database queue
claims are implemented by the additive SQL migration; no code is executed here.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Mapping
from uuid import UUID

from services.capstone_runtime_registry import (
    RuntimeConfigurationError,
    validate_runtime_manifest,
)


JOB_STATUSES = frozenset({"queued", "running", "succeeded", "failed", "cancelled"})
_ALLOWED_TRANSITIONS = {
    "queued": frozenset({"running", "cancelled"}),
    "running": frozenset({"queued", "succeeded", "failed", "cancelled"}),
    "succeeded": frozenset(),
    "failed": frozenset(),
    "cancelled": frozenset(),
}
MAX_STDOUT_CHARS = 20_000
MAX_STDERR_CHARS = 12_000
MAX_RESULT_MANIFEST_BYTES = 64 * 1024
MAX_RESOURCE_METRICS = 20


class ExecutionJobError(ValueError):
    """Raised when an execution job or result violates the trusted contract."""


@dataclass(frozen=True)
class ExecutionResult:
    status: str
    exit_code: int | None
    stdout: str
    stderr: str
    result_manifest: dict[str, Any]
    resource_usage: dict[str, int]
    failure_code: str | None


def validate_job_identity(submission_id: str, capstone_version_id: str) -> tuple[str, str]:
    try:
        return str(UUID(submission_id)), str(UUID(capstone_version_id))
    except (TypeError, ValueError, AttributeError):
        raise ExecutionJobError("Submission and capstone version IDs must be valid UUIDs.") from None


def build_execution_request(
    submission_id: str,
    capstone_version_id: str,
    runtime_manifest: Mapping[str, Any],
) -> dict[str, Any]:
    """Build a safe job request from trusted author configuration.

    Hidden tests, learner commands, environment variables, image names and
    package URLs are intentionally not part of the execution request.
    """
    submission_id, capstone_version_id = validate_job_identity(
        submission_id, capstone_version_id
    )
    runtime = validate_runtime_manifest(runtime_manifest)
    return {
        "submission_id": submission_id,
        "capstone_version_id": capstone_version_id,
        "runtime": runtime,
        "input_policy": {
            "source": "clean_submission_files_only",
            "network": "deny_all",
            "secrets": "none",
            "hidden_tests": "excluded",
        },
    }


def validate_job_transition(current: str, requested: str) -> str:
    if current not in JOB_STATUSES or requested not in JOB_STATUSES:
        raise ExecutionJobError("Unknown execution job status.")
    if requested not in _ALLOWED_TRANSITIONS[current]:
        raise ExecutionJobError(f"Invalid execution job transition: {current} -> {requested}.")
    return requested


def normalise_execution_result(payload: Mapping[str, Any]) -> ExecutionResult:
    if not isinstance(payload, Mapping):
        raise ExecutionJobError("Execution result must be an object.")
    status = payload.get("status")
    if status not in {"succeeded", "failed"}:
        raise ExecutionJobError("A completed execution result must be succeeded or failed.")

    exit_code = payload.get("exit_code")
    if exit_code is not None and (isinstance(exit_code, bool) or not isinstance(exit_code, int)):
        raise ExecutionJobError("exit_code must be an integer or null.")
    if status == "succeeded" and exit_code != 0:
        raise ExecutionJobError("A successful execution must have exit_code 0.")
    if status == "failed" and exit_code == 0:
        raise ExecutionJobError("A failed execution cannot have exit_code 0.")

    stdout = payload.get("stdout", "")
    stderr = payload.get("stderr", "")
    if not isinstance(stdout, str) or not isinstance(stderr, str):
        raise ExecutionJobError("Execution output must be text.")
    stdout = stdout[:MAX_STDOUT_CHARS]
    stderr = stderr[:MAX_STDERR_CHARS]

    result_manifest = payload.get("result_manifest") or {}
    if not isinstance(result_manifest, dict):
        raise ExecutionJobError("result_manifest must be an object.")
    # Reject oversized or non-JSON-serialisable payloads before persistence.
    import json
    try:
        encoded = json.dumps(result_manifest, separators=(",", ":"), ensure_ascii=False)
    except (TypeError, ValueError):
        raise ExecutionJobError("result_manifest must contain JSON-safe values.") from None
    if len(encoded.encode("utf-8")) > MAX_RESULT_MANIFEST_BYTES:
        raise ExecutionJobError("result_manifest exceeds the 64 KB limit.")

    resource_usage = payload.get("resource_usage") or {}
    if not isinstance(resource_usage, dict) or len(resource_usage) > MAX_RESOURCE_METRICS:
        raise ExecutionJobError("resource_usage must be a small metrics object.")
    clean_usage: dict[str, int] = {}
    for key, value in resource_usage.items():
        if not isinstance(key, str) or not key or len(key) > 64:
            raise ExecutionJobError("Resource metric names must be short strings.")
        if isinstance(value, bool) or not isinstance(value, int) or value < 0:
            raise ExecutionJobError("Resource metrics must be non-negative integers.")
        clean_usage[key] = value

    failure_code = payload.get("failure_code")
    if failure_code is not None and (
        not isinstance(failure_code, str) or len(failure_code) > 80
    ):
        raise ExecutionJobError("failure_code must be a short string or null.")
    if status == "succeeded" and failure_code:
        raise ExecutionJobError("Successful execution cannot include a failure code.")

    return ExecutionResult(
        status=status,
        exit_code=exit_code,
        stdout=stdout,
        stderr=stderr,
        result_manifest=result_manifest,
        resource_usage=clean_usage,
        failure_code=failure_code,
    )
