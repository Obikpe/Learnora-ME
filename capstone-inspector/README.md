# Capstone inspection worker

This service inspects capstone submissions, staff capstone resources and Practice Lab project attachments outside FastAPI. It does not receive database credentials or execute learner code.

## Process boundaries

- The worker runs as UID 10001. It claims authenticated jobs, downloads a short-lived signed quarantine URL, scans bytes through the malware scanner, uploads a clean copy through a path-specific signed URL, and submits a hash-bound inspection report.
- The parser supervisor runs as UID 10002 with only CHOWN, SETUID and SETGID capabilities. It does not read upload bytes; it uses CHOWN only to transfer each upload to its parser child. The supervisor remains trusted.
- Each parser child receives a unique unprivileged UID/GID, no supplementary groups and no capabilities. It can access only its own upload's files. It cannot read sibling uploads, access service credentials, create processes or open network sockets.
- The parser child returns its report through a supervisor-opened file descriptor with a 256 KiB file-size limit. The supervisor validates the report and publishes it for the worker.

The parser child runs with no-new-privileges, seccomp restrictions, a private temporary directory, CPU/address-space/file-size/open-file/process limits and a wall-clock timeout. Learner code, macros, notebook cells, scripts and embedded active content are never executed.

This is per-upload process/filesystem isolation inside a container, not a separate VM or per-upload container. Parser processes share the container kernel. The parser child is the untrusted boundary; the parser supervisor and its launcher remain trusted.

## GitHub Actions runtime

The scheduled GitHub Actions workflow starts the scanner and isolated parser containers, runs a bounded batch of up to five queued inspections, and removes the containers and temporary volume when the job ends. The worker exits when the queue is empty or the batch limit is reached. A later scheduled run can safely reclaim stale jobs.

The scanner runs inside the same Compose network as the worker. Its token is generated for each workflow run and is not stored in GitHub or the repository. The parser has no network access. GitHub Actions needs the `CAPSTONE_INSPECTOR_TOKEN` repository secret, set to the same value as the backend's internal inspector token. The workflow also uses the existing `CRON_SECRET` repository secret for upload cleanup and assessment-queue processing.

The workflow is scheduled every five minutes and can also be started manually. Production processing remains disabled unless the repository variable `CAPSTONE_INSPECTION_WORKER_ENABLED` is set to `true`. Pushes to the inspection files validate the Compose configuration and build all three images without contacting production. GitHub Actions runners are temporary; no VM or continuously running worker is required.

## Configuration

- `LEARNORA_INTERNAL_API_URL`: the backend URL.
- `CAPSTONE_INSPECTOR_TOKEN`: random secret of at least 32 characters, shared with the backend internal routes and configured as a GitHub Actions repository secret.
- `FILE_SCANNER_URL`: the private Compose scanner address.
- `FILE_SCANNER_TOKEN`: generated per workflow run.
- `CAPSTONE_STORAGE_HOST`: the exact Supabase Storage hostname used by signed URLs.

Do not put secrets in source files, frontend variables, image build arguments, or the parser environment.

Keep `CAPSTONE_INSPECTION_ENABLED` disabled until the complete end-to-end test passes. Verify clean and infected files, rejected structures, report hash binding, stale-claim recovery, per-upload isolation, and staff review before enabling learner-facing inspection.
