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
