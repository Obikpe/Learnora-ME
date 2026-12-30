# Capstone upload security boundary

## Security objective

An uploaded capstone file is hostile input until proven otherwise. A file extension, browser MIME value, successful upload, or antivirus-clean verdict does not establish that a complex parser can safely open it.

The application must not execute learner code. Pheonix must not receive raw uploaded files, and the main Learnora API must not parse untrusted office, PDF, image, notebook, or archive content in its normal application process.

## Implemented pipeline

1. FastAPI creates a private quarantine upload intent and records only file metadata. Learner, staff and Practice Lab browsers upload directly to Supabase Storage using path-specific signed upload URLs.
2. The upload remains `pending` until the client confirms the upload. FastAPI changes the record to `queued`; it does not download the object.
3. The separately deployed inspector worker authenticates to FastAPI and claims one queued record using a fencing token. FastAPI creates a short-lived signed download URL and a path-specific signed upload URL for the clean destination. It returns URLs and metadata only.
4. The network-connected worker downloads the quarantined object directly from Supabase Storage, verifies its recorded byte size, and sends the bytes to the existing authenticated ClamAV gateway. The worker has no Supabase database credentials or service-role key.
5. After a clean malware verdict, the worker writes the bytes to a private, separate parser work volume. The parser container has no network interface, no API/scanner/storage/database credentials, a read-only root filesystem, no Linux capabilities, bounded CPU/memory/processes and a per-file parser subprocess timeout.
6. The offline parser validates file signatures and structures, rejects unsafe archives and active document content, and extracts bounded static evidence. It never executes learner code, macros, scripts, notebook cells or embedded content.
7. The worker uploads the verified bytes to the clean private storage path using the path-specific signed upload URL, then sends FastAPI only the SHA-256 hash, inspection version and bounded JSON evidence. The callback is protected by a long random shared token and a claim-token fence.
8. FastAPI records the clean path and inspection evidence, then removes the quarantine object. Staff resource uploads are registered as capstone resources only after the same isolated pipeline succeeds. Practice Lab attachments use the same worker and parser before they can be attached to a project submission.
9. Pheonix reads only the stored inspection JSON and written learner response. The AI assessment worker no longer downloads or opens learner attachments. Practice Lab project submissions also require a completed inspection record before attachment acceptance.

Capstone resource records also store the inspection version and bounded report. The learner API signs download URLs only for resources with a completed inspection record. Older resource rows without that evidence are hidden from learners; staff must create a new capstone version and re-upload those resources before publishing the new version. Existing published briefs remain available, but their unverified legacy attachments are not served.

The original file bytes do not pass through FastAPI. FastAPI handles upload authorisation, queue state, signed URL issuance, metadata and inspection results.

The legacy `/process-upload-queue` endpoint is retained for compatibility but no longer performs file processing. The separate inspector polls the authenticated claim endpoint.

## Deployment status

The worker and offline parser source, Dockerfile and Compose configuration are in `capstone-inspector/`. The parser runs with `network_mode: none`; the worker is the only component with outbound connectivity. The Compose file is a hardened baseline, not a complete host firewall. The host must restrict worker egress to the Learnora internal API, the exact Supabase Storage hostname and the ClamAV gateway, and block private, loopback, link-local and cloud metadata destinations.

The inspection migration is committed as a draft and has not been applied. The worker has not been deployed or provisioned. `CAPSTONE_INSPECTION_ENABLED` remains unset/false, so file-based Pheonix assessment remains disabled until the migration and isolated worker are deployed, tested end-to-end and explicitly enabled.

A `clean` upload means the ClamAV gateway returned clean, the isolated parser accepted the format and produced bounded evidence, the clean copy was written, and the result was stored against the active inspection lease. It does not prove that every possible exploit, malicious document feature, prompt injection or harmful behaviour has been ruled out.
## Required isolated inspection service

The production design must separate four trust zones:

- **Upload quarantine:** private object storage; untrusted files only; no public URLs.
- **Malware and format gateway:** isolated service that retrieves the quarantine object using a narrowly scoped, short-lived capability, verifies its expected size and SHA-256, performs format validation and malware scanning, and returns a signed verdict bound to that exact hash.
- **Document inspection sandbox:** disposable, unprivileged, network-denied environment with no Supabase, database, backend, AI-provider, or cloud credentials. It parses only allowlisted formats and emits bounded JSON evidence. It never executes learner code, macros, scripts, notebook cells, embedded objects, or external relationships.
- **Pheonix assessment:** receives only bounded, sanitised JSON evidence and the written learner response. It cannot fetch storage objects, open URLs, access original files, or invoke a runtime.

The inspection service must be a separate deployment and security principal from FastAPI. It must have:
- non-root execution, read-only base filesystem, ephemeral scratch storage and no host mounts;
- network egress denied, including metadata endpoints, private networks and Learnora services;
- strict CPU, memory, wall-clock, process, file-count, expanded-size, recursion and output limits;
- pinned and patched parser dependencies, including hardened XML parsing;
- archive traversal, duplicate-path, symlink, encrypted-entry, compression-ratio and decompressed-size checks;
- rejection of macros, embedded active objects, external document relationships, password-protected files and unsupported formats;
- content-disarm/reconstruction or safe text extraction where applicable;
- per-file SHA-256 provenance and immutable inspection version metadata;
- structured failure states that route to staff, never a learner failure;
- disposable workers and automatic cleanup after every job.

A clean antivirus verdict is one input to this boundary, not a substitute for parser isolation or content-disarm controls.

## Current code hardening

- The upload validator fails closed if the scanner URL/token is missing, the gateway is unavailable, or the response is inconclusive.
- ZIP-based uploads have size, entry-count, path traversal, encrypted-entry, symbolic-link and compression-ratio checks.
- Office ZIP packages reject macros, embedded active objects, external workbook links and external relationships.
- DOCX/ODT/PPTX and Tableau XML inspection now use `defusedxml` rather than the standard XML parser.
- Nested document and project archive readers reject unsafe paths, duplicate entries, symlinks, encrypted entries and extreme compression ratios.
- Tests cover malicious XML, archive traversal, macro and embedded-object paths, external relationships, compression bombs and scanner fail-closed behaviour.

These checks reduce risk but do not make in-process parsing safe against unknown parser vulnerabilities. The AI file gate therefore remains disabled.

## Re-enabling file-based AI assessment

Do not enable it by setting an environment variable alone. Re-enable only after:
1. the isolated malware/format and document inspection services are deployed separately;
2. the application sends files to those services without parsing them in FastAPI;
3. signed inspection results bind to the exact upload hash and capstone submission;
4. Pheonix receives only bounded structured evidence;
5. adversarial archive, XML, office, PDF, notebook and prompt-injection tests pass;
6. a security review confirms the service cannot reach Learnora secrets or internal networks;
7. CI and an explicit production approval are complete.

No production migration, infrastructure provisioning, deployment, or paid service is authorised by this document.
