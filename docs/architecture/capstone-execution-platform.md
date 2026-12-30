# Learnora ME Capstone Execution Platform

Status: Architecture decision / implementation plan  
Scope: Learner website capstone assessments only. Teams is out of scope.  
Branch: `main`  
Production changes: None. This document does not authorise a deployment, paid service, or production database migration.

## Current operating decision (30 December 2026)

**Approved operating mode: submission, static inspection, advisory AI assessment, and mandatory staff review only.**

Learner code is not executed. No sandbox provider is selected, provisioned, or connected. The runtime registry, execution-job service, execution worker, and execution-job migration are dormant scaffolding for a future phase. They must not be scheduled, imported into the live request path, or enabled by a feature flag until a provider has been reviewed and the user has explicitly approved the provider, costs, migration, and deployment.

Current workflow:

1. Learners submit written evidence, verified uploads, repository references, and/or live project URLs.
2. Files pass the existing quarantine, type validation, malware scan, and private-storage workflow.
3. Supported files may receive bounded static inspection. Static inspection is not execution or proof that a project runs.
4. The free AI assessment route may provide a preliminary, rubric-grounded assessment when the evidence can be inspected reliably.
5. Every outcome is routed to the staff review queue. AI cannot issue the final learner outcome.
6. Staff inspect the original brief, rubric, learner response, links, and verified uploaded files, then record criterion-level marks, evidence, learner feedback, and the reason for the human decision.
7. Only the authoritative staff decision can update the learner's capstone result and course-completion state.

Technical failures and unsupported artefacts are review cases, not learner failures. This mode must remain usable even if the AI assessment route is unavailable.

No provider credentials, new infrastructure, paid services, production database migrations, or deployments are authorised by this decision.

## Decision

Build a provider-neutral, multi-language execution service for capstone submissions. The service must run untrusted learner artefacts only inside short-lived, isolated microVMs or an equivalently strong isolation boundary. It must not execute learner code in FastAPI, Vercel Functions, the existing AI worker, or a shared application container.

The runtime registry is extensible. Learnora should be able to add language runtimes and versions without changing the learner submission API or the AI/human assessment workflow. "Support all languages" means the architecture is not hard-coded to Python and SQL; it does not mean promising that every language, compiler, framework, or version is available on day one.

## Current repository state

- Learner submissions enter through `backend-python/routers/capstones.py`.
- Files are quarantined, scanned, and stored in the existing private `learnora-resources` bucket.
- `backend-python/routers/internal_capstones.py::process_capstone_evaluation_queue` claims one submitted capstone and currently performs bounded, static inspection before sending evidence to the AI assessor.
- `backend-python/services/capstone_specialist_evaluators.py` statically inspects CSV, XLSX, Python, notebooks, SQL, JavaScript/TypeScript, HTML, ZIP projects and PBIX metadata. It explicitly does not execute learner code.
- AI evaluation is preliminary; staff review remains authoritative.
- The current worker routes repository/live-site submissions and unsupported artefacts to staff review.
- The current capstone schema stores submissions, uploaded files, rubric criteria and evaluations. No execution-job table or sandbox provider integration exists.
- The existing capstone upload policy does not yet cover the full multi-language source/build artefact matrix.

The static inspector remains useful as a cheap first pass and fallback. It must never be described as runtime verification.

## Architecture

```text
Learner website
  -> existing authenticated capstone submission API
  -> private quarantine + malware scan
  -> submission validator and project runtime manifest
  -> durable execution job queue
  -> execution orchestrator (trusted control plane)
       -> runtime registry (language + pinned runtime version)
       -> sandbox provider adapter
            -> disposable isolated execution environment
       -> result normaliser
  -> project-specific verifier / hidden-test adapter
  -> execution evidence attached to the assessment
  -> existing AI preliminary assessment
  -> mandatory staff verification
  -> existing authoritative completion and notification flow
```

The control plane may read trusted project configuration and issue narrowly scoped, short-lived instructions. It must never expose Supabase service-role credentials, AI keys, storage credentials, signing secrets, or provider credentials to a sandbox.

The sandbox must have no network access by default. If a future project genuinely requires network access, it must use a separately reviewed allowlist proxy and must not have access to private IP ranges, cloud metadata endpoints, Learnora domains, or internal services.

## Runtime registry

Each runtime is a trusted, versioned manifest maintained by Learnora. Learner submissions cannot select arbitrary images, shell commands, compiler flags, package registries, or environment variables.

A runtime definition should include:

- Stable runtime key and pinned version.
- Source file extensions and accepted project layouts.
- Immutable image reference/digest maintained by Learnora.
- Fixed preparation, compile, execute and result-collection adapters.
- Approved preinstalled packages and dependency lock policy.
- CPU, memory, wall-clock, process, disk, output and file-count limits.
- Expected output formats and test adapter.
- Supported platform/architecture and runtime lifecycle state.

Initial language families to design for:

| Family | Runtime targets |
|---|---|
| Data and scientific computing | Python, R, Julia |
| SQL and databases | SQLite, DuckDB, PostgreSQL, MySQL-compatible SQL |
| Web | JavaScript, TypeScript, HTML, CSS, Node.js |
| General-purpose | C, C++, C#, Java, Go, Rust, Ruby, PHP |
| Mobile / application | Kotlin, Swift, Dart |
| Shell / automation | Bash, PowerShell |
| Extensible later | Scala and additional maintained language runtimes |

The SQL family is a database execution adapter, not a shell runtime. Each SQL attempt receives a fresh database populated only with the capstone's controlled dataset. It never receives production credentials or a connection string to Learnora's Supabase project.

## Execution lifecycle

1. Validate the submission against the published capstone version and its declared submission requirements.
2. Confirm all files are malware-scanned, clean, and attached to the correct learner/submission.
3. Resolve the runtime only from the trusted capstone runtime manifest and allowlisted registry.
4. Create a durable execution job with an idempotency key and bounded retry policy.
5. Create a fresh sandbox with a pinned image, deny-all network policy, non-root user, read-only base filesystem, bounded writable scratch space, and explicit resource/time limits.
6. Transfer only the necessary learner artefacts and controlled project resources. Do not transfer application secrets or unrelated learner files.
7. Execute using a fixed runtime adapter. Package installation from the public internet is disabled. Dependencies must come from prebuilt, reviewed runtime images or a controlled offline dependency bundle.
8. Terminate the learner process group on timeout and enforce output, file and process limits.
9. Run hidden verification in a separate fresh verifier sandbox or an equally strong isolation boundary. Hidden tests must not be readable or writable by the learner process.
10. Collect bounded stdout/stderr, exit status, compiler diagnostics, test results, resource usage and hashes of relevant outputs.
11. Persist a normalised execution report and attach it to the existing assessment evidence.
12. Destroy the sandbox and all scratch storage, including on cancellation, failure and timeout.
13. Let AI interpret evidence against the exact brief/rubric. AI cannot finalise pass/fail; staff remains authoritative.

A sandbox infrastructure failure is a technical error or staff-review case, never a learner failure. A genuine test failure can be evidence for the assessor but must not itself bypass the rubric and staff review.

## Hidden-test isolation

Hidden tests must not be placed in a directory readable by the learner process. The preferred design is two independent environments:

- **Build/run environment:** learner source and approved public resources only.
- **Verification environment:** learner source/output copied as immutable input, hidden tests mounted separately, no learner-controlled process running concurrently, no network.

The verifier should produce signed/hashed, structured results. Do not rely on learner-provided test reports, notebook outputs, screenshots, or exit codes as proof of correctness.

## SQL isolation

- Provision a fresh database per attempt.
- Load only the versioned synthetic capstone dataset and schema.
- Use an unprivileged database user.
- Apply statement and query timeouts, memory/work limits, and row/result-size caps.
- Deny extension loading, filesystem access, external functions, remote data sources and outbound network access.
- Use read-only mode unless the project explicitly assesses table creation or data transformation; writable attempts remain disposable.
- Destroy the database after evidence collection.
- Never connect to the production Supabase database.

## Security baseline

- Strong microVM isolation (Firecracker or equivalent); a plain shared Docker container is not sufficient as the only boundary for hostile multi-tenant code.
- No network by default; explicit deny for loopback-to-host, private networks, link-local and metadata addresses.
- Non-root execution, dropped capabilities, no privileged mode, no host mounts, no Docker socket, no host PID/IPC namespace.
- Immutable, digest-pinned runtime images.
- Per-attempt CPU, memory, process count, wall time, disk, file count and output limits.
- Read-only base filesystem and ephemeral scratch filesystem.
- Short-lived, single-use sandbox credentials; ideally no secrets in the sandbox at all.
- Strict archive path validation and decompression limits before extraction.
- Redaction and bounded retention for logs; never store secrets or unlimited raw output.
- Per-user and global concurrency/rate limits to prevent resource exhaustion.
- Idempotent job claiming, lease expiry, cleanup reconciliation and audit events.
- Security tests for infinite loops, memory exhaustion, fork bombs, filesystem traversal, symlinks, archive bombs, attempted network access, metadata access, cross-tenant reads and sandbox cleanup after crashes.

## Data model proposal (not yet migrated)

Add a durable `course_capstone_execution_jobs` table rather than overloading `submission_payload` or mixing execution with AI evaluation.

Suggested fields:

- `id`, `submission_id`, `capstone_version_id`
- `runtime_key`, `runtime_version`, `provider_key`
- `status`: queued, claimed, running, succeeded, failed, timed_out, cancelled, needs_review
- `idempotency_key`, `attempt_count`, `lease_expires_at`
- `request_manifest` (trusted, validated configuration only)
- `result_manifest` (normalised, bounded evidence)
- `stdout_excerpt`, `stderr_excerpt`, `exit_code`, `resource_usage`
- `failure_code` (sanitised enum; no provider secrets)
- `queued_at`, `started_at`, `completed_at`, `created_at`, `updated_at`

Use a unique/idempotency constraint and an atomic database claim operation (e.g. a narrowly scoped SQL function using row locking / `SKIP LOCKED`). Do not use an unguarded select-then-update as a multi-worker queue claim. Add RLS policies so learner clients cannot read or write job internals; only trusted backend service-role code can access them.

Execution reports should be attached to `course_capstone_evaluations.evidence` or a dedicated execution-report relation with immutable references and content hashes. Avoid storing large binaries or unlimited logs in JSONB.

This schema is a proposal only. No production migration has been applied or approved.

## Provider adapter contract

The orchestrator should depend on a provider-neutral interface with operations equivalent to:

- `create_ephemeral_sandbox(config)`
- `write_input_files(sandbox, files)`
- `run_fixed_command(sandbox, runtime_command, limits)`
- `read_bounded_outputs(sandbox, paths, byte_limit)`
- `terminate(sandbox)`
- `destroy(sandbox)`

Provider-specific SDKs must remain behind adapters. The first adapter can target a commercially permitted Firecracker-based provider after cost and terms review. A self-hosted provider is an alternative only if Learnora can operate the host securely, patch it, monitor it, and pay for the underlying compute/network/storage. Open-source software does not make compute infrastructure free.

## Rollout

1. Implement language-neutral contracts, trusted runtime registry, job schema draft and tests. No code execution yet.
2. Add a sandbox provider adapter behind a disabled feature flag. Confirm provider commercial terms and costs before enabling.
3. Pilot Python and SQL with synthetic test projects, red-team tests and resource caps.
4. Add JavaScript/TypeScript, R, Java, C/C++, Go, PHP, C#, Rust and other runtimes through registry entries and verified images.
5. Extend the learner/staff UI to show execution status and evidence without exposing hidden tests or internal infrastructure.
6. Enable production execution only after security review, provider approval, migration approval and explicit deployment approval.

## Explicit non-goals

- No execution inside FastAPI or the AI assessment request.
- No production Supabase access from learner code.
- No arbitrary internet access or package installation.
- No automatic final pass/fail from execution or AI.
- No paid service, compute, storage or API usage without approval.
- No Teams development.
- No production migration or deployment as part of this architecture document.
