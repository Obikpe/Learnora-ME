import hashlib
import json
import os
import sys
import tempfile
import unittest
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import Mock, patch

os.environ.setdefault("CAPSTONE_STORAGE_HOST", "gihfupzvdpyrmynqgukz.supabase.co")
os.environ["FILE_SCANNER_URL"] = "https://scanner.example"
os.environ["FILE_SCANNER_TOKEN"] = "unit-test-scanner-token"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import worker


UPLOAD_ID = "7a0d8a5e-4c2d-4e51-9db4-9b4e5c7d8f10"
DATA = b"region,sales\nLagos,120\n"
DOWNLOAD_URL = (
    "https://gihfupzvdpyrmynqgukz.supabase.co/storage/v1/object/sign/"
    "learnora-resources/quarantine/submission.csv?token=download-token"
)
CLEAN_URL = (
    "https://gihfupzvdpyrmynqgukz.supabase.co/storage/v1/object/upload/sign/"
    "learnora-resources/clean/submission.csv?token=upload-token"
)


class FakeResponse:
    def __init__(self, status=200, payload=None, size=None):
        self.status_code = status
        self.headers = {"content-length": str(size)} if size is not None else {}
        self.payload = payload or {}

    def raise_for_status(self):
        if self.status_code >= 400:
            raise RuntimeError("HTTP request failed")

    def json(self):
        return self.payload

    def iter_bytes(self, chunk_size=65536):
        yield DATA


class FakeClient:
    def __init__(self, scanner_status="clean", declared_size=None):
        self.scanner_status = scanner_status
        self.declared_size = len(DATA) if declared_size is None else declared_size
        self.stream_requests = []

    @contextmanager
    def stream(self, method, url, timeout=None):
        self.stream_requests.append((method, url))
        yield FakeResponse(size=self.declared_size)

    def post(self, url, **kwargs):
        if url.endswith("/scan"):
            return FakeResponse(payload={"status": self.scanner_status})
        return FakeResponse()


def make_job():
    return {
        "job_type": "capstone_upload",
        "upload_id": UPLOAD_ID,
        "claim_token": "test-claim-token",
        "file_name": "submission.csv",
        "content_type": "text/csv",
        "byte_size": len(DATA),
        "quarantine_storage_path": "quarantine/submission.csv",
        "clean_storage_path": "clean/submission.csv",
        "download_url": DOWNLOAD_URL,
        "clean_upload_url": CLEAN_URL,
    }


class InspectorWorkerPipelineTests(unittest.TestCase):
    def test_existing_parser_job_is_reused_after_worker_restart(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            inbox = root / "inbox"
            processing = root / "processing"
            inbox.mkdir()
            processing.mkdir()
            with patch.object(worker, "INBOX", inbox), patch.object(worker, "PROCESSING", processing):
                self.assertFalse(worker._parser_job_exists(UPLOAD_ID))
                (inbox / UPLOAD_ID).mkdir()
                self.assertTrue(worker._parser_job_exists(UPLOAD_ID))
                (inbox / UPLOAD_ID).rmdir()
                (processing / UPLOAD_ID).mkdir()
                self.assertTrue(worker._parser_job_exists(UPLOAD_ID))

    def test_clean_file_is_promoted_only_after_scan_and_parser_succeed(self):
        digest = hashlib.sha256(DATA).hexdigest()
        parser_result = {
            "status": "clean",
            "upload_id": UPLOAD_ID,
            "sha256": digest,
            "report": {"inspection_version": "test", "artifacts": []},
        }
        events = []
        with (
            patch.object(worker, "_write_parser_job") as write_job,
            patch.object(worker, "_wait_for_parser", return_value=parser_result),
            patch.object(worker, "_upload_clean_copy", side_effect=lambda *args: events.append("promote")),
            patch.object(worker, "_complete", side_effect=lambda *args: events.append("complete")),
        ):
            worker.process_job(FakeClient(), make_job())
        write_job.assert_called_once()
        self.assertEqual(events, ["promote", "complete"])

    def test_infected_file_is_rejected_without_parsing_or_promotion(self):
        with (
            patch.object(worker, "_write_parser_job") as write_job,
            patch.object(worker, "_fail") as fail_job,
            patch.object(worker, "_upload_clean_copy") as promote,
            patch.object(worker, "_complete") as complete,
        ):
            worker.process_job(FakeClient(scanner_status="infected"), make_job())
        write_job.assert_not_called()
        fail_job.assert_called_once()
        self.assertTrue(fail_job.call_args.args[3])
        promote.assert_not_called()
        complete.assert_not_called()

    def test_parser_rejection_never_promotes_file(self):
        parser_result = {"status": "rejected", "reason": "Unsafe archive"}
        with (
            patch.object(worker, "_write_parser_job"),
            patch.object(worker, "_wait_for_parser", return_value=parser_result),
            patch.object(worker, "_fail") as fail_job,
            patch.object(worker, "_upload_clean_copy") as promote,
            patch.object(worker, "_complete") as complete,
        ):
            worker.process_job(FakeClient(), make_job())
        fail_job.assert_called_once()
        promote.assert_not_called()
        complete.assert_not_called()

    def test_inconclusive_scanner_result_never_reaches_parser_or_clean_storage(self):
        with (
            patch.object(worker, "_write_parser_job") as write_job,
            patch.object(worker, "_upload_clean_copy") as promote,
            patch.object(worker, "_complete") as complete,
        ):
            with self.assertRaises(worker.InspectionWorkerError):
                worker.process_job(FakeClient(scanner_status="unknown"), make_job())
        write_job.assert_not_called()
        promote.assert_not_called()
        complete.assert_not_called()

    def test_download_size_mismatch_is_rejected_before_scanning(self):
        client = FakeClient(declared_size=len(DATA) + 1)
        with (
            patch.object(worker, "_write_parser_job") as write_job,
            patch.object(worker, "_upload_clean_copy") as promote,
        ):
            with self.assertRaises(worker.InspectionWorkerError):
                worker.process_job(client, make_job())
        write_job.assert_not_called()
        promote.assert_not_called()


    def test_parser_error_never_promotes_file(self):
        parser_result = {"status": "error", "reason": "Inspection timed out"}
        with (
            patch.object(worker, "_write_parser_job"),
            patch.object(worker, "_wait_for_parser", return_value=parser_result),
            patch.object(worker, "_upload_clean_copy") as promote,
            patch.object(worker, "_complete") as complete,
        ):
            with self.assertRaises(worker.InspectionWorkerError):
                worker.process_job(FakeClient(), make_job())
        promote.assert_not_called()
        complete.assert_not_called()

    def test_parser_hash_mismatch_never_promotes_file(self):
        parser_result = {
            "status": "clean",
            "upload_id": UPLOAD_ID,
            "sha256": "0" * 64,
            "report": {"inspection_version": "test", "artifacts": []},
        }
        with (
            patch.object(worker, "_write_parser_job"),
            patch.object(worker, "_wait_for_parser", return_value=parser_result),
            patch.object(worker, "_upload_clean_copy") as promote,
            patch.object(worker, "_complete") as complete,
        ):
            with self.assertRaises(worker.InspectionWorkerError):
                worker.process_job(FakeClient(), make_job())
        promote.assert_not_called()
        complete.assert_not_called()

    def test_signed_storage_path_mismatch_is_rejected_before_download(self):
        job = make_job()
        job["clean_storage_path"] = "clean/different.csv"
        client = FakeClient()
        with self.assertRaises(worker.InspectionWorkerError):
            worker.process_job(client, job)
        self.assertEqual(client.stream_requests, [])


if __name__ == "__main__":
    unittest.main()


class MockLifecycleResponse(FakeResponse):
    def __init__(self, status=200, payload=None, data=None):
        super().__init__(status=status, payload=payload, size=len(DATA))
        self.data = data

    def iter_bytes(self, chunk_size=65536):
        yield self.data if self.data is not None else DATA


class MockLifecycleClient:
    def __init__(self):
        self.events = []
        self.claimed = False
        self.promoted_bytes = None
        self.completed_payload = None

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, traceback):
        return False

    @contextmanager
    def stream(self, method, url, timeout=None):
        self.events.append(("download", method, url))
        yield MockLifecycleResponse(data=DATA)

    def post(self, url, **kwargs):
        if url.endswith("/api/internal/capstones/inspection/claim"):
            self.events.append(("claim",))
            if self.claimed:
                return MockLifecycleResponse(payload={"job": None})
            self.claimed = True
            return MockLifecycleResponse(payload={"job": make_job()})
        if url.endswith("/scan"):
            self.events.append(("scan",))
            self.assert_scanner_auth(kwargs)
            return MockLifecycleResponse(payload={"status": "clean"})
        if url.endswith("/api/internal/capstones/inspection/complete"):
            self.events.append(("complete",))
            self.completed_payload = kwargs["json"]
            return MockLifecycleResponse()
        if url.endswith("/api/internal/capstones/inspection/fail"):
            self.events.append(("fail",))
            raise AssertionError("A clean mock submission must not be failed.")
        raise AssertionError(f"Unexpected POST destination: {url}")

    def assert_scanner_auth(self, kwargs):
        headers = kwargs.get("headers", {})
        if headers.get("Authorization") != "Bearer unit-test-scanner-token":
            raise AssertionError("The scanner request did not include its service token.")

    def put(self, url, **kwargs):
        self.events.append(("promote", url))
        self.promoted_bytes = kwargs["content"]
        return MockLifecycleResponse(status=201)


class InspectorWorkerLifecycleTests(unittest.TestCase):
    def test_mock_backend_lifecycle_claims_downloads_scans_parses_promotes_and_completes(self):
        import threading

        digest = hashlib.sha256(DATA).hexdigest()
        parser_result = {
            "status": "clean",
            "upload_id": UPLOAD_ID,
            "sha256": digest,
            "report": {
                "inspection_version": "test",
                "file": {"sha256": digest, "byte_size": len(DATA)},
                "artifacts": [],
            },
        }
        client = MockLifecycleClient()
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            inbox = root / "inbox"
            processing = root / "processing"
            outbox = root / "outbox"
            inbox.mkdir()
            processing.mkdir()
            outbox.mkdir()

            def mock_parser_handoff(upload_id, filename, content_type, data, file_digest):
                upload_dir = inbox / upload_id
                upload_dir.mkdir()
                (upload_dir / "input.bin").write_bytes(data)
                client.events.append(("parse", upload_id, hashlib.sha256((upload_dir / "input.bin").read_bytes()).hexdigest()))
                (outbox / f"{upload_id}.json").write_text(json.dumps(parser_result), encoding="utf-8")

            with (
                patch.object(worker, "API_BASE", "https://backend.example"),
                patch.object(worker, "API_TOKEN", "unit-test-inspector-token-at-least-32"),
                patch.object(worker, "STORAGE_HOST", "gihfupzvdpyrmynqgukz.supabase.co"),
                patch.object(worker, "INBOX", inbox),
                patch.object(worker, "PROCESSING", processing),
                patch.object(worker, "OUTBOX", outbox),
                patch.object(worker, "SHUTDOWN", threading.Event()),
                patch.object(worker, "MAX_JOBS", 1),
                patch.object(worker.httpx, "Client", return_value=client),
                patch.object(worker, "_write_parser_job", side_effect=mock_parser_handoff) as write_parser_job,
            ):
                worker.run()

        write_parser_job.assert_called_once_with(UPLOAD_ID, "submission.csv", "text/csv", DATA, digest)

        self.assertEqual(
            [event[0] for event in client.events],
            ["claim", "download", "scan", "parse", "promote", "complete"],
        )
        self.assertEqual(client.promoted_bytes, DATA)
        self.assertIsNotNone(client.completed_payload)
        self.assertEqual(client.completed_payload["upload_id"], UPLOAD_ID)
        self.assertEqual(client.completed_payload["claim_token"], "test-claim-token")
        self.assertEqual(client.completed_payload["sha256"], digest)
        self.assertEqual(client.completed_payload["inspection_report"], parser_result["report"])
        self.assertEqual(client.events[3][2], digest)
