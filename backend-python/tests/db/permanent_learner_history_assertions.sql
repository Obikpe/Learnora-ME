DO $do$
DECLARE
  v_primary_rls boolean;
  v_backup_rls boolean;
  v_primary_count bigint;
  v_backup_count bigint;
BEGIN
  IF to_regclass('public.learner_history_records') IS NULL
     OR to_regclass('public.learner_history_records_backup') IS NULL THEN
    RAISE EXCEPTION 'Permanent learner history archive or backup table is missing';
  END IF;

  SELECT relrowsecurity INTO v_primary_rls
    FROM pg_class WHERE oid = 'public.learner_history_records'::regclass;
  SELECT relrowsecurity INTO v_backup_rls
    FROM pg_class WHERE oid = 'public.learner_history_records_backup'::regclass;
  IF NOT COALESCE(v_primary_rls, false) OR NOT COALESCE(v_backup_rls, false) THEN
    RAISE EXCEPTION 'Permanent learner history tables must have RLS enabled';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid IN ('public.learner_history_records'::regclass,
                       'public.learner_history_records_backup'::regclass)
      AND contype = 'f'
  ) THEN
    RAISE EXCEPTION 'Permanent learner history must not depend on live records through foreign keys';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.learner_history_records'::regclass AND tgname = 'learner_history_records_append_only' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.learner_history_records'::regclass AND tgname = 'learner_history_records_backup_insert' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.users'::regclass AND tgname = 'users_capture_learner_history_on_deactivation' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.learnora_cohort_member_archive'::regclass AND tgname = 'cohort_member_archive_capture_history' AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'Required learner history capture or backup triggers are missing';
  END IF;

  SELECT count(*) INTO v_primary_count FROM public.learner_history_records;
  SELECT count(*) INTO v_backup_count FROM public.learner_history_records_backup;
  IF v_primary_count <> v_backup_count THEN
    RAISE EXCEPTION 'Permanent learner history backup is incomplete: primary %, backup %', v_primary_count, v_backup_count;
  END IF;

  IF has_table_privilege('service_role', 'public.learner_history_records', 'UPDATE')
     OR has_table_privilege('service_role', 'public.learner_history_records', 'DELETE')
     OR has_table_privilege('service_role', 'public.learner_history_records', 'TRUNCATE')
     OR has_table_privilege('service_role', 'public.learner_history_records_backup', 'UPDATE')
     OR has_table_privilege('service_role', 'public.learner_history_records_backup', 'DELETE')
     OR has_table_privilege('service_role', 'public.learner_history_records_backup', 'TRUNCATE') THEN
    RAISE EXCEPTION 'Application role has mutation privileges on permanent learner history';
  END IF;

  IF to_regprocedure('public.get_learner_history_counts()') IS NULL THEN
    RAISE EXCEPTION 'Permanent learner history count function is missing';
  END IF;
END;
$do$;
