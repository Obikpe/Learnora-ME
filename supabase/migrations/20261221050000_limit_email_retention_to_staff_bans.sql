-- Keep email addresses in the restricted deletion ledger only when they
-- must remain blocked after a staff-enforced permanent deletion.
ALTER TABLE public.deleted_account_history
  ALTER COLUMN original_email DROP NOT NULL;

CREATE OR REPLACE FUNCTION public.restrict_deleted_account_email_retention()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF COALESCE(NEW.signup_blocked, false) = false THEN
    NEW.original_email := NULL;
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.restrict_deleted_account_email_retention() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.restrict_deleted_account_email_retention() TO service_role;

DROP TRIGGER IF EXISTS deleted_account_history_restrict_email_retention ON public.deleted_account_history;
CREATE TRIGGER deleted_account_history_restrict_email_retention
BEFORE INSERT OR UPDATE OF signup_blocked, original_email ON public.deleted_account_history
FOR EACH ROW
EXECUTE FUNCTION public.restrict_deleted_account_email_retention();

UPDATE public.deleted_account_history
   SET original_email = NULL
 WHERE COALESCE(signup_blocked, false) = false;
