-- Persistent, revocable browser sessions for Learnora ME.
-- Access JWTs remain short-lived. High-entropy refresh credentials are stored
-- only as SHA-256 fingerprints and remain stable across tabs to avoid refresh
-- races. Sessions are revoked on logout, password change, account invalidation,
-- or after the one-year absolute session lifetime.
BEGIN;

CREATE TABLE IF NOT EXISTS public.auth_sessions (
  session_id text PRIMARY KEY CHECK (length(session_id) BETWEEN 32 AND 128),
  account_type text NOT NULL CHECK (account_type IN ('learner', 'admin', 'cohort')),
  account_id text,
  email text NOT NULL,
  role text NOT NULL,
  refresh_token_hash text NOT NULL UNIQUE CHECK (refresh_token_hash ~ '^[a-f0-9]{64}$'),
  trusted boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  CHECK (account_type <> 'cohort' OR account_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS auth_sessions_account_idx
  ON public.auth_sessions (account_type, lower(email))
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS auth_sessions_trusted_idx
  ON public.auth_sessions (session_id)
  WHERE trusted = true AND revoked_at IS NULL;

ALTER TABLE public.auth_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.auth_sessions FROM PUBLIC;
REVOKE ALL ON TABLE public.auth_sessions FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.auth_sessions TO service_role;

COMMENT ON TABLE public.auth_sessions IS
  'Server-side trusted browser sessions. Only SHA-256 refresh-token fingerprints are stored. Sessions remain valid until logout, password change, account invalidation, explicit trust revocation, or the one-year absolute session limit.';

COMMIT;
