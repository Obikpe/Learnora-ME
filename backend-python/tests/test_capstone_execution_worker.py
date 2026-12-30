import unittest
from types import SimpleNamespace

from services.capstone_execution_worker import (
    ExecutionWorkerError,
    _safe_relative_filename,
)


class CapstoneExecutionWorkerInputTests(unittest.TestCase):
    def test_accepts_safe_relative_names(self):
        self.assertEqual(_safe_relative_filename("analysis.py"), "analysis.py")
        self.assertEqual(_safe_relative_filename("src/main.py"), "src/main.py")

    def test_rejects_traversal_and_absolute_paths(self):
        for name in ("../secret.py", "/etc/passwd", "src/../../secret.py", ""):
            with self.subTest(name=name):
                with self.assertRaises(ExecutionWorkerError):
                    _safe_relative_filename(name)

    def test_rejects_windows_paths_and_drive_prefixes(self):
        for name in (r"..\secret.py", r"C:\temp\main.py"):
            with self.subTest(name=name):
                with self.assertRaises(ExecutionWorkerError):
                    _safe_relative_filename(name)

    def test_rejects_null_bytes_and_oversized_names(self):
        for name in ("bad\x00.py", "x" * 181 + ".py"):
            with self.subTest(name=name):
                with self.assertRaises(ExecutionWorkerError):
                    _safe_relative_filename(name)


if __name__ == "__main__":
    unittest.main()
