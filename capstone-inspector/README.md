# Capstone inspection worker

This is a separately deployed worker for capstone submissions, staff capstone resources and Practice Lab project attachments. It does not run inside FastAPI and has no Supabase database credentials.

## Services

- capstone-inspector polls the authenticated internal API for capstone and Practice Lab jobs, downloads one short-lived signed quarantine URL, sends the bytes to the existing malware-scanning gateway, uploads a clean copy through a path-specific signed upload URL, and submits only a hash-bound inspection report.
- capstone-parser has no network interface and receives no API, storage, scanner, database, or AI credentials. Its trusted supervisor processes one upload at a time and starts a fresh unprivileged parser process for that upload.

The worker creates an upload directory with read-only files. The supervisor assigns those files to an upload-specific UID/GID and makes the directory searchable only by a known path. The parser process can read only its own two files; it cannot list sibling upload directories, read another upload, access the inbox/outbox, or write to the shared volume. Its only output channel is a supervisor-opened file descriptor with a 256 KiB file-size limit. The supervisor validates that output and publishes the result for the worker.

The supervisor runs as container root with only CHOWN, SETUID and SETGID capabilities. It does not have DAC_OVERRIDE or FOWNER; it cannot read the parser-owned upload files itself. The parser child drops all capabilities, supplementary groups and privileges before loading document-inspection modules. It also has no-new-privileges, no network, a read-only root filesystem, a private temporary directory, CPU/address-space/file-size/open-file/process limits and a wall-clock timeout.

The parser image copies the same inspection modules used by the backend so the evidence format remains consistent. Parser output is bounded JSON. Learner code, macros, notebook cells, scripts and embedded active content are never executed.

This is per-upload process/filesystem isolation inside one parser container, not a separate VM or per-upload container. Parser processes share the container kernel. The parser supervisor is trusted and can manage job directories, but cannot read the upload bytes after handing them to the unprivileged parser process.

## Configuration

Create a private environment file outside source control with:

- LEARNORA_INTERNAL_API_URL: the backend origin, without a trailing slash.
- CAPSTONE_INSPECTOR_TOKEN: a random secret of at least 32 characters, configured identically in the backend and worker.
- FILE_SCANNER_URL: the existing private ClamAV gateway origin.
- FILE_SCANNER_TOKEN: the scanner gateway token.
- CAPSTONE_STORAGE_HOST: the exact Supabase Storage hostname used by the signed URLs, for example the project's *.supabase.co host.

Do not put these values in the repository, frontend variables, image build arguments, or parser container environment.

Build and start with Docker Compose from this directory. The parser service requires the named volume to be created from the current image so the shared directory ownership and permissions are initialized correctly. Do not reuse a volume created by an older parser image unless its ownership and modes have been verified against the current Compose layout.

## Deployment boundary

The Compose file is a hardened service boundary, not a complete production network policy. Before enabling it, deploy on a host with outbound firewall rules that permit only the Learnora internal API, the exact Supabase Storage hostname used by signed URLs, and the ClamAV gateway. The worker validates the Storage hostname and signed object path before following either URL. Block private, loopback, link-local and cloud metadata destinations. Do not expose the parser container or shared volume to the host or other applications.

Run one worker and one parser replica initially. The shared work volume is intentionally serialised. Do not scale parser replicas or worker replicas until queue concurrency and workspace lifecycle have been tested.

Before enabling real learner inspection, complete an end-to-end test using the actual deployment host, private Supabase quarantine/clean paths, malware scanner, internal claim/complete/fail endpoints, and a real test submission. Confirm rejected/infected files are never promoted, successful reports are hash-bound, stale claims recover safely, and the host egress firewall is active. Keep the backend feature flag disabled until those checks pass and activation is explicitly approved. No production migration, secret change or deployment is performed by adding these files.
