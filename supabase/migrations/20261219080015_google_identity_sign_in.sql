-- Link verified external identities to existing Learnora individual learner accounts.
-- Only the backend service role may read or mutate these mappings.
BEGIN;

CREATE TABLE IF NOT EXISTS public.auth_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('google')),
  provider_subject text NOT NULL,
  provider_email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT auth_identities_provider_subject_unique UNIQUE (provider, provider_subject),
  CONSTRAINT auth_identities_user_provider_unique UNIQUE (user_id, provider)
);

CREATE INDEX IF NOT EXISTS auth_identities_user_id_idx ON public.auth_identities(user_id);
ALTER TABLE public.auth_identities ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.auth_identities FROM PUBLIC;
REVOKE ALL ON TABLE public.auth_identities FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.auth_identities TO service_role;
COMMENT ON TABLE public.auth_identities IS 'External sign-in identities linked to Learnora individual learner accounts. Provider tokens are never stored.';
COMMIT;
