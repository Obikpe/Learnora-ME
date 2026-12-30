-- Keep the permanent archive append-only for application/service roles.
-- Table owners retain emergency administrative control outside the application.
REVOKE ALL ON public.learner_history_records FROM service_role;
REVOKE ALL ON public.learner_history_records_backup FROM service_role;

GRANT SELECT, INSERT ON public.learner_history_records TO service_role;
GRANT SELECT, INSERT ON public.learner_history_records_backup TO service_role;
