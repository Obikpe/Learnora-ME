import unittest
from dataclasses import replace

from services.capstone_runtime_registry import (
    RUNTIME_REGISTRY,
    RuntimeConfigurationError,
    validate_runtime_manifest,
)


class CapstoneRuntimeRegistryTests(unittest.TestCase):
    def test_registry_covers_multiple_language_families(self):
        expected = {
            "python", "r", "julia", "sql-postgres", "sql-mysql",
            "sql-sqlite", "sql-duckdb", "javascript", "typescript",
            "html-css", "java", "c", "cpp", "csharp", "go", "rust",
            "ruby", "php", "kotlin", "swift", "dart", "bash",
            "powershell", "scala",
        }
        self.assertTrue(expected.issubset(RUNTIME_REGISTRY))
        self.assertEqual(RUNTIME_REGISTRY["python"].source_extensions, (".py", ".ipynb"))

    def test_runtime_disabled_until_provider_and_image_are_approved(self):
        with self.assertRaisesRegex(RuntimeConfigurationError, "not enabled"):
            validate_runtime_manifest({"runtime_key": "python", "runtime_version": "3.12"})

    def test_valid_manifest_uses_only_trusted_provider_details(self):
        runtime = replace(
            RUNTIME_REGISTRY["python"], enabled=True,
            provider_key="test-provider", image_digest="sha256:" + "a" * 64,
        )
        result = validate_runtime_manifest(
            {"runtime_key": "python", "runtime_version": "3.12",
             "required_files": ["main.py"], "test_profile": "unit",
             "resource_profile": "standard"},
            available_runtimes={"python": runtime},
        )
        self.assertEqual(result["provider_key"], "test-provider")
        self.assertEqual(result["image_digest"], "sha256:" + "a" * 64)
        self.assertNotIn("command", result)

    def test_rejects_unregistered_runtime(self):
        with self.assertRaisesRegex(RuntimeConfigurationError, "not registered"):
            validate_runtime_manifest({"runtime_key": "arbitrary-image"})

    def test_rejects_unapproved_version(self):
        runtime = replace(
            RUNTIME_REGISTRY["python"], enabled=True,
            provider_key="p", image_digest="sha256:" + "b" * 64,
        )
        with self.assertRaisesRegex(RuntimeConfigurationError, "version is not approved"):
            validate_runtime_manifest(
                {"runtime_key": "python", "runtime_version": "latest"},
                available_runtimes={"python": runtime},
            )

    def test_rejects_commands_images_and_other_untrusted_fields(self):
        for key in ("command", "image", "environment", "network", "package_url"):
            with self.subTest(key=key):
                with self.assertRaisesRegex(RuntimeConfigurationError, "Unsupported"):
                    validate_runtime_manifest({"runtime_key": "python", key: "untrusted"})

    def test_rejects_unapproved_test_and_resource_profiles(self):
        runtime = replace(
            RUNTIME_REGISTRY["python"], enabled=True,
            provider_key="p", image_digest="sha256:" + "c" * 64,
        )
        for key, value in (("test_profile", "arbitrary"), ("resource_profile", "unlimited")):
            with self.subTest(key=key):
                with self.assertRaises(RuntimeConfigurationError):
                    validate_runtime_manifest(
                        {"runtime_key": "python", "runtime_version": "3.12", key: value},
                        available_runtimes={"python": runtime},
                    )

    def test_rejects_invalid_required_files(self):
        runtime = replace(
            RUNTIME_REGISTRY["python"], enabled=True,
            provider_key="p", image_digest="sha256:" + "d" * 64,
        )
        with self.assertRaisesRegex(RuntimeConfigurationError, "required_files"):
            validate_runtime_manifest(
                {"runtime_key": "python", "runtime_version": "3.12",
                 "required_files": ["ok.py", 7]},
                available_runtimes={"python": runtime},
            )


if __name__ == "__main__":
    unittest.main()
