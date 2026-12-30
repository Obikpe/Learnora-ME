import unittest

from services.capstone_execution_contract import (
    ExecutionContractError,
    ExecutionResult,
    RESOURCE_PROFILES,
    build_sandbox_request,
    validate_execution_result,
)


class CapstoneExecutionContractTests(unittest.TestCase):
    def test_builds_deny_network_non_root_request(self):
        request = build_sandbox_request(
            runtime_key="python", runtime_version="3.12",
            image_digest="sha256:" + "a" * 64, resource_profile="standard",
        )
        self.assertFalse(request.network_enabled)
        self.assertFalse(request.run_as_root)
        self.assertFalse(request.mount_host_filesystem)
        self.assertFalse(request.expose_secrets)
        self.assertEqual(request.limits, RESOURCE_PROFILES["standard"])

    def test_rejects_mutable_or_invalid_image_reference(self):
        for digest in ("python:latest", "sha256:short", "sha256:" + "g" * 64):
            with self.subTest(digest=digest):
                with self.assertRaises(ExecutionContractError):
                    build_sandbox_request(
                        runtime_key="python", runtime_version="3.12",
                        image_digest=digest, resource_profile="small",
                    )

    def test_rejects_unknown_resource_profile(self):
        with self.assertRaisesRegex(ExecutionContractError, "resource profile"):
            build_sandbox_request(
                runtime_key="python", runtime_version="3.12",
                image_digest="sha256:" + "a" * 64, resource_profile="unlimited",
            )

    def test_rejects_provider_output_over_limit(self):
        result = ExecutionResult("succeeded", 0, "x" * 20, "", 10)
        with self.assertRaisesRegex(ExecutionContractError, "output exceeded"):
            validate_execution_result(result, max_output_bytes=10)

    def test_rejects_unknown_provider_status(self):
        result = ExecutionResult("passed", 0, "", "", 10)
        with self.assertRaisesRegex(ExecutionContractError, "unknown status"):
            validate_execution_result(result, max_output_bytes=100)

    def test_accepts_bounded_failure_as_evidence_not_final_decision(self):
        result = ExecutionResult("failed", 1, "assertion failed", "", 20)
        self.assertEqual(validate_execution_result(result, max_output_bytes=100), result)


if __name__ == "__main__":
    unittest.main()
