import os
import subprocess
import sys
import tempfile
import unittest
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import parser


@unittest.skipUnless(os.geteuid() == parser.SUPERVISOR_UID and os.getegid() == parser.SUPERVISOR_GID and parser.SHARED_GID in os.getgroups(), "Requires the restricted parser supervisor container")
class PerUploadParserIsolationTests(unittest.TestCase):
    def test_parser_identity_cannot_read_or_write_outside_its_upload(self):
        effective = None
        with open("/proc/self/status", encoding="utf-8") as status_file:
            for line in status_file:
                if line.startswith("CapEff:"):
                    effective = int(line.split()[1], 16)
        self.assertIsNotNone(effective)
        self.assertEqual(effective, (1 << 0) | (1 << 6) | (1 << 7))

        test_root = parser.PROCESSING / f"isolation-{uuid.uuid4()}"
        test_root.mkdir(mode=0o711)
        os.chmod(test_root, 0o711)
        upload_a = str(uuid.uuid4())
        upload_b = str(uuid.uuid4())
        directory_a = test_root / upload_a
        directory_b = test_root / upload_b

        for directory, contents in ((directory_a, "alpha"), (directory_b, "bravo")):
            directory.mkdir(mode=0o750)
            os.chmod(directory, 0o750)
            (directory / "input.bin").write_text(contents, encoding="utf-8")
            os.chmod(directory / "input.bin", 0o400)
            (directory / "job.json").write_text("{}", encoding="utf-8")
            os.chmod(directory / "job.json", 0o400)
            os.chown(directory / "input.bin", parser.WORKER_UID, parser.SHARED_GID)
            os.chown(directory / "job.json", parser.WORKER_UID, parser.SHARED_GID)
            os.chown(directory, parser.WORKER_UID, parser.SHARED_GID)

        temp_dir = None
        try:
            parser._install_network_seccomp()
            uid_a, gid_a = parser._prepare_private_job(directory_a, upload_a)
            parser._prepare_private_job(directory_b, upload_b)
            with self.assertRaises(PermissionError):
                (directory_a / "input.bin").read_bytes()
            temp_dir = tempfile.mkdtemp(prefix="learnora-isolation-test-", dir="/tmp")
            os.chown(temp_dir, uid_a, gid_a)

            probe = r'''
import os
import resource
import socket
import sys
from pathlib import Path
import parser

parser._install_child_seccomp()
own = Path(sys.argv[1])
other = Path(sys.argv[2])
assert (own / "input.bin").read_text(encoding="utf-8") == "alpha"
assert (own / "job.json").read_text(encoding="utf-8") == "{}"
with open("/proc/self/status", encoding="utf-8") as status_file:
    status = {line.split(":")[0]: line.split(":", 1)[1].strip() for line in status_file if ":" in line}
assert all(int(status[key], 16) == 0 for key in ("CapEff", "CapPrm", "CapInh", "CapAmb"))
assert int(status["CapBnd"], 16) == 193
assert status["NoNewPrivs"] == "1"
assert resource.getrlimit(resource.RLIMIT_NPROC) == (1, 1)
try:
    socket.socket()
except PermissionError:
    pass
else:
    raise SystemExit("The parser opened a network socket")
try:
    os.fork()
except PermissionError:
    pass
else:
    raise SystemExit("The parser created a child process")

try:
    os.chown(other / "input.bin", os.getuid(), os.getgid())
except PermissionError:
    pass
else:
    raise SystemExit("The parser changed ownership of another upload")
try:
    os.setuid(0)
except PermissionError:
    pass
else:
    raise SystemExit("The parser regained a privileged identity")

for target in (other / "input.bin", Path("/shared/inbox"), Path("/shared/outbox")):
    try:
        if target.name in {"inbox", "outbox"}:
            list(target.iterdir())
        else:
            target.read_bytes()
    except PermissionError:
        pass
    else:
        raise SystemExit("The parser accessed another upload or a shared queue")

try:
    list(own.parent.iterdir())
except PermissionError:
    pass
else:
    raise SystemExit("The parser listed sibling upload directories")

for target in (own / "unauthorised.txt", own / "input.bin"):
    try:
        target.write_text("no")
    except PermissionError:
        pass
    else:
        raise SystemExit("The parser wrote into the read-only upload")
'''
            completed = subprocess.run(
                [sys.executable, "-c", probe, str(directory_a), str(directory_b)],
                cwd=str(directory_a),
                env={
                    "PATH": "/usr/local/bin:/usr/bin:/bin",
                    "PYTHONPATH": "/app",
                    "PYTHONDONTWRITEBYTECODE": "1",
                },
                stdin=subprocess.DEVNULL,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                timeout=15,
                start_new_session=True,
                preexec_fn=lambda: parser._apply_child_limits_and_identity(uid_a, gid_a, temp_dir),
            )
            self.assertEqual(completed.returncode, 0, completed.stderr or completed.stdout)
            self.assertFalse((directory_a / "unauthorised.txt").exists())
            with self.assertRaises(PermissionError):
                (directory_b / "input.bin").read_text(encoding="utf-8")
        finally:
            if temp_dir:
                parser._cleanup_private_directory(Path(temp_dir))
            parser._cleanup_private_directory(test_root)


    def test_real_csv_inspection_returns_only_bounded_report(self):
        import hashlib
        import json

        upload_id = str(uuid.uuid4())
        directory = parser.PROCESSING / upload_id
        data = b"region,sales\nLagos,120\nAbuja,95\n"
        directory.mkdir(mode=0o750)
        os.chmod(directory, 0o750)
        (directory / "input.bin").write_bytes(data)
        os.chmod(directory / "input.bin", 0o400)
        metadata = {
            "upload_id": upload_id,
            "filename": "sample.csv",
            "content_type": "text/csv",
            "byte_size": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
        }
        (directory / "job.json").write_text(json.dumps(metadata), encoding="utf-8")
        os.chmod(directory / "job.json", 0o400)
        os.chown(directory / "input.bin", parser.WORKER_UID, parser.SHARED_GID)
        os.chown(directory / "job.json", parser.WORKER_UID, parser.SHARED_GID)
        os.chown(directory, parser.WORKER_UID, parser.SHARED_GID)
        try:
            uid, gid = parser._prepare_private_job(directory, upload_id)
            result = parser._run_parser(directory, upload_id, uid, gid)
            self.assertEqual(result["status"], "clean")
            self.assertEqual(result["sha256"], hashlib.sha256(data).hexdigest())
            self.assertEqual(result["report"]["specialist"], "dataset_csv_v1")
            self.assertEqual(result["report"]["evidence"]["column_names"], ["region", "sales"])
            parser._publish_result(upload_id, result)
            published = json.loads((parser.OUTBOX / f"{upload_id}.json").read_text(encoding="utf-8"))
            self.assertEqual(published["upload_id"], upload_id)
            self.assertEqual(published["status"], "clean")
        finally:
            (parser.OUTBOX / f"{upload_id}.json").unlink(missing_ok=True)
            parser._cleanup_private_directory(directory)


if __name__ == "__main__":
    unittest.main()
