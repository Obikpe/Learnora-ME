# Capstone inspection worker

This service inspects capstone submissions, staff capstone resources and Practice Lab project attachments outside FastAPI. It does not receive database credentials or call learner code.

## Process boundaries

- The worker runs as UID 10001. It claims authenticated jobs, downloads a short-lived signed quarantine URL, scans bytes through the malware scanner service, uploads a clean copy through a path-specific signed URL, and submits a hash-bound inspection report.
- The parser supervisor runs as UID 10002 with only CHOWN, SETUID and SETGID capabilities. It has no DAC_OVERRIDE or FOWNER and does not read upload bytes; it uses CHOWN only to transfer each upload to its parser child. The supervisor and root launcher remain trusted components.
- Each parser child receives a unique unprivileged UID/GID, no supplementary groups and no capabilities. It can access only its own upload's files. It cannot list sibling upload directories, read another upload, access the inbox/outbox, create processes or open network sockets. It can modify only its own private input files; it cannot create or alter files outside its job directory.
- The parser child returns its report through a supervisor-opened file descriptor with a 256 KiB file-size limit. The supervisor validates the report and publishes it for the worker.
- The trusted launcher filters environment variables separately: the worker receives only the API URL/token, scanner URL/token and storage hostname; the parser supervisor receives no service credentials.

The parser child runs with no-new-privileges, seccomp restrictions, a private temporary directory, CPU/address-space/file-size/open-file/process limits and a wall-clock timeout. Learner code, macros, notebook cells, scripts and embedded active content are never executed.

This is per-upload process/filesystem isolation inside a container, not a separate VM or per-upload container. Parser processes share the container kernel. The parser child is the untrusted boundary: it cannot access sibling jobs or service credentials. The parser supervisor and root launcher are trusted and retain the ability to manage job files; they must not be treated as hostile-code sandboxes.

## Runtime layouts

The Docker Compose layout runs the worker and parser supervisor in separate containers. The parser container has no network interface, a read-only root filesystem and only the three capabilities listed above.

The Vercel Daemon layout runs both processes in one 1 GiB container because Daemons do not share persistent volumes. The launcher starts the worker and parser supervisor as separate Unix identities; seccomp blocks network syscalls in the parser supervisor and parser child, while the worker retains the network access it needs. The daemon binds privately to the existing backend and scanner services. Its local work directory is ephemeral: if an instance restarts, the worker reclaims the database job and downloads the source object again.

## Configuration

The worker requires:

- LEARNORA_INTERNAL_API_URL: the private backend service binding.
- CAPSTONE_INSPECTOR_TOKEN: a random secret of at least 32 characters, shared with the backend internal routes.
- FILE_SCANNER_URL: the private scanner service binding.
- FILE_SCANNER_TOKEN: the scanner gateway token.
- CAPSTONE_STORAGE_HOST: the exact Supabase Storage hostname used by signed URLs.

Do not put these values in source files, frontend variables, image build arguments, or the parser supervisor environment.

Run one worker and one parser supervisor initially. Do not scale worker or parser concurrency until queue leases, workspace lifecycle and memory use have been tested.

Before enabling real learner inspection, complete an end-to-end test using the production backend, private Supabase quarantine/clean paths, malware scanner, internal claim/complete/fail endpoints and a real test submission. Confirm rejected/infected files are never promoted, successful reports are hash-bound, stale claims recover safely, and the parser cannot access another upload. Keep the backend feature flag disabled until those checks pass and activation is explicitly approved.
