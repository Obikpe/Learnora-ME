"""Trusted, provider-neutral registry for capstone execution runtimes.

This module validates runtime declarations only. It never starts processes,
downloads images, installs packages, or executes learner-controlled commands.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Mapping


class RuntimeConfigurationError(ValueError):
    """Raised when a capstone requests an untrusted or unavailable runtime."""


@dataclass(frozen=True)
class RuntimeDefinition:
    key: str
    language: str
    family: str
    versions: tuple[str, ...]
    source_extensions: tuple[str, ...]
    enabled: bool = False
    provider_key: str | None = None
    image_digest: str | None = None
    dependency_profile: str = "none"


_ROWS = (
    ("python", "Python", "data", ("3.12",), (".py", ".ipynb")),
    ("r", "R", "data", ("4.4",), (".r", ".rmd", ".qmd")),
    ("julia", "Julia", "data", ("1.11",), (".jl",)),
    ("sql-postgres", "PostgreSQL SQL", "database", ("16",), (".sql",)),
    ("sql-mysql", "MySQL SQL", "database", ("8.4",), (".sql",)),
    ("sql-sqlite", "SQLite SQL", "database", ("3",), (".sql",)),
    ("sql-duckdb", "DuckDB SQL", "database", ("1",), (".sql",)),
    ("javascript", "JavaScript", "web", ("22",), (".js", ".jsx", ".mjs")),
    ("typescript", "TypeScript", "web", ("5",), (".ts", ".tsx")),
    ("html-css", "HTML and CSS", "web", ("static",), (".html", ".htm", ".css")),
    ("java", "Java", "general", ("21",), (".java",)),
    ("c", "C", "general", ("23",), (".c", ".h")),
    ("cpp", "C++", "general", ("23",), (".cc", ".cpp", ".cxx", ".hpp")),
    ("csharp", "C#", "general", ("10",), (".cs",)),
    ("go", "Go", "general", ("1.24",), (".go",)),
    ("rust", "Rust", "general", ("1.85",), (".rs",)),
    ("ruby", "Ruby", "general", ("3.4",), (".rb",)),
    ("php", "PHP", "general", ("8.4",), (".php",)),
    ("kotlin", "Kotlin", "application", ("2",), (".kt", ".kts")),
    ("swift", "Swift", "application", ("6",), (".swift",)),
    ("dart", "Dart", "application", ("3",), (".dart",)),
    ("bash", "Bash", "shell", ("5",), (".sh",)),
    ("powershell", "PowerShell", "shell", ("7",), (".ps1",)),
    ("scala", "Scala", "general", ("3",), (".scala",)),
)

RUNTIME_REGISTRY: dict[str, RuntimeDefinition] = {
    row[0]: RuntimeDefinition(row[0], row[1], row[2], row[3], row[4])
    for row in _ROWS
}

ALLOWED_MANIFEST_KEYS = frozenset({
    "runtime_key", "runtime_version", "dependency_profile",
    "required_files", "test_profile", "resource_profile",
})
ALLOWED_RESOURCE_PROFILES = frozenset({"small", "standard", "large"})
ALLOWED_TEST_PROFILES = frozenset({"static_only", "unit", "sql", "web_build"})


def validate_runtime_manifest(
    manifest: Mapping[str, Any],
    *,
    available_runtimes: Mapping[str, RuntimeDefinition] | None = None,
) -> dict[str, Any]:
    """Validate trusted capstone config; reject arbitrary learner instructions."""
    if not isinstance(manifest, Mapping):
        raise RuntimeConfigurationError("The runtime manifest must be an object.")
    unknown = set(manifest) - ALLOWED_MANIFEST_KEYS
    if unknown:
        raise RuntimeConfigurationError(
            "Unsupported runtime manifest field(s): " + ", ".join(sorted(map(str, unknown)))
        )

    runtime_key = str(manifest.get("runtime_key") or "").strip().lower()
    registry = available_runtimes if available_runtimes is not None else RUNTIME_REGISTRY
    runtime = registry.get(runtime_key)
    if runtime is None:
        raise RuntimeConfigurationError("The requested runtime is not registered.")
    if not runtime.enabled or not runtime.provider_key or not runtime.image_digest:
        raise RuntimeConfigurationError("The requested runtime is registered but not enabled.")

    version = str(manifest.get("runtime_version") or "").strip()
    if version not in runtime.versions:
        raise RuntimeConfigurationError("The requested runtime version is not approved.")
    dependency_profile = str(manifest.get("dependency_profile") or "none").strip()
    if dependency_profile != runtime.dependency_profile:
        raise RuntimeConfigurationError("The dependency profile is not approved for this runtime.")

    required_files = manifest.get("required_files") or []
    if (
        not isinstance(required_files, list)
        or len(required_files) > 50
        or any(not isinstance(item, str) or not item.strip() or len(item) > 180 for item in required_files)
    ):
        raise RuntimeConfigurationError("required_files must contain at most 50 valid filenames.")

    test_profile = str(manifest.get("test_profile") or "static_only")
    resource_profile = str(manifest.get("resource_profile") or "small")
    if test_profile not in ALLOWED_TEST_PROFILES:
        raise RuntimeConfigurationError("The test profile is not supported.")
    if resource_profile not in ALLOWED_RESOURCE_PROFILES:
        raise RuntimeConfigurationError("The resource profile is not supported.")

    return {
        "runtime_key": runtime.key,
        "runtime_version": version,
        "dependency_profile": dependency_profile,
        "required_files": [item.strip() for item in required_files],
        "test_profile": test_profile,
        "resource_profile": resource_profile,
        "provider_key": runtime.provider_key,
        "image_digest": runtime.image_digest,
    }
