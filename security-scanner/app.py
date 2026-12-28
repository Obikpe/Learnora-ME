"""Private malware-scanning gateway for Learnora uploads.

This service is deployed separately from Vercel. It exposes no file storage:
bytes are streamed to the local ClamAV daemon and discarded after the verdict.
"""
import hmac
import os
import socket

from fastapi import FastAPI, Header, HTTPException, Request

MAX_FILE_BYTES = 50 * 1024 * 1024
CLAMD_HOST = "127.0.0.1"
CLAMD_PORT = 3310
SCAN_TIMEOUT_SECONDS = 180
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


def _clamd_command(command: bytes, payload: bytes | None = None) -> str:
    with socket.create_connection((CLAMD_HOST, CLAMD_PORT), timeout=5) as client:
        client.settimeout(SCAN_TIMEOUT_SECONDS)
        client.sendall(command)
        if payload is not None:
            client.sendall(b"zINSTREAM\0")
            view = memoryview(payload)
            for offset in range(0, len(view), 64 * 1024):
                chunk = view[offset:offset + 64 * 1024]
                client.sendall(len(chunk).to_bytes(4, "big"))
                client.sendall(chunk)
            client.sendall((0).to_bytes(4, "big"))
        response = bytearray()
        while len(response) < 4096:
            block = client.recv(1024)
            if not block:
                break
            response.extend(block)
            if b"\0" in block or b"\n" in block:
                break
    return bytes(response).decode("utf-8", errors="replace").strip("\0\r\n ")


def _authorise(authorization: str | None) -> None:
    expected = os.getenv("FILE_SCANNER_TOKEN", "")
    supplied = (authorization or "").removeprefix("Bearer ").strip()
    if not expected or not supplied or not hmac.compare_digest(supplied, expected):
        raise HTTPException(status_code=401, detail="Unauthorised")


@app.get("/health")
def health():
    try:
        response = _clamd_command(b"zPING\0")
        if response != "PONG":
            raise RuntimeError("Unexpected ClamAV health response")
        return {"status": "ready", "engine": "ClamAV"}
    except Exception:
        raise HTTPException(status_code=503, detail="Malware scanner is not ready") from None


@app.post("/scan")
async def scan_file(
    request: Request,
    authorization: str | None = Header(default=None),
):
    _authorise(authorization)
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > MAX_FILE_BYTES:
                raise HTTPException(status_code=413, detail="File exceeds the scanning limit")
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid content length") from None

    payload = await request.body()
    if not payload:
        raise HTTPException(status_code=422, detail="Empty file")
    if len(payload) > MAX_FILE_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds the scanning limit")

    try:
        result = _clamd_command(b"", payload)
    except Exception:
        raise HTTPException(status_code=503, detail="Malware scanner is unavailable") from None

    if result.endswith("FOUND"):
        return {"status": "infected"}
    if result.endswith("OK"):
        return {"status": "clean"}
    raise HTTPException(status_code=503, detail="Malware scanner returned an inconclusive result")
