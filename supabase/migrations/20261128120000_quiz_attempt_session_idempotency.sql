-- Bind each auto-scored quiz attempt to the session that submitted it.
-- Existing attempts remain valid with a NULL session_id.
ALTER TABLE public.quiz_attempts
  ADD COLUMN IF NOT EXISTS session_id uuid;

-- Prevent concurrent/retried submissions from creating multiple attempts
-- for the same quiz session. Multiple legacy NULL values remain permitted.
CREATE UNIQUE INDEX IF NOT EXISTS quiz_attempts_session_id_unique
  ON public.quiz_attempts (session_id)
  WHERE session_id IS NOT NULL;
