"""Pure validation helpers for learner-supplied capstone references."""
from __future__ import annotations

import re
from urllib.parse import urlsplit


def validate_public_https_url(value: str | None) -> str | None:
    if value is None or not value.strip():
        return None
    value = value.strip()
    parsed = urlsplit(value)
    if parsed.scheme != "https" or not parsed.hostname:
        raise ValueError("Use a public HTTPS URL.")
    if parsed.username or parsed.password or parsed.port not in (None, 443):
        raise ValueError("The URL must not contain credentials or a non-standard port.")
    host = parsed.hostname.rstrip(".").lower()
    if host in {"localhost", "localhost.localdomain"} or host.endswith((".localhost", ".local", ".internal", ".test")):
        raise ValueError("Private or local network addresses are not accepted.")
    if re.fullmatch(r"[0-9.]+", host) or ":" in host:
        raise ValueError("Use a public domain name rather than an IP address.")
    if any(ord(char) < 33 for char in value):
        raise ValueError("The URL contains invalid characters.")
    return value


def validate_commit_sha(value: str | None) -> str | None:
    if value is None or not value.strip():
        return None
    value = value.strip().lower()
    if not re.fullmatch(r"(?:[a-f0-9]{40}|[a-f0-9]{64})", value):
        raise ValueError("Enter a full 40- or 64-character commit SHA.")
    return value
