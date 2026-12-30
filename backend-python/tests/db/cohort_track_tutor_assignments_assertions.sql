DO $$
DECLARE
    rls_enabled boolean;
BEGIN
    IF to_regclass('public.cohort_track_tutor_assignments') IS NULL THEN
        RAISE EXCEPTION 'cohort_track_tutor_assignments table is missing';
    END IF;

    IF to_regprocedure('public.validate_cohort_track_tutor_assignment()') IS NULL THEN
        RAISE EXCEPTION 'track tutor assignment validation trigger function is missing';
    END IF;

    IF to_regprocedure('public.validate_cohort_member_course_tutor_role()') IS NULL THEN
        RAISE EXCEPTION 'legacy per-learner tutor role validation function is missing';
    END IF;

    SELECT c.relrowsecurity
      INTO rls_enabled
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
       AND c.relname = 'cohort_track_tutor_assignments';

    IF rls_enabled IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'cohort_track_tutor_assignments must have RLS enabled';
    END IF;

    IF to_regclass('public.cohort_track_tutor_active_unique_idx') IS NULL THEN
        RAISE EXCEPTION 'active-only tutor assignment uniqueness index is missing';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgrelid = 'public.cohort_track_tutor_assignments'::regclass
          AND tgname = 'trg_validate_cohort_track_tutor_assignment'
          AND NOT tgisinternal
    ) THEN
        RAISE EXCEPTION 'track tutor assignment validation trigger is missing';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgrelid = 'public.cohort_member_course_assignments'::regclass
          AND tgname = 'trg_validate_cohort_member_course_tutor_role'
          AND NOT tgisinternal
    ) THEN
        RAISE EXCEPTION 'legacy tutor role validation trigger is missing';
    END IF;
END;
$$;
