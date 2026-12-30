"""Provider-neutral contracts and conservative limits for capstone sandboxes.

No provider implementation lives here. These contracts prevent the API and
assessment worker from depending on a specific sandbox vendor.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Protocol, Sequence


class ExecutionContractError(ValueError):
    """Invalid or unsafe execution request."""


@dataclass(frozen=True)
class ExecutionLimits:
    wall_time_seconds: int
    cpu_count: int
    memory_mb: int
    scratch_mb: int
    max_processes: int
    max_output_bytes: int


RESOURCE_PROFILES = {
    "small": ExecutionLimits(30, 1, 256, 128, 32, 256_000),
    "standard": ExecutionLimits(90, 2, 1024, 512, 64, 1_000_000),
    "large": ExecutionLimits(180, 2, 2048, 1024, 96, 2_000_000),
}


@dataclass(frozen=True)
class SandboxRequest:
    runtime_key: str
    runtime_version: str
    image_digest: str
    limits: ExecutionLimits
    network_enabled: bool = False
    run_as_root: bool = False
    mount_host_filesystem: bool = False
    expose_secrets: bool = False


@dataclass(frozen=True)
class ExecutionResult:
    status: str
    exit_code: int | None
    stdout: str
    stderr: str
    duration_ms: int
    output_truncated: bool = False
    failure_code: str | None = None


class SandboxProvider(Protocol):
    """Adapter contract implemented by a reviewed isolated execution provider."""

    async def create(self, request: SandboxRequest) -> str: ...
    async def write_files(self, sandbox_id: str, files: Sequence[tuple[str, bytes]]) -> None: ...
    async def run(self, sandbox_id: str, runtime_key: str, runtime_version: str) -> ExecutionResult: ...
    async def read_outputs(self, sandbox_id: str, paths: Sequence[str], max_bytes: int) -> dict[str, bytes]: ...
    async def terminate(self, sandbox_id: str) -> None: ...
    async def destroy(self, sandbox_id: str) -> None: ...


def build_sandbox_request(
    *,
    runtime_key: str,
    runtime_version: str,
    image_digest: str,
    resource_profile: str,
) -> SandboxRequest:
    """Build a deny-network, non-root request from trusted validated values."""
    if not runtime_key or len(runtime_key) > 80:
        raise ExecutionContractError("A registered runtime key is required.")
    if not runtime_version or len(runtime_version) > 40:
        raise ExecutionContractError("An approved runtime version is required.")
    if not image_digest.startswith("sha256:") or len(image_digest) != 71:
        raise ExecutionContractError("A pinned SHA-256 image digest is required.")
    if any(ch not in "0123456789abcdef" for ch in image_digest[7:]):
        raise ExecutionContractError("The image digest is invalid.")
    limits = RESOURCE_PROFILES.get(resource_profile)
    if limits is None:
        raise ExecutionContractError("The resource profile is not approved.")
    return SandboxRequest(
        runtime_key=runtime_key,
        runtime_version=runtime_version,
        image_digest=image_digest,
        limits=limits,
        network_enabled=False,
        run_as_root=False,
        mount_host_filesystem=False,
        expose_secrets=False,
    )


def validate_execution_result(result: Any, *, max_output_bytes: int) -> ExecutionResult:
    """Bound provider output before it can enter durable assessment evidence."""
    if not isinstance(result, ExecutionResult):
        raise ExecutionContractError("The sandbox provider returned an invalid result.")
    if result.status not in {"succeeded", "failed", "timed_out", "cancelled", "error"}:
        raise ExecutionContractError("The sandbox provider returned an unknown status.")
    if result.duration_ms < 0 or result.duration_ms > 24 * 60 * 60 * 1000:
        raise ExecutionContractError("The reported execution duration is invalid.")
    if result.exit_code is not None and (not isinstance(result.exit_code, int) or abs(result.exit_code) > 255):
        raise ExecutionContractError("The reported exit code is invalid.")
    if not isinstance(result.stdout, str) or not isinstance(result.stderr, str):
        raise ExecutionContractError("Execution output must be text.")
    if len(result.stdout.encode("utf-8")) + len(result.stderr.encode("utf-8")) > max_output_bytes:
        raise ExecutionContractError("The provider output exceeded the permitted byte limit.")
    return result
