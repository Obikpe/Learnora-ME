DO $inspection$
DECLARE
    missing_columns text[];
BEGIN
    SELECT array_agg(required.column_name)
    INTO missing_columns
    FROM (
        VALUES
            ('course_capstone_uploads', 'inspection_report'),
            ('course_capstone_uploads', 'inspection_version'),
            ('course_capstone_uploads', 'inspection_claim_token'),
            ('course_capstone_uploads', 'upload_kind'),
            ('course_capstone_uploads', 'resource_metadata'),
            ('course_capstone_resources', 'inspection_report'),
            ('course_capstone_resources', 'inspection_version'),
            ('course_capstone_resources', 'inspection_completed_at'),
            ('practice_submission_uploads', 'quarantine_storage_path'),
            ('practice_submission_uploads', 'clean_storage_path'),
            ('practice_submission_uploads', 'inspection_report'),
            ('practice_submission_uploads', 'inspection_claim_token'),
            ('practice_submission_uploads', 'scan_attempts')
    ) AS required(table_name, column_name)
    WHERE NOT EXISTS (
        SELECT 1
        FROM information_schema.columns actual
        WHERE actual.table_schema = 'public'
          AND actual.table_name = required.table_name
          AND actual.column_name = required.column_name
    );

    IF missing_columns IS NOT NULL THEN
        RAISE EXCEPTION 'Isolated inspection migration is missing columns: %', missing_columns;
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public.course_capstone_resources'::regclass
          AND conname = 'course_capstone_resources_inspection_state_consistent'
    ) THEN
        RAISE EXCEPTION 'Capstone resource inspection-state constraint was not installed';
    END IF;

    IF to_regprocedure('public.require_inspected_capstone_resource()') IS NULL
       OR to_regprocedure('public.guard_capstone_version_publication_resources()') IS NULL THEN
        RAISE EXCEPTION 'Capstone resource inspection guard functions were not installed';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgname = 'course_capstone_resource_inspection_required'
          AND NOT tgisinternal
    ) OR NOT EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgname = 'course_capstone_version_publication_resource_guard'
          AND NOT tgisinternal
    ) THEN
        RAISE EXCEPTION 'Capstone resource inspection guard triggers were not installed';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM storage.buckets
        WHERE id = 'learnora-resources'
          AND allowed_mime_types @> ARRAY[
              'application/vnd.oasis.opendocument.spreadsheet',
              'application/vnd.oasis.opendocument.text',
              'application/x-ipynb+json',
              'application/octet-stream',
              'application/xml',
              'text/markdown',
              'text/x-python',
              'text/x-sql'
          ]::text[]
    ) THEN
        RAISE EXCEPTION 'Private resource bucket is missing capstone inspection MIME types';
    END IF;

    IF to_regprocedure('public.guard_capstone_staff_resource_upload()') IS NULL THEN
        RAISE EXCEPTION 'Staff resource upload guard function was not installed';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_trigger
        WHERE tgname = 'course_capstone_staff_resource_upload_guard'
          AND NOT tgisinternal
    ) THEN
        RAISE EXCEPTION 'Staff resource upload guard trigger was not installed';
    END IF;
END;
$inspection$;
