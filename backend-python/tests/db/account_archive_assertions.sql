DO $do$
DECLARE
  v_function text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'deleted_account_history'
      AND column_name = 'deletion_source'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'deleted_account_history'
      AND column_name = 'signup_blocked'
  ) THEN
    RAISE EXCEPTION 'Deleted learner archive is missing deletion source or email block fields';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.users'::regclass
      AND tgname = 'users_reject_staff_deleted_email_reuse'
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'Staff-deleted email reuse trigger is missing';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'deleted_account_history'
      AND column_name = 'original_email' AND is_nullable <> 'YES'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.deleted_account_history'::regclass
      AND tgname = 'deleted_account_history_restrict_email_retention'
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'Self-deleted email retention is not minimised';
  END IF;

  SELECT pg_get_functiondef('public.finalize_expired_learner_account_deletions(timestamp with time zone)'::regprocedure)
    INTO v_function;
  IF position('signup_blocked' in v_function) = 0
     OR position('account_restriction_reason' in v_function) = 0 THEN
    RAISE EXCEPTION 'Account finalizer does not preserve staff deletion email blocks';
  END IF;
END;
$do$;
