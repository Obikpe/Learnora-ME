ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS account_restriction_reason text,
  ADD COLUMN IF NOT EXISTS account_restriction_details text,
  ADD COLUMN IF NOT EXISTS account_restricted_at timestamptz;

ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS users_account_status_check;

ALTER TABLE public.users
  ADD CONSTRAINT users_account_status_check
  CHECK (
    account_status = ANY (
      ARRAY[
        'active'::text,
        'deletion_pending'::text,
        'deactivation_pending'::text,
        'restricted_pending_appeal'::text,
        'appealed_pending_review'::text,
        'deleted'::text
      ]
    )
  );

CREATE TABLE IF NOT EXISTS public.learner_account_appeals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  restriction_reason text NOT NULL,
  restriction_details text,
  appeal_text text NOT NULL,
  status text NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review', 'approved', 'rejected')),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  review_note text
);

CREATE UNIQUE INDEX IF NOT EXISTS learner_account_appeals_one_pending_per_user
  ON public.learner_account_appeals(user_id)
  WHERE status = 'pending_review';

CREATE INDEX IF NOT EXISTS learner_account_appeals_user_submitted_idx
  ON public.learner_account_appeals(user_id, submitted_at DESC);

CREATE TABLE IF NOT EXISTS public.learner_account_appeal_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS learner_account_appeal_tokens_user_idx
  ON public.learner_account_appeal_tokens(user_id);

ALTER TABLE public.learner_account_appeals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learner_account_appeal_tokens ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.learner_account_appeals FROM anon, authenticated;
REVOKE ALL ON TABLE public.learner_account_appeal_tokens FROM anon, authenticated;
GRANT ALL ON TABLE public.learner_account_appeals TO service_role;
GRANT ALL ON TABLE public.learner_account_appeal_tokens TO service_role;

CREATE OR REPLACE FUNCTION public.finalize_expired_restricted_learner_accounts(
  p_now timestamptz DEFAULT now()
)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_deleted integer := 0;
BEGIN
  UPDATE public.users AS u
     SET account_status = 'deactivation_pending'
   WHERE u.account_status = 'restricted_pending_appeal'
     AND u.account_deactivation_until IS NOT NULL
     AND u.account_deactivation_until <= p_now
     AND NOT EXISTS (
       SELECT 1
         FROM public.learner_account_appeals AS a
        WHERE a.user_id = u.id
          AND a.status = 'pending_review'
     );

  SELECT public.finalize_expired_learner_account_deletions(p_now)
    INTO v_deleted;

  RETURN COALESCE(v_deleted, 0);
END;
$function$;

REVOKE ALL ON FUNCTION public.finalize_expired_restricted_learner_accounts(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_expired_restricted_learner_accounts(timestamptz) TO service_role;
