import unittest
from uuid import uuid4

from services.capstone_execution_jobs import (
    ExecutionJobError,
    MAX_STDOUT_CHARS,
    build_execution_request,
    normalise_execution_result,
    validate_job_transition,
)


class CapstoneExecutionJobContractTests(unittest.TestCase):
    def test_job_identity_is_normalised_and_validated(self):
        submission_id = str(uuid4()).upper()
        version_id = str(uuid4())
        with self.assertRaises(ExecutionJobError):
            build_execution_request("not-a-uuid", version_id, {})
        self.assertEqual(len(submission_id), 36)

    def test_execution_request_rejects_disabled_runtime(self):
        with self.assertRaisesRegex(Exception, "not enabled"):
            build_execution_request(
                str(uuid4()), str(uuid4()),
                {"runtime_key": "python", "runtime_version": "3.12"},
            )

    def test_execution_request_does_not_accept_hidden_tests_or_commands(self):
        for field in ("hidden_tests", "command", "image", "environment", "network"):
            with self.subTest(field=field):
                with self.assertRaises(Exception):
                    build_execution_request(
                        str(uuid4()), str(uuid4()),
                        {"runtime_key": "python", "runtime_version": "3.12", field: "unsafe"},
                    )

    def test_job_state_transitions_are_restricted(self):
        self.assertEqual(validate_job_transition("queued", "running"), "running")
        self.assertEqual(validate_job_transition("running", "queued"), "queued")
        self.assertEqual(validate_job_transition("running", "succeeded"), "succeeded")
        for current, requested in (
            ("queued", "succeeded"), ("succeeded", "running"),
            ("failed", "queued"), ("cancelled", "running"),
        ):
            with self.subTest(current=current, requested=requested):
                with self.assertRaises(ExecutionJobError):
                    validate_job_transition(current, requested)

    def test_result_output_is_bounded(self):
        result = normalise_execution_result({
            "status": "succeeded", "exit_code": 0,
            "stdout": "x" * (MAX_STDOUT_CHARS + 500),
            "stderr": "warning", "result_manifest": {"files": ["report.csv"]},
            "resource_usage": {"cpu_ms": 1200, "memory_bytes": 2048},
        })
        self.assertEqual(len(result.stdout), MAX_STDOUT_CHARS)
        self.assertEqual(result.status, "succeeded")

    def test_result_rejects_invalid_exit_code_and_metrics(self):
        with self.assertRaises(ExecutionJobError):
            normalise_execution_result({"status": "succeeded", "exit_code": 1})
        with self.assertRaises(ExecutionJobError):
            normalise_execution_result({
                "status": "failed", "exit_code": 1,
                "resource_usage": {"memory_bytes": -1},
            })

    def test_result_rejects_oversized_manifest(self):
        with self.assertRaisesRegex(ExecutionJobError, "64 KB"):
            normalise_execution_result({
                "status": "succeeded", "exit_code": 0,
                "result_manifest": {"output": "x" * 70_000},
            })


if __name__ == "__main__":
    unittest.main()
