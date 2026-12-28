# Learnora private upload scanner

This is a separate, private service. It runs ClamAV and exposes one authenticated
HTTPS scanning endpoint. It does not store uploaded files.

## Deploy

Deploy this directory as a Docker web service on a container host that supports
persistent CPU/memory allocation. Set:

- `FILE_SCANNER_TOKEN`: a long random secret (at least 32 random bytes).
- `PORT`: supplied automatically by most container hosts; defaults to 8080.

Use the provider's HTTPS URL as `FILE_SCANNER_URL` in the Learnora backend and
set the same secret as `FILE_SCANNER_TOKEN` there. Do not expose port 3310;
ClamAV listens on loopback only. Restrict the public service to HTTPS and keep
the scanner token private. The service accepts raw file bytes at `POST /scan`
with `Authorization: Bearer <token>`. `GET /health` reports ready only when
ClamAV answers its health probe.

The service downloads fresh ClamAV signatures at startup and refreshes them
periodically. If signatures or the daemon are unavailable, scanning fails
closed and Learnora must not store or release the upload.

## Limits and operations

- Maximum file size: 50 MiB.
- ClamAV archive inspection is enabled; Learnora does not extract archives.
- Give the container at least 1 GiB RAM and sufficient CPU for concurrent scans.
- Configure provider request/body limits to at least 50 MiB and a request timeout
  of at least 180 seconds.
- Monitor service health and signature-update logs. Keep the scanner private
  behind HTTPS and the bearer token; never log file contents or tokens.
- A clean ClamAV verdict is one layer of defence, not a guarantee that a file
  is harmless. Uploaded files must still be opened in trusted, patched software.
