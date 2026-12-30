-- Free-first course capstone foundation (PD-021).
-- Additive only: does not alter existing Practice Lab rows, learner progress,
-- course completion, certificates, storage buckets or production data.
-- Apply only after the migration has been reviewed and the target DB is approved.

CREATE TABLE IF NOT EXISTS public.course_capstones (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id uuid NOT NULL UNIQUE REFERENCES public.learnora_courses(id) ON DELETE CASCADE,
    created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- Each published brief/rubric/resource set is immutable and versioned.
CREATE TABLE IF NOT EXISTS public.course_capstone_versions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    capstone_id uuid NOT NULL REFERENCES public.course_capstones(id) ON DELETE RESTRICT,
    version integer NOT NULL CHECK (version > 0),
    title text NOT NULL CHECK (length(btrim(title)) BETWEEN 3 AND 200),
    brief_markdown text NOT NULL DEFAULT '',
    project_type text NOT NULL DEFAULT 'general'
        CHECK (project_type IN ('data_analytics','web_development','software','written','general')),
    submission_requirements jsonb NOT NULL DEFAULT '{}'::jsonb
        CHECK (jsonb_typeof(submission_requirements) = 'object'),
    passing_score numeric(5,2) NOT NULL DEFAULT 70
        CHECK (passing_score BETWEEN 0 AND 100),
    is_published boolean NOT NULL DEFAULT false,
    published_at timestamptz,
    created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (capstone_id, version)
);

CREATE UNIQUE INDEX IF NOT EXISTS course_capstone_one_published_version_idx
    ON public.course_capstone_versions(capstone_id)
    WHERE is_published = true;

-- Existing courses retain their historical completion rules. New courses
-- require a published capstone before the course itself can be published.
ALTER TABLE public.learnora_courses
    ADD COLUMN IF NOT EXISTS capstone_required boolean NOT NULL DEFAULT false;
ALTER TABLE public.learnora_courses
    ALTER COLUMN capstone_required SET DEFAULT true;

CREATE TABLE IF NOT EXISTS public.course_capstone_resources (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    capstone_version_id uuid NOT NULL REFERENCES public.course_capstone_versions(id) ON DELETE RESTRICT,
    title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
    description text,
    resource_type text NOT NULL
        CHECK (resource_type IN ('dataset','data_dictionary','starter_file','reference','brief_asset')),
    storage_bucket text NOT NULL,
    storage_path text NOT NULL,
    file_name text NOT NULL,
    content_type text NOT NULL,
    byte_size bigint NOT NULL CHECK (byte_size > 0),
    sha256 text NOT NULL CHECK (sha256 ~ '^[a-fA-F0-9]{64}$'),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (capstone_version_id, storage_bucket, storage_path)
);

CREATE TABLE IF NOT EXISTS public.course_capstone_rubric_criteria (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    capstone_version_id uuid NOT NULL REFERENCES public.course_capstone_versions(id) ON DELETE RESTRICT,
    criterion_key text NOT NULL,
    title text NOT NULL CHECK (length(btrim(title)) BETWEEN 2 AND 160),
    description text NOT NULL,
    weight numeric(5,2) NOT NULL CHECK (weight > 0 AND weight <= 100),
    scoring_guide jsonb NOT NULL DEFAULT '{}'::jsonb
        CHECK (jsonb_typeof(scoring_guide) = 'object'),
    evidence_requirements jsonb NOT NULL DEFAULT '[]'::jsonb
        CHECK (jsonb_typeof(evidence_requirements) = 'array'),
    order_index integer NOT NULL DEFAULT 0,
    UNIQUE (capstone_version_id, criterion_key)
);

CREATE TABLE IF NOT EXISTS public.course_capstone_submissions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    capstone_id uuid NOT NULL REFERENCES public.course_capstones(id) ON DELETE RESTRICT,
    capstone_version_id uuid NOT NULL REFERENCES public.course_capstone_versions(id) ON DELETE RESTRICT,
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    enrolment_id uuid NOT NULL REFERENCES public.learnora_enrolments(id) ON DELETE RESTRICT,
    submission_number integer NOT NULL CHECK (submission_number > 0),
    idempotency_key uuid NOT NULL DEFAULT gen_random_uuid(),

    status text NOT NULL DEFAULT 'submitted'
        CHECK (status IN ('submitted','queued','processing','needs_review','passed','failed','returned','error')),
    text_response text,
    repository_url text,
    live_url text,
    source_commit_sha text,
    submission_payload jsonb NOT NULL DEFAULT '{}'::jsonb
        CHECK (jsonb_typeof(submission_payload) = 'object'),
    submitted_at timestamptz NOT NULL DEFAULT now(),
    processing_started_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (capstone_id, user_id, submission_number),
    UNIQUE (capstone_id, user_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS course_capstone_submissions_learner_idx
    ON public.course_capstone_submissions(user_id, capstone_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS course_capstone_submissions_status_idx
    ON public.course_capstone_submissions(status, submitted_at);

-- Capstone uploads have their own registry. Practice Lab uploads are bound
-- to projects/project_submissions and must never be repurposed for capstones.
CREATE TABLE IF NOT EXISTS public.course_capstone_uploads (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    capstone_version_id uuid NOT NULL REFERENCES public.course_capstone_versions(id) ON DELETE RESTRICT,
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    storage_bucket text NOT NULL DEFAULT 'learnora-resources' CHECK (storage_bucket = 'learnora-resources'),
    storage_path text NOT NULL UNIQUE,
    clean_storage_path text UNIQUE,
    file_name text NOT NULL,
    content_type text NOT NULL,
    byte_size bigint NOT NULL CHECK (byte_size > 0 AND byte_size <= 104857600),
    sha256 text,
    scan_status text NOT NULL DEFAULT 'pending'
        CHECK (scan_status IN ('pending','queued','scanning','clean','rejected','error')),
    rejection_reason text,
    scan_attempts integer NOT NULL DEFAULT 0 CHECK (scan_attempts >= 0),
    scan_started_at timestamptz,
    expires_at timestamptz NOT NULL,
    scanned_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS course_capstone_uploads_scan_queue_idx
    ON public.course_capstone_uploads(scan_status, created_at)
    WHERE scan_status IN ('queued','scanning');

CREATE TABLE IF NOT EXISTS public.course_capstone_submission_files (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id uuid NOT NULL REFERENCES public.course_capstone_submissions(id) ON DELETE CASCADE,
    upload_id uuid NOT NULL REFERENCES public.course_capstone_uploads(id) ON DELETE RESTRICT,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (submission_id, upload_id),
    UNIQUE (upload_id)
);

CREATE TABLE IF NOT EXISTS public.course_capstone_evaluations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id uuid NOT NULL REFERENCES public.course_capstone_submissions(id) ON DELETE RESTRICT,
    evaluator_kind text NOT NULL DEFAULT 'rules'
        CHECK (evaluator_kind IN ('rules','ai','human','hybrid')),
    evaluator_version text,
    rubric_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb
        CHECK (jsonb_typeof(rubric_snapshot) = 'object'),
    score numeric(5,2) CHECK (score BETWEEN 0 AND 100),
    passed boolean,
    confidence numeric(5,4) CHECK (confidence BETWEEN 0 AND 1),
    criterion_results jsonb NOT NULL DEFAULT '[]'::jsonb
        CHECK (jsonb_typeof(criterion_results) = 'array'),
    evidence jsonb NOT NULL DEFAULT '[]'::jsonb
        CHECK (jsonb_typeof(evidence) = 'array'),
    feedback text,
    limitations jsonb NOT NULL DEFAULT '[]'::jsonb
        CHECK (jsonb_typeof(limitations) = 'array'),
    status text NOT NULL DEFAULT 'processing'
        CHECK (status IN ('processing','needs_review','final','error')),
    reviewed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
    reviewed_at timestamptz,
    override_reason text,
    created_at timestamptz NOT NULL DEFAULT now(),
    finalized_at timestamptz
);

CREATE INDEX IF NOT EXISTS course_capstone_evaluations_submission_idx
    ON public.course_capstone_evaluations(submission_id, created_at DESC);

-- Enforce capstone readiness at the database boundary, not only in the UI.
CREATE OR REPLACE FUNCTION public.enforce_course_capstone_before_publish()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $capstone_guard$
DECLARE
    v_capstone_id uuid;
    v_version_id uuid;
    v_weight_total numeric;
BEGIN
    IF NEW.status = 'published' AND NEW.capstone_required IS TRUE THEN
        SELECT id INTO v_capstone_id
        FROM public.course_capstones
        WHERE course_id = NEW.id
        LIMIT 1;

        IF v_capstone_id IS NULL THEN
            RAISE EXCEPTION 'A course capstone is required before publishing this course.';
        END IF;

        SELECT id INTO v_version_id
        FROM public.course_capstone_versions
        WHERE capstone_id = v_capstone_id AND is_published = true
        LIMIT 1;

        IF v_version_id IS NULL THEN
            RAISE EXCEPTION 'A published course capstone version is required before publishing this course.';
        END IF;

        SELECT COALESCE(SUM(weight), 0) INTO v_weight_total
        FROM public.course_capstone_rubric_criteria
        WHERE capstone_version_id = v_version_id;

        IF ABS(v_weight_total - 100) > 0.01 THEN
            RAISE EXCEPTION 'The published course capstone rubric must total 100 points.';
        END IF;
    END IF;
    RETURN NEW;
END;
$capstone_guard$;

DROP TRIGGER IF EXISTS learnora_course_capstone_publish_guard ON public.learnora_courses;
CREATE TRIGGER learnora_course_capstone_publish_guard
BEFORE INSERT OR UPDATE OF status, capstone_required
ON public.learnora_courses
FOR EACH ROW
EXECUTE FUNCTION public.enforce_course_capstone_before_publish();

-- Published capstone versions and their rubric/resources cannot be edited in
-- place. Unpublishing is allowed only to supersede a version with a new one.
CREATE OR REPLACE FUNCTION public.protect_published_capstone_version()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $version_guard$
BEGIN
    IF TG_OP = 'DELETE' AND OLD.is_published THEN
        RAISE EXCEPTION 'Published capstone versions cannot be deleted.';
    END IF;
    IF TG_OP = 'UPDATE' AND OLD.is_published THEN
        IF ROW(
            NEW.capstone_id, NEW.version, NEW.title, NEW.brief_markdown,
            NEW.project_type, NEW.submission_requirements, NEW.passing_score,
            NEW.created_by, NEW.created_at
        ) IS DISTINCT FROM ROW(
            OLD.capstone_id, OLD.version, OLD.title, OLD.brief_markdown,
            OLD.project_type, OLD.submission_requirements, OLD.passing_score,
            OLD.created_by, OLD.created_at
        ) THEN
            RAISE EXCEPTION 'Published capstone versions are immutable. Create a new version.';
        END IF;
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$version_guard$;

DROP TRIGGER IF EXISTS course_capstone_version_immutable ON public.course_capstone_versions;
CREATE TRIGGER course_capstone_version_immutable
BEFORE UPDATE OR DELETE ON public.course_capstone_versions
FOR EACH ROW EXECUTE FUNCTION public.protect_published_capstone_version();

CREATE OR REPLACE FUNCTION public.protect_published_capstone_children()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $child_guard$
DECLARE
    v_version_id uuid;
BEGIN
    IF TG_OP IN ('UPDATE', 'DELETE') AND EXISTS (
        SELECT 1 FROM public.course_capstone_versions
        WHERE id = OLD.capstone_version_id AND is_published = true
    ) THEN
        RAISE EXCEPTION 'Resources and rubric criteria for a published capstone version are immutable.';
    END IF;
    IF TG_OP IN ('INSERT', 'UPDATE') AND EXISTS (
        SELECT 1 FROM public.course_capstone_versions
        WHERE id = NEW.capstone_version_id AND is_published = true
    ) THEN
        RAISE EXCEPTION 'Resources and rubric criteria for a published capstone version are immutable.';
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$child_guard$;

DROP TRIGGER IF EXISTS course_capstone_resource_immutable ON public.course_capstone_resources;
CREATE TRIGGER course_capstone_resource_immutable
BEFORE INSERT OR UPDATE OR DELETE ON public.course_capstone_resources
FOR EACH ROW EXECUTE FUNCTION public.protect_published_capstone_children();

DROP TRIGGER IF EXISTS course_capstone_rubric_immutable ON public.course_capstone_rubric_criteria;
CREATE TRIGGER course_capstone_rubric_immutable
BEFORE INSERT OR UPDATE OR DELETE ON public.course_capstone_rubric_criteria
FOR EACH ROW EXECUTE FUNCTION public.protect_published_capstone_children();

CREATE OR REPLACE FUNCTION public.validate_capstone_version_before_publish()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $publish_guard$
DECLARE
    v_weight_total numeric;
BEGIN
    IF NEW.is_published = true AND (TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND OLD.is_published IS DISTINCT FROM true)) THEN
        SELECT COALESCE(SUM(weight), 0) INTO v_weight_total
        FROM public.course_capstone_rubric_criteria
        WHERE capstone_version_id = NEW.id;
        IF ABS(v_weight_total - 100) > 0.01 THEN
            RAISE EXCEPTION 'A capstone version can only be published when its rubric totals 100 points.';
        END IF;
        NEW.published_at := COALESCE(NEW.published_at, now());
    END IF;
    RETURN NEW;
END;
$publish_guard$;

DROP TRIGGER IF EXISTS course_capstone_version_publish_validation ON public.course_capstone_versions;
CREATE TRIGGER course_capstone_version_publish_validation
BEFORE INSERT OR UPDATE OF is_published
ON public.course_capstone_versions
FOR EACH ROW EXECUTE FUNCTION public.validate_capstone_version_before_publish();

CREATE OR REPLACE FUNCTION public.validate_course_capstone_submission_scope()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $submission_scope_guard$
DECLARE
    v_course_id uuid;
    v_enrolment record;
    v_version_published boolean;
BEGIN
    SELECT c.course_id, v.is_published
    INTO v_course_id, v_version_published
    FROM public.course_capstones c
    JOIN public.course_capstone_versions v ON v.capstone_id = c.id
    WHERE c.id = NEW.capstone_id AND v.id = NEW.capstone_version_id;

    IF v_course_id IS NULL OR v_version_published IS DISTINCT FROM true THEN
        RAISE EXCEPTION 'Submission must target the currently published capstone version.';
    END IF;

    SELECT user_id, course_id, status INTO v_enrolment
    FROM public.learnora_enrolments
    WHERE id = NEW.enrolment_id;

    IF v_enrolment IS NULL
       OR v_enrolment.user_id <> NEW.user_id
       OR v_enrolment.course_id <> v_course_id
       OR v_enrolment.status NOT IN ('active','completed') THEN
        RAISE EXCEPTION 'Capstone submission must match the learner''s valid course enrolment.';
    END IF;
    RETURN NEW;
END;
$submission_scope_guard$;

DROP TRIGGER IF EXISTS course_capstone_submission_scope_guard ON public.course_capstone_submissions;
CREATE TRIGGER course_capstone_submission_scope_guard
BEFORE INSERT ON public.course_capstone_submissions
FOR EACH ROW EXECUTE FUNCTION public.validate_course_capstone_submission_scope();

-- A submitted attempt is append-only: only its workflow status may change.
CREATE OR REPLACE FUNCTION public.protect_course_capstone_submission()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $submission_guard$
BEGIN
    IF ROW(
        NEW.capstone_id, NEW.capstone_version_id, NEW.user_id, NEW.enrolment_id,
        NEW.submission_number, NEW.text_response, NEW.repository_url, NEW.live_url,
        NEW.source_commit_sha, NEW.submission_payload, NEW.submitted_at, NEW.created_at
    ) IS DISTINCT FROM ROW(
        OLD.capstone_id, OLD.capstone_version_id, OLD.user_id, OLD.enrolment_id,
        OLD.submission_number, OLD.text_response, OLD.repository_url, OLD.live_url,
        OLD.source_commit_sha, OLD.submission_payload, OLD.submitted_at, OLD.created_at
    ) THEN
        RAISE EXCEPTION 'Submitted capstone attempts are immutable. Create a new attempt instead.';
    END IF;
    RETURN NEW;
END;
$submission_guard$;

DROP TRIGGER IF EXISTS course_capstone_submission_immutable ON public.course_capstone_submissions;
CREATE TRIGGER course_capstone_submission_immutable
BEFORE UPDATE ON public.course_capstone_submissions
FOR EACH ROW EXECUTE FUNCTION public.protect_course_capstone_submission();

-- Final evaluations are immutable evidence. Corrections require a new review
-- record, preserving the previous decision and its audit trail.
CREATE OR REPLACE FUNCTION public.protect_final_course_capstone_evaluation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $evaluation_guard$
BEGIN
    IF OLD.status = 'final' THEN
        RAISE EXCEPTION 'Final capstone evaluations are immutable. Append a new evaluation instead.';
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$evaluation_guard$;

DROP TRIGGER IF EXISTS course_capstone_final_evaluation_immutable ON public.course_capstone_evaluations;
CREATE TRIGGER course_capstone_final_evaluation_immutable
BEFORE UPDATE OR DELETE ON public.course_capstone_evaluations
FOR EACH ROW EXECUTE FUNCTION public.protect_final_course_capstone_evaluation();

-- Uploaded objects are immutable after registration; only scan metadata changes.
CREATE OR REPLACE FUNCTION public.protect_course_capstone_upload_metadata()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $upload_guard$
BEGIN
    -- Quarantine object and client metadata remain fixed.
    IF ROW(
        NEW.capstone_version_id, NEW.user_id, NEW.storage_bucket, NEW.storage_path,
        NEW.file_name, NEW.content_type, NEW.byte_size, NEW.created_at
    ) IS DISTINCT FROM ROW(
        OLD.capstone_version_id, OLD.user_id, OLD.storage_bucket, OLD.storage_path,
        OLD.file_name, OLD.content_type, OLD.byte_size, OLD.created_at
    ) THEN
        RAISE EXCEPTION 'Registered capstone upload metadata is immutable.';
    END IF;

    IF OLD.sha256 IS NOT NULL AND NEW.sha256 IS DISTINCT FROM OLD.sha256 THEN
        RAISE EXCEPTION 'A verified upload digest cannot be changed.';
    END IF;
    IF OLD.clean_storage_path IS NOT NULL
       AND NEW.clean_storage_path IS DISTINCT FROM OLD.clean_storage_path THEN
        RAISE EXCEPTION 'A verified clean object path cannot be changed.';
    END IF;
    IF (NEW.sha256 IS DISTINCT FROM OLD.sha256 OR NEW.clean_storage_path IS DISTINCT FROM OLD.clean_storage_path)
       AND (NEW.scan_status <> 'clean'
            OR NEW.sha256 IS NULL
            OR NEW.sha256 !~ '^[a-fA-F0-9]{64}$'
            OR NEW.clean_storage_path IS NULL) THEN
        RAISE EXCEPTION 'Only a clean scan may set a valid digest and clean object path.';
    END IF;
    IF NEW.scan_status = 'clean'
       AND (NEW.sha256 IS NULL OR NEW.clean_storage_path IS NULL) THEN
        RAISE EXCEPTION 'A clean upload must have a verified digest and clean object path.';
    END IF;
    IF NOT (
        NEW.scan_status = OLD.scan_status
        OR (OLD.scan_status = 'pending' AND NEW.scan_status IN ('queued','rejected','error'))
        OR (OLD.scan_status = 'queued' AND NEW.scan_status IN ('scanning','error'))
        OR (OLD.scan_status = 'scanning' AND NEW.scan_status IN ('queued','clean','rejected','error'))
        OR (OLD.scan_status = 'error' AND NEW.scan_status IN ('queued','scanning'))
    ) THEN
        RAISE EXCEPTION 'Invalid capstone upload scan transition: % -> %.', OLD.scan_status, NEW.scan_status;
    END IF;
    RETURN NEW;
END;
$upload_guard$;

DROP TRIGGER IF EXISTS course_capstone_upload_metadata_immutable ON public.course_capstone_uploads;
CREATE TRIGGER course_capstone_upload_metadata_immutable
BEFORE UPDATE ON public.course_capstone_uploads
FOR EACH ROW EXECUTE FUNCTION public.protect_course_capstone_upload_metadata();

CREATE OR REPLACE FUNCTION public.validate_course_capstone_submission_file()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $submission_file_guard$
DECLARE
    v_submission record;
    v_upload record;
BEGIN
    SELECT user_id, capstone_version_id, status INTO v_submission
    FROM public.course_capstone_submissions
    WHERE id = NEW.submission_id;

    SELECT user_id, capstone_version_id, scan_status, expires_at INTO v_upload
    FROM public.course_capstone_uploads
    WHERE id = NEW.upload_id;

    IF v_submission IS NULL OR v_upload IS NULL THEN
        RAISE EXCEPTION 'Capstone submission or upload does not exist.';
    END IF;
    IF v_submission.user_id <> v_upload.user_id
       OR v_submission.capstone_version_id <> v_upload.capstone_version_id THEN
        RAISE EXCEPTION 'Capstone upload owner and version must match the submission.';
    END IF;
    IF v_submission.status <> 'submitted' THEN
        RAISE EXCEPTION 'Files can only be attached before capstone evaluation is queued.';
    END IF;
    IF v_upload.scan_status <> 'clean' OR v_upload.expires_at <= now() THEN
        RAISE EXCEPTION 'Only clean, unexpired capstone uploads can be attached.';
    END IF;
    RETURN NEW;
END;
$submission_file_guard$;

DROP TRIGGER IF EXISTS course_capstone_submission_file_validation ON public.course_capstone_submission_files;
CREATE TRIGGER course_capstone_submission_file_validation
BEFORE INSERT ON public.course_capstone_submission_files
FOR EACH ROW EXECUTE FUNCTION public.validate_course_capstone_submission_file();

CREATE OR REPLACE FUNCTION public.protect_course_capstone_submission_files()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $submission_file_immutable$
BEGIN
    RAISE EXCEPTION 'Capstone submission file links are immutable. Create a new submission attempt.';
END;
$submission_file_immutable$;

DROP TRIGGER IF EXISTS course_capstone_submission_file_immutable ON public.course_capstone_submission_files;
CREATE TRIGGER course_capstone_submission_file_immutable
BEFORE UPDATE OR DELETE ON public.course_capstone_submission_files
FOR EACH ROW EXECUTE FUNCTION public.protect_course_capstone_submission_files();

CREATE OR REPLACE FUNCTION public.validate_course_capstone_submission_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $submission_status_guard$
BEGIN
    IF NEW.status = OLD.status THEN RETURN NEW; END IF;
    IF NOT (
        (OLD.status = 'submitted' AND NEW.status IN ('queued','processing','needs_review','error')) OR
        (OLD.status = 'queued' AND NEW.status IN ('processing','needs_review','error')) OR
        (OLD.status = 'processing' AND NEW.status IN ('needs_review','passed','failed','returned','error')) OR
        (OLD.status = 'needs_review' AND NEW.status IN ('processing','passed','failed','returned','error')) OR
        (OLD.status = 'error' AND NEW.status IN ('queued','processing')) OR
        (OLD.status = 'error' AND NEW.status IN ('passed','failed') AND EXISTS (
            SELECT 1
            FROM public.course_capstone_evaluations e
            WHERE e.submission_id = OLD.id
              AND e.status = 'final'
              AND e.passed IS NOT DISTINCT FROM (NEW.status = 'passed')
        ))
    ) THEN
        RAISE EXCEPTION 'Invalid capstone submission status transition: % -> %.', OLD.status, NEW.status;
    END IF;
    RETURN NEW;
END;
$submission_status_guard$;

DROP TRIGGER IF EXISTS course_capstone_submission_status_guard ON public.course_capstone_submissions;
CREATE TRIGGER course_capstone_submission_status_guard
BEFORE UPDATE OF status ON public.course_capstone_submissions
FOR EACH ROW EXECUTE FUNCTION public.validate_course_capstone_submission_status();

CREATE OR REPLACE FUNCTION public.validate_final_course_capstone_evaluation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $evaluation_validation$
DECLARE
    v_passing_score numeric;
BEGIN
    IF NEW.status = 'final' THEN
        IF NEW.score IS NULL OR NEW.passed IS NULL OR jsonb_array_length(NEW.criterion_results) = 0
           OR jsonb_array_length(NEW.evidence) = 0 THEN
            RAISE EXCEPTION 'A final capstone evaluation requires a score, decision, criterion results and evidence.';
        END IF;
        SELECT v.passing_score INTO v_passing_score
        FROM public.course_capstone_submissions s
        JOIN public.course_capstone_versions v ON v.id = s.capstone_version_id
        WHERE s.id = NEW.submission_id;
        IF v_passing_score IS NULL OR NEW.passed IS DISTINCT FROM (NEW.score >= v_passing_score) THEN
            RAISE EXCEPTION 'Final capstone pass decision must match the published version passing score.';
        END IF;
        NEW.finalized_at := COALESCE(NEW.finalized_at, now());
    END IF;
    RETURN NEW;
END;
$evaluation_validation$;

DROP TRIGGER IF EXISTS course_capstone_evaluation_final_validation ON public.course_capstone_evaluations;
CREATE TRIGGER course_capstone_evaluation_final_validation
BEFORE INSERT OR UPDATE OF status, score, passed, criterion_results, evidence
ON public.course_capstone_evaluations
FOR EACH ROW EXECUTE FUNCTION public.validate_final_course_capstone_evaluation();

-- Atomic authoring operations. These RPCs are backend-only and keep rubric
-- replacement and version publication transactional.
CREATE OR REPLACE FUNCTION public.replace_course_capstone_rubric(
    p_version_id uuid,
    p_criteria jsonb
)
RETURNS integer
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $rubric_write$
DECLARE
    v_total numeric;
    v_count integer;
    v_distinct integer;
    v_inserted integer;
BEGIN
    IF jsonb_typeof(p_criteria) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'A rubric must be supplied as an array.';
    END IF;
    IF jsonb_array_length(p_criteria) = 0 THEN
        RAISE EXCEPTION 'A rubric must contain at least one criterion.';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.course_capstone_versions
        WHERE id = p_version_id AND is_published = false
    ) THEN
        RAISE EXCEPTION 'Only a draft capstone version can be edited.';
    END IF;

    SELECT
        count(*),
        count(DISTINCT item->>'criterion_key'),
        sum((item->>'weight')::numeric)
    INTO v_count, v_distinct, v_total
    FROM jsonb_array_elements(p_criteria) AS entries(item);

    IF v_count <> v_distinct THEN
        RAISE EXCEPTION 'Rubric criterion keys must be unique.';
    END IF;
    IF EXISTS (
        SELECT 1
        FROM jsonb_array_elements(p_criteria) AS entries(item)
        WHERE COALESCE(length(btrim(item->>'criterion_key')), 0) NOT BETWEEN 1 AND 80
           OR COALESCE(length(btrim(item->>'title')), 0) NOT BETWEEN 2 AND 160
           OR COALESCE(length(btrim(item->>'description')), 0) = 0
           OR (item->>'weight') IS NULL
           OR (item->>'weight')::numeric <= 0
           OR (item->>'weight')::numeric > 100
           OR (item ? 'scoring_guide' AND jsonb_typeof(item->'scoring_guide') <> 'object')
           OR (item ? 'evidence_requirements' AND jsonb_typeof(item->'evidence_requirements') <> 'array')
    ) THEN
        RAISE EXCEPTION 'One or more rubric criteria are invalid.';
    END IF;
    IF ABS(COALESCE(v_total, 0) - 100) > 0.01 THEN
        RAISE EXCEPTION 'Rubric weights must total 100 points.';
    END IF;

    DELETE FROM public.course_capstone_rubric_criteria
    WHERE capstone_version_id = p_version_id;

    INSERT INTO public.course_capstone_rubric_criteria (
        capstone_version_id, criterion_key, title, description, weight,
        scoring_guide, evidence_requirements, order_index
    )
    SELECT
        p_version_id,
        item->>'criterion_key',
        item->>'title',
        item->>'description',
        (item->>'weight')::numeric,
        COALESCE(item->'scoring_guide', '{}'::jsonb),
        COALESCE(item->'evidence_requirements', '[]'::jsonb),
        COALESCE((item->>'order_index')::integer, ordinality::integer - 1)
    FROM jsonb_array_elements(p_criteria) WITH ORDINALITY AS entries(item, ordinality);

    GET DIAGNOSTICS v_inserted = ROW_COUNT;
    RETURN v_inserted;
END;
$rubric_write$;

CREATE OR REPLACE FUNCTION public.publish_course_capstone_version(p_version_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $publish_version$
DECLARE
    v_capstone_id uuid;
    v_weight numeric;
BEGIN
    SELECT capstone_id INTO v_capstone_id
    FROM public.course_capstone_versions
    WHERE id = p_version_id AND is_published = false
    FOR UPDATE;

    IF v_capstone_id IS NULL THEN
        RAISE EXCEPTION 'Draft capstone version not found.';
    END IF;

    SELECT COALESCE(SUM(weight), 0) INTO v_weight
    FROM public.course_capstone_rubric_criteria
    WHERE capstone_version_id = p_version_id;
    IF ABS(v_weight - 100) > 0.01 THEN
        RAISE EXCEPTION 'A published capstone rubric must total 100 points.';
    END IF;

    UPDATE public.course_capstone_versions
    SET is_published = false
    WHERE capstone_id = v_capstone_id AND is_published = true;

    UPDATE public.course_capstone_versions
    SET is_published = true, published_at = now()
    WHERE id = p_version_id;

    -- Configuring a capstone makes it a completion requirement for this course.
    UPDATE public.learnora_courses
    SET capstone_required = true
    WHERE id = (
        SELECT c.course_id
        FROM public.course_capstones c
        WHERE c.id = v_capstone_id
    );

    RETURN p_version_id;
END;
$publish_version$;

-- No browser-facing policies: all access is mediated by the authenticated
-- backend, which enforces learner enrolment and staff permissions.
ALTER TABLE public.course_capstones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_capstone_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_capstone_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_capstone_rubric_criteria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_capstone_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_capstone_uploads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_capstone_submission_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_capstone_evaluations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON FUNCTION public.replace_course_capstone_rubric(uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.publish_course_capstone_version(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_course_capstone_rubric(uuid, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.publish_course_capstone_version(uuid) TO service_role;

REVOKE ALL ON public.course_capstones FROM anon, authenticated;
REVOKE ALL ON public.course_capstone_versions FROM anon, authenticated;
REVOKE ALL ON public.course_capstone_resources FROM anon, authenticated;
REVOKE ALL ON public.course_capstone_rubric_criteria FROM anon, authenticated;
REVOKE ALL ON public.course_capstone_submissions FROM anon, authenticated;
REVOKE ALL ON public.course_capstone_uploads FROM anon, authenticated;
REVOKE ALL ON public.course_capstone_submission_files FROM anon, authenticated;
REVOKE ALL ON public.course_capstone_evaluations FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_capstones TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_capstone_versions TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_capstone_resources TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_capstone_rubric_criteria TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_capstone_submissions TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_capstone_uploads TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_capstone_submission_files TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_capstone_evaluations TO service_role;
REVOKE DELETE ON public.course_capstone_submissions, public.course_capstone_evaluations FROM service_role;

            OR NEW.clean_storage_path IS NULL) THEN
        RAISE EXCEPTION 'Only a clean scan may set a valid digest and clean object path.';
    END IF;
    IF NEW.scan_status = 'clean'
       AND (NEW.sha256 IS NULL OR NEW.clean_storage_path IS NULL) THEN
        RAISE EXCEPTION 'A clean upload must have a verified digest and clean object path.';
    END IF;
    IF NOT (
        NEW.scan_status = OLD.scan_status
        OR (OLD.scan_status = 'pending' AND NEW.scan_status IN ('queued','rejected','error'))
        OR (OLD.scan_status = 'queued' AND NEW.scan_status IN ('scanning','error'))
        OR (OLD.scan_status = 'scanning' AND NEW.scan_status IN ('queued','clean','rejected','error'))
        OR (OLD.scan_status = 'error' AND NEW.scan_status IN ('queued','scanning'))
    ) THEN
        RAISE EXCEPTION 'Invalid capstone upload scan transition: % -> %.', OLD.scan_status, NEW.scan_status;
    END IF;
    RETURN NEW;
END;
$upload_guard$;

DROP TRIGGER IF EXISTS course_capstone_upload_metadata_immutable ON public.course_capstone_uploads;
CREATE TRIGGER course_capstone_upload_metadata_immutable
BEFORE UPDATE ON public.course_capstone_uploads
FOR EACH ROW EXECUTE FUNCTION public.protect_course_capstone_upload_metadata();

CREATE OR REPLACE FUNCTION public.validate_course_capstone_submission_file()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $submission_file_guard$
DECLARE
    v_submission record;
    v_upload record;
BEGIN
    SELECT user_id, capstone_version_id, status INTO v_submission
    FROM public.course_capstone_submissions
    WHERE id = NEW.submission_id;

    SELECT user_id, capstone_version_id, scan_status, expires_at INTO v_upload
    FROM public.course_capstone_uploads
    WHERE id = NEW.upload_id;

    IF v_submission IS NULL OR v_upload IS NULL THEN
        RAISE EXCEPTION 'Capstone submission or upload does not exist.';
    END IF;
    IF v_submission.user_id <> v_upload.user_id
       OR v_submission.capstone_version_id <> v_upload.capstone_version_id THEN
        RAISE EXCEPTION 'Capstone upload owner and version must match the submission.';
    END IF;
    IF v_submission.status <> 'submitted' THEN
        RAISE EXCEPTION 'Files can only be attached before capstone evaluation is queued.';
    END IF;
    IF v_upload.scan_status <> 'clean' OR v_upload.expires_at <= now() THEN
        RAISE EXCEPTION 'Only clean, unexpired capstone uploads can be attached.';
    END IF;
    RETURN NEW;
END;
$submission_file_guard$;

DROP TRIGGER IF EXISTS course_capstone_submission_file_validation ON public.course_capstone_submission_files;
CREATE TRIGGER course_capstone_submission_file_validation
BEFORE INSERT ON public.course_capstone_submission_files
FOR EACH ROW EXECUTE FUNCTION public.validate_course_capstone_submission_file();

CREATE OR REPLACE FUNCTION public.protect_course_capstone_submission_files()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $submission_file_immutable$
BEGIN
    RAISE EXCEPTION 'Capstone submission file links are immutable. Create a new submission attempt.';
END;
$submission_file_immutable$;

DROP TRIGGER IF EXISTS course_capstone_submission_file_immutable ON public.course_capstone_submission_files;
CREATE TRIGGER course_capstone_submission_file_immutable
BEFORE UPDATE OR DELETE ON public.course_capstone_submission_files
FOR EACH ROW EXECUTE FUNCTION public.protect_course_capstone_submission_files();

CREATE OR REPLACE FUNCTION public.validate_course_capstone_submission_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $submission_status_guard$
BEGIN
    IF NEW.status = OLD.status THEN RETURN NEW; END IF;
    IF NOT (
        (OLD.status = 'submitted' AND NEW.status IN ('queued','processing','needs_review','error')) OR
        (OLD.status = 'queued' AND NEW.status IN ('processing','needs_review','error')) OR
        (OLD.status = 'processing' AND NEW.status IN ('needs_review','passed','failed','returned','error')) OR
        (OLD.status = 'needs_review' AND NEW.status IN ('processing','passed','failed','returned','error')) OR
        (OLD.status = 'error' AND NEW.status IN ('queued','processing'))
    ) THEN
        RAISE EXCEPTION 'Invalid capstone submission status transition: % -> %.', OLD.status, NEW.status;
    END IF;
    RETURN NEW;
END;
$submission_status_guard$;

DROP TRIGGER IF EXISTS course_capstone_submission_status_guard ON public.course_capstone_submissions;
CREATE TRIGGER course_capstone_submission_status_guard
BEFORE UPDATE OF status ON public.course_capstone_submissions
FOR EACH ROW EXECUTE FUNCTION public.validate_course_capstone_submission_status();

CREATE OR REPLACE FUNCTION public.validate_final_course_capstone_evaluation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $evaluation_validation$
DECLARE
    v_passing_score numeric;
BEGIN
    IF NEW.status = 'final' THEN
        IF NEW.score IS NULL OR NEW.passed IS NULL OR jsonb_array_length(NEW.criterion_results) = 0
           OR jsonb_array_length(NEW.evidence) = 0 THEN
            RAISE EXCEPTION 'A final capstone evaluation requires a score, decision, criterion results and evidence.';
        END IF;
        SELECT v.passing_score INTO v_passing_score
        FROM public.course_capstone_submissions s
        JOIN public.course_capstone_versions v ON v.id = s.capstone_version_id
        WHERE s.id = NEW.submission_id;
        IF v_passing_score IS NULL OR NEW.passed IS DISTINCT FROM (NEW.score >= v_passing_score) THEN
            RAISE EXCEPTION 'Final capstone pass decision must match the published version passing score.';
        END IF;
        NEW.finalized_at := COALESCE(NEW.finalized_at, now());
    END IF;
    RETURN NEW;
END;
$evaluation_validation$;

DROP TRIGGER IF EXISTS course_capstone_evaluation_final_validation ON public.course_capstone_evaluations;
CREATE TRIGGER course_capstone_evaluation_final_validation
BEFORE INSERT OR UPDATE OF status, score, passed, criterion_results, evidence
ON public.course_capstone_evaluations
FOR EACH ROW EXECUTE FUNCTION public.validate_final_course_capstone_evaluation();

-- Atomic authoring operations. These RPCs are backend-only and keep rubric
-- replacement and version publication transactional.
CREATE OR REPLACE FUNCTION public.replace_course_capstone_rubric(
    p_version_id uuid,
    p_criteria jsonb
)
RETURNS integer
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $rubric_write$
DECLARE
    v_total numeric;
    v_count integer;
    v_distinct integer;
    v_inserted integer;
BEGIN
    IF jsonb_typeof(p_criteria) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'A rubric must be supplied as an array.';
    END IF;
    IF jsonb_array_length(p_criteria) = 0 THEN
        RAISE EXCEPTION 'A rubric must contain at least one criterion.';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.course_capstone_versions
        WHERE id = p_version_id AND is_published = false
    ) THEN
        RAISE EXCEPTION 'Only a draft capstone version can be edited.';
    END IF;

    SELECT
        count(*),
        count(DISTINCT item->>'criterion_key'),
        sum((item->>'weight')::numeric)
    INTO v_count, v_distinct, v_total
    FROM jsonb_array_elements(p_criteria) AS entries(item);

    IF v_count <> v_distinct THEN
        RAISE EXCEPTION 'Rubric criterion keys must be unique.';
    END IF;
    IF EXISTS (
        SELECT 1
        FROM jsonb_array_elements(p_criteria) AS entries(item)
        WHERE COALESCE(length(btrim(item->>'criterion_key')), 0) NOT BETWEEN 1 AND 80
           OR COALESCE(length(btrim(item->>'title')), 0) NOT BETWEEN 2 AND 160
           OR COALESCE(length(btrim(item->>'description')), 0) = 0
           OR (item->>'weight') IS NULL
           OR (item->>'weight')::numeric <= 0
           OR (item->>'weight')::numeric > 100
           OR (item ? 'scoring_guide' AND jsonb_typeof(item->'scoring_guide') <> 'object')
           OR (item ? 'evidence_requirements' AND jsonb_typeof(item->'evidence_requirements') <> 'array')
    ) THEN
        RAISE EXCEPTION 'One or more rubric criteria are invalid.';
    END IF;
    IF ABS(COALESCE(v_total, 0) - 100) > 0.01 THEN
        RAISE EXCEPTION 'Rubric weights must total 100 points.';
    END IF;

    DELETE FROM public.course_capstone_rubric_criteria
    WHERE capstone_version_id = p_version_id;

    INSERT INTO public.course_capstone_rubric_criteria (
        capstone_version_id, criterion_key, title, description, weight,
        scoring_guide, evidence_requirements, order_index
    )
    SELECT
        p_version_id,
        item->>'criterion_key',
        item->>'title',
        item->>'description',
        (item->>'weight')::numeric,
        COALESCE(item->'scoring_guide', '{}'::jsonb),
        COALESCE(item->'evidence_requirements', '[]'::jsonb),
        COALESCE((item->>'order_index')::integer, ordinality::integer - 1)
    FROM jsonb_array_elements(p_criteria) WITH ORDINALITY AS entries(item, ordinality);

    GET DIAGNOSTICS v_inserted = ROW_COUNT;
    RETURN v_inserted;
END;
$rubric_write$;

CREATE OR REPLACE FUNCTION public.publish_course_capstone_version(p_version_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $publish_version$
DECLARE
    v_capstone_id uuid;
    v_weight numeric;
BEGIN
    SELECT capstone_id INTO v_capstone_id
    FROM public.course_capstone_versions
    WHERE id = p_version_id AND is_published = false
    FOR UPDATE;

    IF v_capstone_id IS NULL THEN
        RAISE EXCEPTION 'Draft capstone version not found.';
    END IF;

    SELECT COALESCE(SUM(weight), 0) INTO v_weight
    FROM public.course_capstone_rubric_criteria
    WHERE capstone_version_id = p_version_id;
    IF ABS(v_weight - 100) > 0.01 THEN
        RAISE EXCEPTION 'A published capstone rubric must total 100 points.';
    END IF;

    UPDATE public.course_capstone_versions
    SET is_published = false
    WHERE capstone_id = v_capstone_id AND is_published = true;

    UPDATE public.course_capstone_versions
    SET is_published = true, published_at = now()
    WHERE id = p_version_id;

    -- Configuring a capstone makes it a completion requirement for this course.
    UPDATE public.learnora_courses
    SET capstone_required = true
    WHERE id = (
        SELECT c.course_id
        FROM public.course_capstones c
        WHERE c.id = v_capstone_id
    );

    RETURN p_version_id;
END;
$publish_version$;

-- No browser-facing policies: all access is mediated by the authenticated
-- backend, which enforces learner enrolment and staff permissions.
ALTER TABLE public.course_capstones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_capstone_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_capstone_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_capstone_rubric_criteria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_capstone_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_capstone_uploads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_capstone_submission_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_capstone_evaluations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON FUNCTION public.replace_course_capstone_rubric(uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.publish_course_capstone_version(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_course_capstone_rubric(uuid, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.publish_course_capstone_version(uuid) TO service_role;

REVOKE ALL ON public.course_capstones FROM anon, authenticated;
REVOKE ALL ON public.course_capstone_versions FROM anon, authenticated;
REVOKE ALL ON public.course_capstone_resources FROM anon, authenticated;
REVOKE ALL ON public.course_capstone_rubric_criteria FROM anon, authenticated;
REVOKE ALL ON public.course_capstone_submissions FROM anon, authenticated;
REVOKE ALL ON public.course_capstone_uploads FROM anon, authenticated;
REVOKE ALL ON public.course_capstone_submission_files FROM anon, authenticated;
REVOKE ALL ON public.course_capstone_evaluations FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_capstones TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_capstone_versions TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_capstone_resources TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_capstone_rubric_criteria TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_capstone_submissions TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_capstone_uploads TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_capstone_submission_files TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_capstone_evaluations TO service_role;
REVOKE DELETE ON public.course_capstone_submissions, public.course_capstone_evaluations FROM service_role;
