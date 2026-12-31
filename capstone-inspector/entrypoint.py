from __future__ import annotations

import logging
import os
import signal
import subprocess
import sys
import time
from threading import Event

WORKER_UID = 10001
PARSER_UID = 10002
SHARED_GID = 10001
PARSER_GID = 10002
WORKER_ENV_KEYS = (
    "LEARNORA_INTERNAL_API_URL",
    "CAPSTONE_INSPECTOR_TOKEN",
    "FILE_SCANNER_URL",
    "FILE_SCANNER_TOKEN",
    "CAPSTONE_STORAGE_HOST",
    "INSPECTOR_POLL_SECONDS",
)
STOPPING = Event()


def _runtime_environment(values: dict[str, str]) -> dict[str, str]:
    result = {
        "PATH": "/usr/local/bin:/usr/bin:/bin",
        "PYTHONPATH": "/app",
        "PYTHONDONTWRITEBYTECODE": "1",
        "PYTHONUNBUFFERED": "1",
    }
    result.update(values)
    return result


def _start_children() -> tuple[subprocess.Popen, subprocess.Popen]:
    missing = [key for key in WORKER_ENV_KEYS[:-1] if not os.environ.get(key)]
    if missing:
        raise RuntimeError("The capstone inspection worker is missing required runtime configuration.")

    worker_environment = _runtime_environment({
        key: os.environ[key]
        for key in WORKER_ENV_KEYS
        if os.environ.get(key)
    })
    parser_environment = _runtime_environment({
        "INSPECTION_SHARED_ROOT": "/shared",
    })

    parser_command = [
        "setpriv",
        f"--reuid={PARSER_UID}",
        f"--regid={PARSER_GID}",
        f"--groups={SHARED_GID}",
        "--bounding-set=-all,+chown,+setuid,+setgid",
        "--inh-caps=+chown,+setuid,+setgid",
        "--ambient-caps=+chown,+setuid,+setgid",
        "--no-new-privs",
        sys.executable,
        "/app/parser.py",
    ]
    worker_command = [
        "setpriv",
        f"--reuid={WORKER_UID}",
        f"--regid={SHARED_GID}",
        "--clear-groups",
        "--no-new-privs",
        sys.executable,
        "/app/worker.py",
    ]

    parser_process = subprocess.Popen(
        parser_command,
        env=parser_environment,
        stdin=subprocess.DEVNULL,
        start_new_session=True,
    )
    worker_process = subprocess.Popen(
        worker_command,
        env=worker_environment,
        stdin=subprocess.DEVNULL,
        start_new_session=True,
    )
    return worker_process, parser_process


def _wait_for_shutdown(worker: subprocess.Popen, parser: subprocess.Popen) -> int:
    worker.send_signal(signal.SIGTERM)
    try:
        worker.wait(timeout=900)
    except subprocess.TimeoutExpired:
        worker.kill()
        worker.wait(timeout=10)
    parser.send_signal(signal.SIGTERM)
    try:
        parser.wait(timeout=150)
    except subprocess.TimeoutExpired:
        parser.kill()
        parser.wait(timeout=10)
    return 0


def run() -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    if os.geteuid() != 0:
        raise RuntimeError("The inspection daemon launcher requires its container supervisor identity.")
    signal.signal(signal.SIGTERM, lambda _signum, _frame: STOPPING.set())
    worker, parser = _start_children()
    logging.info("Capstone inspection worker and isolated parser supervisor launched.")
    while True:
        if STOPPING.is_set():
            return _wait_for_shutdown(worker, parser)
        worker_status = worker.poll()
        parser_status = parser.poll()
        if worker_status is not None:
            parser.send_signal(signal.SIGTERM)
            try:
                parser.wait(timeout=150)
            except subprocess.TimeoutExpired:
                parser.kill()
                parser.wait(timeout=10)
            if STOPPING.is_set():
                return 0
            logging.error("Capstone inspection worker exited unexpectedly with status %s.", worker_status)
            raise RuntimeError("The capstone inspection worker exited unexpectedly.")
        if parser_status is not None:
            worker.send_signal(signal.SIGTERM)
            try:
                worker.wait(timeout=900)
            except subprocess.TimeoutExpired:
                worker.kill()
                worker.wait(timeout=10)
            if STOPPING.is_set():
                return 0
            logging.error("Isolated parser supervisor exited unexpectedly with status %s.", parser_status)
            raise RuntimeError("The isolated parser supervisor exited unexpectedly.")
        time.sleep(0.25)


if __name__ == "__main__":
    raise SystemExit(run())
