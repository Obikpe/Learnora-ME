-- Durable, provider-neutral capstone execution queue.
-- Additive only. This migration is a draft and must be reviewed before any
-- production database applies it. No provider is selected or enabled here.

CREATE TABLE IF NOT EXISTS public.course_capstone_execution_jobs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id uuid NOT NULL
        REFERENCES public.course_capstone_submissions(id) ON DELETE RESTRICT,
    capstone_version_id uuid NOT NULL
        REFERENCES public.course_capstone_versions(id) ON DELETE RESTRICT,
    idempotency_key uuid NOT NULL DEFAULT gen_random_uuid(),

    runtime_key text NOT NULL CHECK (length(btrim(runtime_key)) BETWEEN 1 AND 80),
    runtime_version text NOT NULL CHECK (length(btrim(runtime_version)) BETWEEN 1 AND 40),
    provider_key text NOT NULL CHECK (length(btrim(provider_key)) BETWEEN 1 AND 80),
    image_digest text NOT NULL CHECK (image_digest ~ '^sha256:[a-f0-9]{64}$'),

    status text NOT NULL DEFAULT 'queued'
        CHECK (status IN ('queued','running','succeeded','failed','cancelled')),
    attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    max_attempts integer NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 5),
    worker_id text,
    lease_token uuid,
    lease_expires_at timestamptz,
    last_heartbeat_at timestamptz,

    request_manifest jsonb NOT NULL
        CHECK (jsonb_typeof(request_manifest) = 'object')
        CHECK (NOT (request_manifest ? 'hidden_tests')),
    result_manifest jsonb NOT NULL DEFAULT '{}'::jsonb
        CHECK (jsonb_typeof(result_manifest) = 'object'),
    stdout_excerpt text NOT NULL DEFAULT '' CHECK (length(stdout_excerpt) <= 20000),
    stderr_excerpt text NOT NULL DEFAULT '' CHECK (length(stderr_excerpt) <= 12000),
    exit_code integer,
    resource_usage jsonb NOT NULL DEFAULT '{}'::jsonb
        CHECK (jsonb_typeof(resource_usage) = 'object'),
    failure_code text CHECK (failure_code IS NULL OR length(failure_code) <= 80),

    created_at timestamptz NOT NULL DEFAULT now(),
    started_at timestamptz,
    finished_at timestamptz,
    updated_at timestamptz NOT NULL DEFAULT now(),

    UNIQUE (submission_id, idempotency_key),
    CHECK (attempt_count <= max_attempts),
    CHECK (
        (status = 'running' AND worker_id IS NOT NULL AND lease_token IS NOT NULL
            AND lease_expires_at IS NOT NULL)
        OR
        (status <> 'running' AND lease_expires_at IS NULL)
    ),
    CHECK (
        (status IN ('succeeded','failed','cancelled') AND finished_at IS NOT NULL)
        OR
        (status IN ('queued','running') AND finished_at IS NULL)
    )
);

CREATE INDEX IF NOT EXISTS course_capstone_execution_jobs_queue_idx
    ON public.course_capstone_execution_jobs(created_at, id)
    WHERE status = 'queued';

CREATE INDEX IF NOT EXISTS course_capstone_execution_jobs_expired_lease_idx
    ON public.course_capstone_execution_jobs(lease_expires_at, created_at)
    WHERE status = 'running';

CREATE INDEX IF NOT EXISTS course_capstone_execution_jobs_submission_idx
    ON public.course_capstone_execution_jobs(submission_id, created_at DESC);

-- A submission can have at most one active execution attempt at a time.
CREATE UNIQUE INDEX IF NOT EXISTS course_capstone_execution_jobs_one_active_per_submission_idx
    ON public.course_capstone_execution_jobs(submission_id)
    WHERE status IN ('queued','running');

CREATE OR REPLACE FUNCTION public.validate_course_capstone_execution_job()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $execution_job_guard$
DECLARE
    v_submission_version uuid;
BEGIN
    IF TG_OP = 'INSERT' THEN
        SELECT capstone_version_id INTO v_submission_version
        FROM public.course_capstone_submissions
        WHERE id = NEW.submission_id;
        IF v_submission_version IS NULL OR v_submission_version <> NEW.capstone_version_id THEN
            RAISE EXCEPTION 'Execution job version must match its capstone submission.';
        END IF;
        IF COALESCE(NEW.request_manifest->'input_policy'->>'hidden_tests', '') <> 'excluded' THEN
            RAISE EXCEPTION 'Hidden tests must be excluded from learner execution requests.';
        END IF;
        RETURN NEW;
    END IF;

    IF NEW.submission_id <> OLD.submission_id
       OR NEW.capstone_version_id <> OLD.capstone_version_id
       OR NEW.idempotency_key <> OLD.idempotency_key
       OR NEW.runtime_key <> OLD.runtime_key
       OR NEW.runtime_version <> OLD.runtime_version
       OR NEW.provider_key <> OLD.provider_key
       OR NEW.image_digest <> OLD.image_digest
       OR NEW.request_manifest <> OLD.request_manifest THEN
        RAISE EXCEPTION 'Execution job identity and runtime request are immutable.';
    END IF;

    IF NEW.status <> OLD.status AND NOT (
        (OLD.status = 'queued' AND NEW.status IN ('running','cancelled')) OR
        (OLD.status = 'running' AND NEW.status IN ('queued','succeeded','failed','cancelled'))
    ) THEN
        RAISE EXCEPTION 'Invalid execution job status transition: % -> %.', OLD.status, NEW.status;
    END IF;
    RETURN NEW;
END;
$execution_job_guard$;

DROP TRIGGER IF EXISTS course_capstone_execution_job_guard
    ON public.course_capstone_execution_jobs;
CREATE TRIGGER course_capstone_execution_job_guard
BEFORE INSERT OR UPDATE ON public.course_capstone_execution_jobs
FOR EACH ROW EXECUTE FUNCTION public.validate_course_capstone_execution_job();

-- Atomically claim one job. SKIP LOCKED prevents two workers from receiving
-- the same queued row. Expired leases are retried with a fresh fencing token.
CREATE OR REPLACE FUNCTION public.claim_course_capstone_execution_job(
    p_worker_id text,
    p_lease_seconds integer DEFAULT 120
)
RETURNS SETOF public.course_capstone_execution_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $claim_execution_job$
DECLARE
    v_job_id uuid;
BEGIN
    IF p_worker_id IS NULL OR length(btrim(p_worker_id)) NOT BETWEEN 1 AND 120 THEN
        RAISE EXCEPTION 'A valid worker identifier is required.';
    END IF;
    IF p_lease_seconds IS NULL OR p_lease_seconds NOT BETWEEN 30 AND 600 THEN
        RAISE EXCEPTION 'Lease duration must be between 30 and 600 seconds.';
    END IF;

    -- Exhausted workers cannot leave jobs stuck in an expired running state.
    UPDATE public.course_capstone_execution_jobs
    SET status = 'failed',
        failure_code = 'lease_attempts_exhausted',
        lease_expires_at = NULL,
        worker_id = NULL,
        lease_token = NULL,
        finished_at = now(),
        updated_at = now()
    WHERE status = 'running'
      AND lease_expires_at <= now()
      AND attempt_count >= max_attempts;

    SELECT id INTO v_job_id
    FROM public.course_capstone_execution_jobs
    WHERE attempt_count < max_attempts
      AND (
          status = 'queued'
          OR (status = 'running' AND lease_expires_at <= now())
      )
    ORDER BY created_at, id
    FOR UPDATE SKIP LOCKED
    LIMIT 1;

    IF v_job_id IS NULL THEN
        RETURN;
    END IF;

    RETURN QUERY
    UPDATE public.course_capstone_execution_jobs
    SET status = 'running',
        attempt_count = attempt_count + 1,
        worker_id = btrim(p_worker_id),
        lease_token = gen_random_uuid(),
        lease_expires_at = now() + make_interval(secs => p_lease_seconds),
        last_heartbeat_at = now(),
        started_at = COALESCE(started_at, now()),
        updated_at = now()
    WHERE id = v_job_id
    RETURNING *;
END;
$claim_execution_job$;

COMMENT ON TABLE public.course_capstone_execution_jobs IS
    'Durable queue and bounded result metadata for isolated capstone execution. Learner access is backend-mediated only.';
COMMENT ON FUNCTION public.claim_course_capstone_execution_job(text, integer) IS
    'Atomically claims one queued or expired execution job and issues a fencing lease token.';

ALTER TABLE public.course_capstone_execution_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.course_capstone_execution_jobs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.course_capstone_execution_jobs TO service_role;
REVOKE DELETE ON public.course_capstone_execution_jobs FROM service_role;

REVOKE ALL ON FUNCTION public.claim_course_capstone_execution_job(text, integer)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_course_capstone_execution_job(text, integer)
    TO service_role;


-- A heartbeat and completion must present the current fencing token and an
-- unexpired lease. A worker from an earlier attempt therefore cannot publish
-- results after another worker has reclaimed the job.
CREATE OR REPLACE FUNCTION public.heartbeat_course_capstone_execution_job(
    p_job_id uuid,
    p_lease_token uuid,
    p_lease_seconds integer DEFAULT 120
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $heartbeat_execution_job$
DECLARE
    v_updated integer;
BEGIN
    IF p_lease_seconds IS NULL OR p_lease_seconds NOT BETWEEN 30 AND 600 THEN
        RAISE EXCEPTION 'Lease duration must be between 30 and 600 seconds.';
    END IF;

    UPDATE public.course_capstone_execution_jobs
    SET lease_expires_at = now() + make_interval(secs => p_lease_seconds),
        last_heartbeat_at = now(),
        updated_at = now()
    WHERE id = p_job_id
      AND status = 'running'
      AND lease_token = p_lease_token
      AND lease_expires_at > now();

    GET DIAGNOSTICS v_updated = ROW_COUNT;
    RETURN v_updated = 1;
END;
$heartbeat_execution_job$;

CREATE OR REPLACE FUNCTION public.finish_course_capstone_execution_job(
    p_job_id uuid,
    p_lease_token uuid,
    p_status text,
    p_exit_code integer,
    p_result_manifest jsonb DEFAULT '{}'::jsonb,
    p_stdout_excerpt text DEFAULT '',
    p_stderr_excerpt text DEFAULT '',
    p_resource_usage jsonb DEFAULT '{}'::jsonb,
    p_failure_code text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $finish_execution_job$
DECLARE
    v_updated integer;
BEGIN
    IF p_status IS NULL OR p_status NOT IN ('succeeded','failed') THEN
        RAISE EXCEPTION 'Execution completion status must be succeeded or failed.';
    END IF;
    IF (p_status = 'succeeded' AND p_exit_code IS DISTINCT FROM 0)
       OR (p_status = 'failed' AND p_exit_code = 0) THEN
        RAISE EXCEPTION 'Execution status and exit code do not agree.';
    END IF;
    IF p_result_manifest IS NULL OR jsonb_typeof(p_result_manifest) <> 'object'
       OR octet_length(p_result_manifest::text) > 65536 THEN
        RAISE EXCEPTION 'Execution result manifest must be an object no larger than 64 KB.';
    END IF;
    IF p_resource_usage IS NULL OR jsonb_typeof(p_resource_usage) <> 'object'
       OR octet_length(p_resource_usage::text) > 8192 THEN
        RAISE EXCEPTION 'Execution resource usage must be a bounded object.';
    END IF;
    IF length(COALESCE(p_stdout_excerpt, '')) > 20000
       OR length(COALESCE(p_stderr_excerpt, '')) > 12000
       OR length(COALESCE(p_failure_code, '')) > 80 THEN
        RAISE EXCEPTION 'Execution output exceeds the permitted size.';
    END IF;
    IF p_status = 'succeeded' AND p_failure_code IS NOT NULL THEN
        RAISE EXCEPTION 'Successful execution cannot include a failure code.';
    END IF;

    UPDATE public.course_capstone_execution_jobs
    SET status = p_status,
        exit_code = p_exit_code,
        result_manifest = p_result_manifest,
        stdout_excerpt = COALESCE(p_stdout_excerpt, ''),
        stderr_excerpt = COALESCE(p_stderr_excerpt, ''),
        resource_usage = p_resource_usage,
        failure_code = p_failure_code,
        worker_id = NULL,
        lease_token = NULL,
        lease_expires_at = NULL,
        finished_at = now(),
        updated_at = now()
    WHERE id = p_job_id
      AND status = 'running'
      AND lease_token = p_lease_token
      AND lease_expires_at > now();

    GET DIAGNOSTICS v_updated = ROW_COUNT;
    RETURN v_updated = 1;
END;
$finish_execution_job$;

REVOKE ALL ON FUNCTION public.heartbeat_course_capstone_execution_job(uuid, uuid, integer)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finish_course_capstone_execution_job(
    uuid, uuid, text, integer, jsonb, text, text, jsonb, text
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.heartbeat_course_capstone_execution_job(uuid, uuid, integer)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.finish_course_capstone_execution_job(
    uuid, uuid, text, integer, jsonb, text, text, jsonb, text
) TO service_role;
