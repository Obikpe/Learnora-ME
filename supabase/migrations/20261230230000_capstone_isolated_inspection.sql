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
