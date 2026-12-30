DO $$
DECLARE
    v_missing integer;
    v_rls integer;
    v_publish_guard integer;
    v_immutable_guards integer;
    v_default text;
BEGIN
    SELECT count(*) INTO v_missing
    FROM unnest(ARRAY[
        'course_capstones',
        'course_capstone_versions',
        'course_capstone_resources',
        'course_capstone_rubric_criteria',
        'course_capstone_submissions',
        'course_capstone_uploads',
        'course_capstone_submission_files',
        'course_capstone_evaluations'
    ]) AS expected(table_name)
    WHERE to_regclass('public.' || expected.table_name) IS NULL;

    IF v_missing <> 0 THEN
        RAISE EXCEPTION 'capstone assessment migration did not create all required tables';
    END IF;

    SELECT count(*) INTO v_rls
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = ANY(ARRAY[
        'course_capstones',
        'course_capstone_versions',
        'course_capstone_resources',
        'course_capstone_rubric_criteria',
        'course_capstone_submissions',
        'course_capstone_uploads',
        'course_capstone_submission_files',
        'course_capstone_evaluations'
      ])
      AND c.relrowsecurity;

    IF v_rls <> 8 THEN
        RAISE EXCEPTION 'all capstone assessment tables must have row-level security enabled';
    END IF;

    SELECT column_default INTO v_default
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'learnora_courses'
      AND column_name = 'capstone_required';

    IF v_default IS NULL OR v_default NOT ILIKE '%true%' THEN
        RAISE EXCEPTION 'new courses must default to requiring a capstone';
    END IF;

    SELECT count(*) INTO v_publish_guard
    FROM pg_trigger t
    WHERE t.tgrelid = 'public.learnora_courses'::regclass
      AND t.tgname = 'learnora_course_capstone_publish_guard'
      AND NOT t.tgisinternal;

    IF v_publish_guard <> 1 THEN
        RAISE EXCEPTION 'course publication must be guarded by capstone readiness';
    END IF;

    SELECT count(*) INTO v_immutable_guards
    FROM pg_trigger t
    WHERE t.tgname IN (
        'course_capstone_submission_immutable',
        'course_capstone_final_evaluation_immutable',
        'course_capstone_version_immutable',
        'course_capstone_resource_immutable',
        'course_capstone_rubric_immutable'
    )
      AND NOT t.tgisinternal;

    IF v_immutable_guards <> 5 THEN
        RAISE EXCEPTION 'capstone submissions, final evaluations, versions, resources and rubrics must be immutable';
    END IF;

    IF to_regprocedure('public.replace_course_capstone_rubric(uuid,jsonb)') IS NULL
       OR to_regprocedure('public.publish_course_capstone_version(uuid)') IS NULL THEN
        RAISE EXCEPTION 'atomic capstone authoring RPCs were not installed';
    END IF;

    IF to_regclass('public.course_capstone_one_published_version_idx') IS NULL THEN
        RAISE EXCEPTION 'only one published version may exist for a capstone';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'course_capstone_uploads'
          AND column_name = 'clean_storage_path'
    ) OR NOT EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgrelid = 'public.course_capstone_uploads'::regclass
          AND tgname = 'course_capstone_upload_metadata_immutable'
          AND NOT tgisinternal
    ) THEN
        RAISE EXCEPTION 'capstone uploads must preserve quarantine metadata while recording verified clean objects';
    END IF;
END $$;
