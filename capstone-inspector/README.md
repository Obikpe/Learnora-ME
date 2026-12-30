# Capstone inspection worker

This is a separately deployed worker for capstone submissions, staff capstone resources and Practice Lab project attachments. It does not run inside FastAPI and has no Supabase database credentials.

## Services

- `capstone-inspector` polls the authenticated internal API for capstone and Practice Lab jobs, downloads one short-lived signed quarantine URL, sends the bytes to the existing malware-scanning gateway, uploads a clean copy through a path-specific signed upload URL, and submits only a hash-bound inspection report.
- `capstone-parser` has no network interface and receives no API, storage, scanner, database, or AI credentials. It validates and inspects one file at a time from a private shared work volume.

The parser image copies the same inspection modules used by the backend so the evidence format remains consistent. Parser output is bounded JSON. Learner code, macros, notebook cells, scripts and embedded active content are never executed.

## Configuration

Create a private environment file outside source control with:

- `LEARNORA_INTERNAL_API_URL`: the backend origin, without a trailing slash.
- `CAPSTONE_INSPECTOR_TOKEN`: a random secret of at least 32 characters, configured identically in the backend and worker.
- `FILE_SCANNER_URL`: the existing private ClamAV gateway origin.
- `FILE_SCANNER_TOKEN`: the scanner gateway token.
- `CAPSTONE_STORAGE_HOST`: the exact Supabase Storage hostname used by the signed URLs, for example the project's `*.supabase.co` host.

Do not put these values in the repository, frontend variables, image build arguments, or parser container environment.

Build and start with Docker Compose from this directory. The parser has `network_mode: none`, a read-only root filesystem, no Linux capabilities, no-new-privileges, process/memory/CPU limits, and only the private work volume. The network-connected worker has no database or Supabase service-role key; its only file access comes from short-lived, per-object signed URLs.

## Deployment boundary

The Compose file is a hardened starting point, not a complete production network policy. Before enabling it, deploy on a host with outbound firewall rules that permit only the Learnora internal API, the exact Supabase Storage hostname used by signed URLs, and the ClamAV gateway. The worker validates the Storage hostname and signed object path before following either URL. Block private, loopback, link-local and cloud metadata destinations. Do not expose the parser container or shared volume to the host or other applications.

Run one worker and one parser replica initially. The shared work volume is intentionally serialised. Do not scale parser replicas or worker replicas until per-job isolation and concurrency-safe workspaces are implemented.

The shared-volume design has a material residual risk: a compromised parser process can inspect other files and job metadata present in the shared volume, not only the file it is currently parsing. The parser has no network access or service credentials, but this does not prevent cross-upload access within that volume. Treat this as an unresolved isolation limitation. Before enabling inspection for real learner uploads, replace the shared workspace with per-job ephemeral storage mounted into a disposable parser container or equivalent isolated execution unit, and ensure the parser cannot access another job's data. Do not treat the current Compose setup as a hostile-file-grade per-job sandbox.

The backend feature flag remains disabled until the service is deployed, tested end-to-end, the per-job isolation boundary is addressed, and activation is explicitly approved. No production migration or deployment is performed by adding these files.
