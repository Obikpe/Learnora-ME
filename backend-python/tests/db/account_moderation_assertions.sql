DO $do$
DECLARE
  v_rls_appeals boolean;
  v_rls_tokens boolean;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'users'
      AND column_name = 'account_restriction_reason'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'users'
      AND column_name = 'account_restricted_at'
  ) THEN
    RAISE EXCEPTION 'Learner restriction fields were not installed';
  END IF;

  IF position('restricted_pending_appeal' in pg_get_constraintdef(
    (SELECT oid FROM pg_constraint WHERE conname = 'users_account_status_check' AND conrelid = 'public.users'::regclass)
  )) = 0 OR position('appealed_pending_review' in pg_get_constraintdef(
    (SELECT oid FROM pg_constraint WHERE conname = 'users_account_status_check')
  )) = 0 THEN
    RAISE EXCEPTION 'Learner restriction account states are missing from the account status constraint';
  END IF;

  SELECT relrowsecurity INTO v_rls_appeals
    FROM pg_class WHERE oid = 'public.learner_account_appeals'::regclass;
  SELECT relrowsecurity INTO v_rls_tokens
    FROM pg_class WHERE oid = 'public.learner_account_appeal_tokens'::regclass;

  IF NOT COALESCE(v_rls_appeals, false) OR NOT COALESCE(v_rls_tokens, false) THEN
    RAISE EXCEPTION 'RLS must be enabled on learner appeal and appeal-token tables';
  END IF;

  IF to_regprocedure('public.finalize_expired_restricted_learner_accounts(timestamp with time zone)') IS NULL THEN
    RAISE EXCEPTION 'Restricted learner account finalizer was not installed';
  END IF;
END;
$do$;
