# Learnora private upload scanner

This private container service runs ClamAV and exposes an authenticated HTTPS
scan endpoint. It does not persist uploaded bytes. The ClamAV daemon listens
only on loopback; do not expose port 3310.

Set the project environment variable `FILE_SCANNER_TOKEN` as a Secret for both
the backend and scanner services. The backend receives `FILE_SCANNER_URL`
automatically through the private Vercel service binding. The scanner service
receives the same `FILE_SCANNER_TOKEN` secret.

The service downloads ClamAV signatures at startup and refreshes them every
two hours. It refuses to start without an initial signature database and
reports ready only after ClamAV responds to its health probe.

Limits: 50 MiB per file, 180-second scan timeout, archive inspection enabled.
Give the container at least 1 GiB RAM and sufficient CPU. Never log file bytes
or the bearer token. Any unavailable or inconclusive scan blocks release.
