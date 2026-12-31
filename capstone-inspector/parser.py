from __future__ import annotations

import ctypes
import errno
import json
import logging
import os
import resource
import shutil
import signal
import stat
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path
from uuid import UUID, uuid4

ROOT = Path(os.getenv("INSPECTION_SHARED_ROOT", "/shared"))
INBOX = ROOT / "inbox"
PROCESSING = ROOT / "processing"
OUTBOX = ROOT / "outbox"
PARSER_TIMEOUT_SECONDS = 120
WORKER_UID = 10001
SHARED_GID = 10001
SUPERVISOR_UID = 10002
SUPERVISOR_GID = 10002
PARSER_UID_RANGE = 40_000
PARSER_UID_BASE = 20_000
MAX_REPORT_BYTES = 256 * 1024
SHUTDOWN = threading.Event()
NETWORK_SYSCALLS = (41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 288, 299, 307, 425, 426, 427)
PROCESS_SYSCALLS = (56, 57, 58, 59, 101, 155, 165, 166, 169, 170, 171, 175, 176, 248, 249, 250, 265, 272, 298, 303, 308, 310, 311, 312, 313, 321, 322, 323, 435, 438)


class _SockFilter(ctypes.Structure):
    _fields_ = [("code", ctypes.c_ushort), ("jt", ctypes.c_ubyte), ("jf", ctypes.c_ubyte), ("k", ctypes.c_uint32)]


class _SockFprog(ctypes.Structure):
    _fields_ = [("length", ctypes.c_ushort), ("filters", ctypes.POINTER(_SockFilter))]


class _CapHeader(ctypes.Structure):
    _fields_ = [("version", ctypes.c_uint32), ("pid", ctypes.c_int)]


class _CapData(ctypes.Structure):
    _fields_ = [("effective", ctypes.c_uint32), ("permitted", ctypes.c_uint32), ("inheritable", ctypes.c_uint32)]


def _drop_all_capabilities() -> None:
    libc = ctypes.CDLL(None, use_errno=True)
    libc.prctl.argtypes = [ctypes.c_int, ctypes.c_ulong, ctypes.c_ulong, ctypes.c_ulong, ctypes.c_ulong]
    libc.prctl.restype = ctypes.c_int
    if libc.prctl(47, 4, 0, 0, 0) != 0:
        raise OSError(ctypes.get_errno(), "Could not clear parser ambient capabilities.")
    header = _CapHeader(0x20080522, 0)
    data = (_CapData * 2)()
    libc.capset.argtypes = [ctypes.POINTER(_CapHeader), ctypes.POINTER(_CapData)]
    libc.capset.restype = ctypes.c_int
    if libc.capset(ctypes.byref(header), data) != 0:
        raise OSError(ctypes.get_errno(), "Could not drop parser capabilities.")


def _install_seccomp(blocked_syscalls: tuple[int, ...]) -> None:
    if os.uname().machine != "x86_64":
        raise RuntimeError("The isolated parser requires the supported Linux amd64 syscall ABI.")
    instructions = [(0x20, 0, 0, 0)]
    for syscall_number in blocked_syscalls:
        instructions.append((0x15, 0, 1, syscall_number))
        instructions.append((0x06, 0, 0, 0x00050000 | errno.EPERM))
    instructions.append((0x06, 0, 0, 0x7FFF0000))
    filters = (_SockFilter * len(instructions))(*[_SockFilter(*item) for item in instructions])
    program = _SockFprog(len(instructions), ctypes.cast(filters, ctypes.POINTER(_SockFilter)))
    libc = ctypes.CDLL(None, use_errno=True)
    libc.prctl.argtypes = [ctypes.c_int, ctypes.c_ulong, ctypes.c_ulong, ctypes.c_ulong, ctypes.c_ulong]
    libc.prctl.restype = ctypes.c_int
    if libc.prctl(38, 1, 0, 0, 0) != 0:
        raise OSError(ctypes.get_errno(), "Could not set no-new-privileges for parser.")
    if libc.prctl(22, 2, ctypes.addressof(program), 0, 0) != 0:
        raise OSError(ctypes.get_errno(), "Could not install the parser syscall filter.")


def _install_network_seccomp() -> None:
    _install_seccomp(NETWORK_SYSCALLS)


def _install_child_seccomp() -> None:
    _install_seccomp(NETWORK_SYSCALLS + PROCESS_SYSCALLS)


def _identity_for_upload(upload_id: str) -> tuple[int, int]:
    parsed = UUID(upload_id)
    uid = PARSER_UID_BASE + (parsed.int % PARSER_UID_RANGE)
    if uid == WORKER_UID:
        raise ValueError("The parser identity is invalid.")
    return uid, uid


def _validate_job_directory(directory: Path) -> None:
    info = directory.lstat()
    if not stat.S_ISDIR(info.st_mode) or info.st_uid != WORKER_UID or info.st_gid != SHARED_GID:
        raise ValueError("The inspection job directory is not a trusted directory.")
    if stat.S_IMODE(info.st_mode) != 0o750:
        raise ValueError("The inspection job directory permissions are invalid.")
    entries = {}
    for entry in os.scandir(directory):
        item = entry.stat(follow_symlinks=False)
        if not stat.S_ISREG(item.st_mode) or item.st_nlink != 1:
            raise ValueError("The inspection job contains an unsafe filesystem entry.")
        entries[entry.name] = item
    if set(entries) != {"input.bin", "job.json"}:
        raise ValueError("The inspection job contains unexpected files.")
    for name, item in entries.items():
        if stat.S_IMODE(item.st_mode) != 0o400 or item.st_uid != WORKER_UID or item.st_gid != SHARED_GID:
            raise ValueError("The inspection job file permissions are invalid.")


def _prepare_private_job(directory: Path, upload_id: str) -> tuple[int, int]:
    uid, gid = _identity_for_upload(upload_id)
    _validate_job_directory(directory)
    for name in ("input.bin", "job.json"):
        os.chown(directory / name, uid, gid, follow_symlinks=False)
    os.chown(directory, SUPERVISOR_UID, SUPERVISOR_GID, follow_symlinks=False)
    os.chmod(directory, 0o711)
    return uid, gid


def _apply_child_limits_and_identity(uid: int, gid: int, temp_dir: str) -> None:
    resource.setrlimit(resource.RLIMIT_CPU, (110, 115))
    resource.setrlimit(resource.RLIMIT_AS, (640 * 1024 * 1024, 640 * 1024 * 1024))
    resource.setrlimit(resource.RLIMIT_FSIZE, (MAX_REPORT_BYTES, MAX_REPORT_BYTES))
    resource.setrlimit(resource.RLIMIT_NOFILE, (32, 32))
    resource.setrlimit(resource.RLIMIT_NPROC, (1, 1))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    os.setgroups([])
    os.setgid(gid)
    os.setuid(uid)
    _drop_all_capabilities()
    os.chdir(temp_dir)


def _cleanup_private_directory(directory: Path) -> None:
    try:
        info = directory.lstat()
    except FileNotFoundError:
        return
    if not stat.S_ISDIR(info.st_mode):
        directory.unlink(missing_ok=True)
        return
    os.chown(directory, SUPERVISOR_UID, SUPERVISOR_GID, follow_symlinks=False)
    os.chmod(directory, 0o700)
    shutil.rmtree(directory, ignore_errors=True)


def _atomic_outbox_write(target: Path, payload: str) -> None:
    temporary = OUTBOX / f".{target.name}.{uuid4().hex}.tmp"
    descriptor = os.open(
        temporary,
        os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0),
        0o644,
    )
    with os.fdopen(descriptor, "w", encoding="utf-8") as output_handle:
        output_handle.write(payload)
    os.replace(temporary, target)


def _write_failure(upload_id: str, reason: str) -> None:
    result = {
        "upload_id": upload_id,
        "status": "error",
        "reason": reason[:900],
    }
    _atomic_outbox_write(OUTBOX / f"{upload_id}.json", json.dumps(result, separators=(",", ":")))


def _read_parser_output(upload_id: str, output_path: Path) -> dict:
    info = output_path.lstat()
    if (
        not stat.S_ISREG(info.st_mode)
        or info.st_nlink != 1
        or info.st_size > MAX_REPORT_BYTES
        or info.st_uid != SUPERVISOR_UID
        or info.st_gid != SUPERVISOR_GID
        or stat.S_IMODE(info.st_mode) != 0o600
    ):
        raise ValueError("The parser result failed filesystem validation.")
    result = json.loads(output_path.read_text(encoding="utf-8"))
    if not isinstance(result, dict) or result.get("upload_id") != upload_id:
        raise ValueError("The parser result identity is invalid.")
    status = result.get("status")
    if status not in {"clean", "rejected", "error"}:
        raise ValueError("The parser result status is invalid.")
    if status == "clean":
        digest = result.get("sha256")
        report = result.get("report")
        if (
            not isinstance(digest, str)
            or len(digest) != 64
            or any(character not in "0123456789abcdef" for character in digest)
            or not isinstance(report, dict)
        ):
            raise ValueError("The parser evidence report is invalid.")
    elif not isinstance(result.get("reason"), str):
        raise ValueError("The parser rejection result is invalid.")
    if len(json.dumps(result, ensure_ascii=False).encode("utf-8")) > MAX_REPORT_BYTES:
        raise ValueError("The parser result exceeded its permitted size.")
    return result


def _publish_result(upload_id: str, result: dict) -> None:
    payload = json.dumps(result, ensure_ascii=False, separators=(",", ":"))
    _atomic_outbox_write(OUTBOX / f"{upload_id}.json", payload)


def _run_parser(directory: Path, upload_id: str, uid: int, gid: int) -> dict:
    temp_dir = Path(tempfile.mkdtemp(prefix="learnora-inspect-", dir="/tmp"))
    os.chown(temp_dir, uid, gid)
    output_path = OUTBOX / f"{upload_id}.parser-output"
    output_path.unlink(missing_ok=True)
    descriptor = os.open(
        output_path,
        os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0),
        0o600,
    )
    process = None
    try:
        environment = {
            "PATH": "/usr/local/bin:/usr/bin:/bin",
            "PYTHONPATH": "/app",
            "PYTHONDONTWRITEBYTECODE": "1",
            "PYTHONUNBUFFERED": "1",
            "HOME": str(temp_dir),
            "TMPDIR": str(temp_dir),
            "TEMP": str(temp_dir),
            "TMP": str(temp_dir),
        }
        with os.fdopen(descriptor, "wb", closefd=True) as output_handle:
            process = subprocess.Popen(
                [sys.executable, "/app/parse_once.py", str(directory)],
                stdin=subprocess.DEVNULL,
                stdout=output_handle,
                stderr=subprocess.DEVNULL,
                cwd=str(directory),
                env=environment,
                start_new_session=True,
                preexec_fn=lambda: _apply_child_limits_and_identity(uid, gid, str(temp_dir)),
            )
            try:
                return_code = process.wait(timeout=PARSER_TIMEOUT_SECONDS)
            except subprocess.TimeoutExpired:
                os.killpg(process.pid, signal.SIGKILL)
                process.wait(timeout=10)
                raise TimeoutError("The file inspection exceeded the permitted processing time.")
        if return_code != 0:
            raise RuntimeError("The isolated parser process failed.")
        return _read_parser_output(upload_id, output_path)
    finally:
        if process is not None and process.poll() is None:
            os.killpg(process.pid, signal.SIGKILL)
            process.wait(timeout=10)
        output_path.unlink(missing_ok=True)
        _cleanup_private_directory(temp_dir)


def _restore_interrupted(directory: Path) -> None:
    upload_id = str(UUID(directory.name))
    entries = {}
    for entry in os.scandir(directory):
        info = entry.stat(follow_symlinks=False)
        if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
            raise ValueError("An interrupted inspection contains an unsafe file.")
        entries[entry.name] = info
    if set(entries) != {"input.bin", "job.json"}:
        raise ValueError("An interrupted inspection cannot be safely resumed.")
    for name in ("input.bin", "job.json"):
        os.chown(directory / name, WORKER_UID, SHARED_GID, follow_symlinks=False)
    os.chmod(directory, 0o750)
    os.chown(directory, WORKER_UID, SHARED_GID, follow_symlinks=False)
    pending = INBOX / upload_id
    if pending.exists():
        _cleanup_private_directory(directory)
    else:
        os.replace(directory, pending)


def _process_one(source: Path) -> None:
    try:
        upload_id = str(UUID(source.name))
        source_info = source.lstat()
        if not stat.S_ISDIR(source_info.st_mode):
            return
    except (ValueError, FileNotFoundError):
        return
    target = PROCESSING / upload_id
    try:
        os.replace(source, target)
    except OSError:
        return
    try:
        uid, gid = _prepare_private_job(target, upload_id)
        result = _run_parser(target, upload_id, uid, gid)
        _publish_result(upload_id, result)
    except TimeoutError:
        _write_failure(upload_id, "The file inspection exceeded the permitted processing time.")
    except Exception:
        _write_failure(upload_id, "The file could not be safely inspected.")
    finally:
        _cleanup_private_directory(target)


def _validate_shared_layout() -> None:
    expected = {
        ROOT: (0o711, WORKER_UID, SHARED_GID),
        INBOX: (0o770, 10001, SHARED_GID),
        PROCESSING: (0o771, 0, SUPERVISOR_GID),
        OUTBOX: (0o770, 10001, SHARED_GID),
    }
    for path, (mode, owner_id, group_id) in expected.items():
        info = path.lstat()
        if not stat.S_ISDIR(info.st_mode) or stat.S_IMODE(info.st_mode) != mode:
            raise RuntimeError("The inspection shared-volume permissions are not configured safely.")
        if owner_id is not None and info.st_uid != owner_id:
            raise RuntimeError("The inspection shared-volume owner is not configured safely.")
        if group_id is not None and info.st_gid != group_id:
            raise RuntimeError("The inspection shared-volume group is not configured safely.")
    if os.geteuid() != SUPERVISOR_UID or os.getegid() != SUPERVISOR_GID or SHARED_GID not in os.getgroups():
        raise RuntimeError("The parser supervisor requires its restricted service identity.")
    with open("/proc/self/status", encoding="utf-8") as status_file:
        cap_line = next((line for line in status_file if line.startswith("CapEff:")), "")
    capabilities = int(cap_line.split()[1], 16) if cap_line else -1
    allowed = (1 << 0) | (1 << 6) | (1 << 7)
    if capabilities != allowed:
        raise RuntimeError("The parser supervisor capabilities are not restricted.")


def run() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    _validate_shared_layout()
    _install_network_seccomp()
    logging.info("Parser supervisor ready; network syscalls denied.")
    signal.signal(signal.SIGTERM, lambda _signum, _frame: SHUTDOWN.set())
    for interrupted in list(PROCESSING.iterdir()):
        if interrupted.name.startswith("."):
            continue
        try:
            UUID(interrupted.name)
            if interrupted.is_dir() and not interrupted.is_symlink():
                _restore_interrupted(interrupted)
        except (ValueError, OSError):
            continue
    while not SHUTDOWN.is_set():
        pending = sorted(path for path in INBOX.iterdir() if path.is_dir() and not path.is_symlink())
        if not pending:
            SHUTDOWN.wait(0.25)
            continue
        for source in pending:
            if SHUTDOWN.is_set():
                break
            _process_one(source)


if __name__ == "__main__":
    run()
