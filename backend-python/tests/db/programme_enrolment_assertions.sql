-- Programme enrolment schema and access-boundary regression assertions.
DO $do$
DECLARE
    v_table oid := to_regclass('public.learnora_programme_enrolments');
BEGIN
    IF v_table IS NULL THEN
        RAISE EXCEPTION 'Programme enrolment table is missing';
    END IF;

    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = v_table) THEN
        RAISE EXCEPTION 'Programme enrolment table must have RLS enabled';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = v_table
          AND conname = 'learnora_programme_enrolments_user_programme_unique'
          AND contype = 'u'
    ) THEN
        RAISE EXCEPTION 'Programme enrolment must be unique per learner and Programme';
    END IF;

    IF has_table_privilege('anon', v_table, 'SELECT')
       OR has_table_privilege('authenticated', v_table, 'SELECT')
       OR has_table_privilege('anon', v_table, 'INSERT')
       OR has_table_privilege('authenticated', v_table, 'INSERT') THEN
        RAISE EXCEPTION 'Browser roles must not access Programme enrolment records directly';
    END IF;

    IF NOT has_table_privilege('service_role', v_table, 'SELECT')
       OR NOT has_table_privilege('service_role', v_table, 'INSERT')
       OR NOT has_table_privilege('service_role', v_table, 'UPDATE') THEN
        RAISE EXCEPTION 'Backend service role must manage Programme enrolment records';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = v_table
          AND contype = 'f'
          AND confrelid = 'public.users'::regclass
    ) OR NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = v_table
          AND contype = 'f'
          AND confrelid = 'public.learnora_catalogue_programmes'::regclass
    ) THEN
        RAISE EXCEPTION 'Programme enrolments must reference a learner and catalogue Programme';
    END IF;
END
$do$;
