# Capstone execution provider selection: Piston and Oracle Always Free

Status: compatibility review; no provider approved or provisioned  
Date: 2026-12-30  
Branch: `main`

## Decision

Do not provision the Piston + Oracle Always Free combination yet. The initial pairing is not validated for the target architecture, and the Oracle Always Free x86 option is too constrained to assume it can host a useful multi-language execution service.

## Verified constraints

- Oracle Always Free Ampere A1 offers up to 2 OCPUs and 12 GB RAM per tenancy, but it is ARM-based.
- Oracle's Always Free AMD VM.Standard.E2.1.Micro is only 1/8 OCPU and 1 GB RAM.
- Piston's published installation instructions use the `ghcr.io/engineer-man/piston` image. The upstream ARM issue documents an `linux/amd64` image being run on an `linux/arm64` host and an `exec format error`.
- Piston's published README uses Isolate inside Docker and documents a privileged Docker invocation. This must not be deployed on a host that contains Learnora credentials, databases, or other sensitive workloads.
- Piston's public API is not generally free for new users; the only plausible no-software-fee path is self-hosting, which still requires compute and operational support.
- Piston supports a broad language list, but this does not establish that every runtime package is available, maintained, or tested on ARM64.
- Piston's standard execute endpoint is a language-runtime interface, not by itself a complete multi-file project builder, dependency resolver, hidden-test verifier, or SQL database orchestration service.

## Source references

- Oracle Always Free resources and shape limits: https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm
- Piston installation, runtime catalogue, security model and license: https://github.com/engineer-man/piston
- Piston ARM support issue: https://github.com/engineer-man/piston/issues/659
- Piston API contract: https://github.com/engineer-man/piston/blob/master/docs/api-v2.md

## Required validation before choosing Piston

1. Build the Piston API and Isolate components natively for ARM64; do not use QEMU emulation as the production assumption.
2. Build or obtain ARM64 runtime packages for every runtime proposed for the first pilot.
3. Verify cgroup v2, namespaces, chroot and Isolate behavior on the actual Oracle A1 kernel and Docker version.
4. Run adversarial tests for network denial, metadata access, host filesystem access, process exhaustion, memory exhaustion, disk exhaustion, output flooding, timeout cleanup and cross-job isolation.
5. Place the Piston host in a dedicated VM with no Supabase, AI, storage, or application secrets. Expose its API only through an authenticated TLS reverse proxy and restrict ingress to the trusted worker.
6. Confirm actual resource usage and concurrency under realistic Python, SQL and multi-file project workloads.
7. Confirm runtime version pinning and reproducible image/package hashes.

If native ARM validation fails, do not fall back to the 1 GB AMD micro VM for production. Re-evaluate a free, commercially permitted x86 host or a different provider. Any paid option requires explicit approval.

## Worker integration progress

The backend now has a provider-neutral execution worker scaffold at `backend-python/services/capstone_execution_worker.py`. It:
- atomically claims jobs through the proposed queue RPC;
- verifies submission/version identity and the exact no-secrets, no-network, hidden-tests-excluded policy;
- retrieves only clean, learner-owned files from the private Learnora resources bucket;
- checks file paths, sizes and SHA-256 integrity;
- sends files to an injected provider adapter;
- normalises and bounds execution results;
- completes jobs using the fencing lease token;
- leaves provider/network failures retryable by allowing the lease to expire.

The worker is not connected to a cron route and cannot execute anything until the queue migration is reviewed/applied and a provider adapter is approved. No learner code has been executed.

## Non-goals

- No Oracle tenancy or VM provisioning.
- No production database migration.
- No public Piston endpoint.
- No deployment or provider enablement.
- No paid compute or API usage.
