# Capstone upload security boundary

## Security objective

An uploaded capstone file is hostile input until proven otherwise. A file extension, browser MIME value, successful upload, or antivirus-clean verdict does not establish that a complex parser can safely open it.

The application must not execute learner code. Pheonix must not receive raw uploaded files, and the main Learnora API must not parse untrusted office, PDF, image, notebook, or archive content in its normal application process.

## Current pipeline

1. The learner receives a short-lived signed upload URL for a private quarantine path in `learnora-resources`.
2. The upload record starts in `pending`; it is not eligible for submission assessment.
3. The upload queue checks the recorded byte size, validates the extension-controlled MIME and basic file structure, and sends the bytes to the separately deployed authenticated ClamAV gateway.
4. A malware detection or structural validation failure rejects the upload. Scanner unavailability or an inconclusive response leaves the upload unapproved and retries; it does not mark it clean.
5. Only a successful clean verdict is copied to a separate private path and marked `clean`.
6. Submission processing verifies that each attached upload is in the clean state before considering it.

Important limitation: the current API still downloads the quarantined bytes into its own process to perform validation and call the scanner gateway. The ClamAV gateway is separate, but the complete validation and parsing pipeline is not yet isolated from the application backend.

A `clean` upload currently means that the format checks passed and the configured malware scanner returned clean. It does not mean that every parser exploit, malicious document feature, prompt injection, or harmful behaviour has been ruled out.

## Fail-closed AI gate

File-based AI assessment is disabled until an independently isolated inspection service is available. File attachments are routed to the staff review queue instead of being opened by the current application worker or sent to Pheonix.

Text-only submissions may continue through the AI assessor. Learner text is still untrusted input and must never override the project brief, rubric, system instructions, or security policy.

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
