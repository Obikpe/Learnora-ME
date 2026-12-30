UPDATE storage.buckets
SET allowed_mime_types = ARRAY(
    SELECT DISTINCT allowed_mime
    FROM unnest(
        COALESCE(allowed_mime_types, ARRAY[]::text[])
        || ARRAY[
            'application/vnd.oasis.opendocument.spreadsheet',
            'application/vnd.oasis.opendocument.text',
            'application/x-ipynb+json',
            'application/octet-stream',
            'application/xml',
            'text/markdown',
            'text/x-python',
            'text/x-sql'
        ]::text[]
    ) AS allowed(allowed_mime)
    ORDER BY allowed_mime
)
WHERE id = 'learnora-resources';

ALTER TABLE public.course_capstone_resources
    ADD COLUMN IF NOT EXISTS inspection_report jsonb,
    ADD COLUMN IF NOT EXISTS inspection_version text,
    ADD COLUMN IF NOT EXISTS inspection_completed_at timestamptz;

ALTER TABLE public.course_capstone_resources
    DROP CONSTRAINT IF EXISTS course_capstone_resources_inspection_report_object;

ALTER TABLE public.course_capstone_resources
    DROP CONSTRAINT IF EXISTS course_capstone_resources_inspection_state_consistent;

ALTER TABLE public.course_capstone_resources
    ADD CONSTRAINT course_capstone_resources_inspection_report_object
    CHECK (inspection_report IS NULL OR jsonb_typeof(inspection_report) = 'object'),
    ADD CONSTRAINT course_capstone_resources_inspection_state_consistent
    CHECK (
        (inspection_version IS NULL AND inspection_report IS NULL AND inspection_completed_at IS NULL)
        OR
        (inspection_version = 'learnora-capstone-inspector-v1'
         AND inspection_report IS NOT NULL
         AND inspection_completed_at IS NOT NULL)
    );

CREATE INDEX IF NOT EXISTS course_capstone_resources_inspection_ready_idx
    ON public.course_capstone_resources(capstone_version_id, inspection_completed_at)
    WHERE inspection_version = 'learnora-capstone-inspector-v1'
      AND inspection_report IS NOT NULL;

CREATE OR REPLACE FUNCTION public.require_inspected_capstone_resource()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $require_inspected_capstone_resource$
BEGIN
    IF NEW.inspection_version IS DISTINCT FROM 'learnora-capstone-inspector-v1'
       OR NEW.inspection_report IS NULL
       OR NEW.inspection_completed_at IS NULL
       OR jsonb_typeof(NEW.inspection_report) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'Capstone resources must pass isolated security inspection before registration.';
    END IF;
    RETURN NEW;
END;
$require_inspected_capstone_resource$;

DROP TRIGGER IF EXISTS course_capstone_resource_inspection_required ON public.course_capstone_resources;
CREATE TRIGGER course_capstone_resource_inspection_required
BEFORE INSERT OR UPDATE OF inspection_version, inspection_report, inspection_completed_at
ON public.course_capstone_resources
FOR EACH ROW
EXECUTE FUNCTION public.require_inspected_capstone_resource();

CREATE OR REPLACE FUNCTION public.guard_capstone_version_publication_resources()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $guard_capstone_version_publication_resources$
BEGIN
    IF NEW.is_published = true AND OLD.is_published = false THEN
        IF EXISTS (
            SELECT 1
            FROM public.course_capstone_resources
            WHERE capstone_version_id = NEW.id
              AND (
                  inspection_version IS DISTINCT FROM 'learnora-capstone-inspector-v1'
                  OR inspection_report IS NULL
                  OR inspection_completed_at IS NULL
              )
        ) THEN
            RAISE EXCEPTION 'Capstone versions cannot be published with unverified resources.';
        END IF;

        IF EXISTS (
            SELECT 1
            FROM public.course_capstone_uploads
            WHERE capstone_version_id = NEW.id
              AND upload_kind = 'staff_resource'
              AND scan_status IN ('pending', 'queued', 'scanning')
        ) THEN
            RAISE EXCEPTION 'Capstone versions cannot be published while resources are being inspected.';
        END IF;
    END IF;
    RETURN NEW;
END;
$guard_capstone_version_publication_resources$;

DROP TRIGGER IF EXISTS course_capstone_version_publication_resource_guard ON public.course_capstone_versions;
CREATE TRIGGER course_capstone_version_publication_resource_guard
BEFORE UPDATE OF is_published
ON public.course_capstone_versions
FOR EACH ROW
EXECUTE FUNCTION public.guard_capstone_version_publication_resources();

ALTER TABLE public.course_capstone_uploads
    ADD COLUMN IF NOT EXISTS inspection_report jsonb,
    ADD COLUMN IF NOT EXISTS inspection_version text,
    ADD COLUMN IF NOT EXISTS inspection_completed_at timestamptz,
    ADD COLUMN IF NOT EXISTS inspection_claim_token uuid;

ALTER TABLE public.course_capstone_uploads
    DROP CONSTRAINT IF EXISTS course_capstone_uploads_inspection_report_object;

ALTER TABLE public.course_capstone_uploads
    ADD CONSTRAINT course_capstone_uploads_inspection_report_object
    CHECK (inspection_report IS NULL OR jsonb_typeof(inspection_report) = 'object');
ALTER TABLE public.course_capstone_uploads
    DROP CONSTRAINT IF EXISTS course_capstone_uploads_inspection_state_consistent;
ALTER TABLE public.course_capstone_uploads
    ADD CONSTRAINT course_capstone_uploads_inspection_state_consistent
    CHECK (
        (inspection_version IS NULL AND inspection_report IS NULL AND inspection_completed_at IS NULL)
        OR
        (inspection_version = 'learnora-capstone-inspector-v1'
         AND inspection_report IS NOT NULL
         AND inspection_completed_at IS NOT NULL)
    );

CREATE INDEX IF NOT EXISTS course_capstone_uploads_inspection_ready_idx
    ON public.course_capstone_uploads(scan_status, inspection_completed_at)
    WHERE scan_status = 'clean' AND inspection_report IS NOT NULL;

COMMENT ON COLUMN public.course_capstone_uploads.inspection_report IS
    'Bounded, non-executing evidence returned by the isolated capstone parser. Never contains original file bytes.';

COMMENT ON COLUMN public.course_capstone_uploads.inspection_claim_token IS
    'Fencing token for the currently leased isolated inspection job.';

ALTER TABLE public.course_capstone_uploads
    ADD COLUMN IF NOT EXISTS upload_kind text NOT NULL DEFAULT 'learner_submission',
    ADD COLUMN IF NOT EXISTS resource_metadata jsonb;

ALTER TABLE public.course_capstone_uploads
    DROP CONSTRAINT IF EXISTS course_capstone_uploads_upload_kind_check,
    DROP CONSTRAINT IF EXISTS course_capstone_uploads_resource_metadata_object;

ALTER TABLE public.course_capstone_uploads
    ADD CONSTRAINT course_capstone_uploads_upload_kind_check
        CHECK (upload_kind IN ('learner_submission', 'staff_resource')),
    ADD CONSTRAINT course_capstone_uploads_resource_metadata_object
        CHECK (resource_metadata IS NULL OR jsonb_typeof(resource_metadata) = 'object');

CREATE INDEX IF NOT EXISTS course_capstone_uploads_kind_queue_idx
    ON public.course_capstone_uploads(upload_kind, scan_status, created_at)
    WHERE scan_status IN ('queued', 'scanning');

CREATE OR REPLACE FUNCTION public.guard_capstone_staff_resource_upload()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $staff_resource_upload_guard$
BEGIN
    IF NEW.upload_kind = 'staff_resource' AND EXISTS (
        SELECT 1
        FROM public.course_capstone_versions
        WHERE id = NEW.capstone_version_id
          AND is_published = true
    ) THEN
        RAISE EXCEPTION 'Resources cannot be uploaded to a published capstone version.';
    END IF;
    RETURN NEW;
END;
$staff_resource_upload_guard$;

DROP TRIGGER IF EXISTS course_capstone_staff_resource_upload_guard ON public.course_capstone_uploads;
CREATE TRIGGER course_capstone_staff_resource_upload_guard
BEFORE INSERT OR UPDATE OF upload_kind, capstone_version_id
ON public.course_capstone_uploads
FOR EACH ROW
EXECUTE FUNCTION public.guard_capstone_staff_resource_upload();

ALTER TABLE public.practice_submission_uploads
    ADD COLUMN IF NOT EXISTS quarantine_storage_path text,
    ADD COLUMN IF NOT EXISTS clean_storage_path text,
    ADD COLUMN IF NOT EXISTS scan_attempts integer NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS scan_started_at timestamptz,
    ADD COLUMN IF NOT EXISTS inspection_claim_token uuid,
    ADD COLUMN IF NOT EXISTS inspection_report jsonb,
    ADD COLUMN IF NOT EXISTS inspection_version text,
    ADD COLUMN IF NOT EXISTS inspection_completed_at timestamptz,
    ADD COLUMN IF NOT EXISTS rejection_reason text,
    ADD COLUMN IF NOT EXISTS scanned_at timestamptz,
    ADD COLUMN IF NOT EXISTS notification_sent_at timestamptz;

UPDATE public.practice_submission_uploads
SET quarantine_storage_path = storage_path
WHERE quarantine_storage_path IS NULL
  AND scan_status IN ('pending', 'queued', 'scanning');

UPDATE public.practice_submission_uploads
SET clean_storage_path = storage_path
WHERE clean_storage_path IS NULL
  AND scan_status = 'clean';

ALTER TABLE public.practice_submission_uploads
    DROP CONSTRAINT IF EXISTS practice_submission_uploads_scan_status_check,
    DROP CONSTRAINT IF EXISTS practice_submission_uploads_inspection_report_object,
    DROP CONSTRAINT IF EXISTS practice_submission_uploads_scan_attempts_nonnegative;

ALTER TABLE public.practice_submission_uploads
    DROP CONSTRAINT IF EXISTS practice_submission_uploads_inspection_state_consistent;

ALTER TABLE public.practice_submission_uploads
    ADD CONSTRAINT practice_submission_uploads_inspection_state_consistent
    CHECK (
        (inspection_version IS NULL AND inspection_report IS NULL AND inspection_completed_at IS NULL)
        OR
        (inspection_version = 'learnora-capstone-inspector-v1'
         AND inspection_report IS NOT NULL
         AND inspection_completed_at IS NOT NULL)
    );

ALTER TABLE public.practice_submission_uploads
    ADD CONSTRAINT practice_submission_uploads_scan_status_check
        CHECK (scan_status IN ('pending', 'queued', 'scanning', 'clean', 'infected', 'rejected', 'error', 'cancelled')),
    ADD CONSTRAINT practice_submission_uploads_inspection_report_object
        CHECK (inspection_report IS NULL OR jsonb_typeof(inspection_report) = 'object'),
    ADD CONSTRAINT practice_submission_uploads_scan_attempts_nonnegative
        CHECK (scan_attempts >= 0);

CREATE INDEX IF NOT EXISTS practice_submission_uploads_inspection_queue_idx
    ON public.practice_submission_uploads(scan_status, created_at)
    WHERE scan_status IN ('queued', 'scanning');

UPDATE public.course_capstone_uploads
SET scan_status = 'rejected',
    rejection_reason = 'Please upload this file again so it can pass the isolated security inspection.'
WHERE scan_status = 'clean'
  AND inspection_report IS NULL
  AND upload_kind = 'learner_submission'
  AND NOT EXISTS (
      SELECT 1
      FROM public.course_capstone_submission_files AS attached
      WHERE attached.upload_id = course_capstone_uploads.id
  );

UPDATE public.practice_submission_uploads
SET scan_status = 'rejected',
    rejection_reason = 'Please upload this file again so it can pass the isolated security inspection.'
WHERE scan_status = 'clean'
  AND inspection_report IS NULL
  AND submission_id IS NULL;
