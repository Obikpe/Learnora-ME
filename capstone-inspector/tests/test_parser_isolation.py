import json
import os
import subprocess
import sys
import tempfile
import unittest
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import parser


@unittest.skipUnless(os.geteuid() == 0 and os.getegid() == parser.SHARED_GID, "Requires the restricted parser supervisor container")
class PerUploadParserIsolationTests(unittest.TestCase):
    def test_parser_identity_cannot_read_another_upload_or_shared_queues(self):
        capabilities = {}
        with open("/proc/self/status", encoding="utf-8") as status_file:
            for line in status_file:
                if line.startswith("CapEff:"):
                    capabilities["effective"] = int(line.split()[1], 16)
        effective = capabilities["effective"]
        self.assertTrue(effective & (1 << 0))
        self.assertTrue(effective & (1 << 6))
        self.assertTrue(effective & (1 << 7))
        self.assertFalse(effective & (1 << 1))
        self.assertFalse(effective & (1 << 3))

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
            os.chmod(directory / "input.bin", 0o600)
            (directory / "job.json").write_text("{}", encoding="utf-8")
            os.chmod(directory / "job.json", 0o600)
            os.chown(directory / "input.bin", parser.WORKER_UID, parser.SHARED_GID)
            os.chown(directory / "job.json", parser.WORKER_UID, parser.SHARED_GID)
            os.chown(directory, parser.WORKER_UID, parser.SHARED_GID)

        temp_dir = None
        try:
            uid_a, gid_a = parser._prepare_private_job(directory_a, upload_a)
            parser._prepare_private_job(directory_b, upload_b)
            temp_dir = tempfile.mkdtemp(prefix="learnora-isolation-test-", dir="/tmp")
            os.chown(temp_dir, uid_a, gid_a)
            os.chmod(temp_dir, 0o700)

            probe = r'''
import os
import resource
import sys
from pathlib import Path

own = Path(sys.argv[1])
other = Path(sys.argv[2])
assert (own / "input.bin").read_text(encoding="utf-8") == "alpha"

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

with open("/proc/self/status", encoding="utf-8") as status_file:
    status = {line.split(":")[0]: line.split(":", 1)[1].strip() for line in status_file if ":" in line}
assert int(status["CapEff"], 16) == 0
assert status["NoNewPrivs"] == "1"
assert resource.getrlimit(resource.RLIMIT_NPROC) == (1, 1)

result = own / "result.json"
result.write_text('{"status":"clean"}', encoding="utf-8")
os.chmod(result, 0o644)
'''
            completed = subprocess.run(
                [sys.executable, "-c", probe, str(directory_a), str(directory_b)],
                cwd=str(directory_a),
                env={
                    "PATH": "/usr/local/bin:/usr/bin:/bin",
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
            self.assertEqual(json.loads((directory_a / "result.json").read_text(encoding="utf-8")), {"status": "clean"})
            self.assertEqual((directory_b / "input.bin").read_text(encoding="utf-8"), "bravo")
        finally:
            if temp_dir:
                parser._cleanup_private_directory(Path(temp_dir))
            parser._cleanup_private_directory(test_root)


if __name__ == "__main__":
    unittest.main()
