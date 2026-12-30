DO $do$
DECLARE
    target_table text;
BEGIN
    FOREACH target_table IN ARRAY ARRAY[
        'learnora_ai_conversation_summaries',
        'learnora_ai_user_memories',
        'learnora_ai_memory_jobs'
    ]
    LOOP
        IF to_regclass('public.' || target_table) IS NULL THEN
            RAISE EXCEPTION 'Missing Pheonix memory table: %', target_table;
        END IF;

        IF NOT (
            SELECT c.relrowsecurity
            FROM pg_class c
            WHERE c.oid = to_regclass('public.' || target_table)
        ) THEN
            RAISE EXCEPTION 'RLS is not enabled on %', target_table;
        END IF;

        IF has_table_privilege('anon', 'public.' || target_table, 'SELECT')
           OR has_table_privilege('authenticated', 'public.' || target_table, 'SELECT') THEN
            RAISE EXCEPTION 'Browser roles must not read % directly', target_table;
        END IF;

        IF NOT has_table_privilege('service_role', 'public.' || target_table, 'SELECT')
           OR NOT has_table_privilege('service_role', 'public.' || target_table, 'INSERT')
           OR NOT has_table_privilege('service_role', 'public.' || target_table, 'UPDATE')
           OR NOT has_table_privilege('service_role', 'public.' || target_table, 'DELETE') THEN
            RAISE EXCEPTION 'Backend service role is missing required access to %', target_table;
        END IF;

        IF EXISTS (
            SELECT 1 FROM pg_policies
            WHERE schemaname = 'public' AND tablename = target_table
        ) THEN
            RAISE EXCEPTION 'Memory table % must not expose direct browser RLS policies', target_table;
        END IF;
    END LOOP;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'learnora_ai_memory_jobs'
          AND column_name = 'last_memory_extracted_message_id'
    ) THEN
        RAISE EXCEPTION 'Memory job extraction checkpoint is missing';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'learnora_ai_user_memories'
          AND column_name = 'content_hash'
    ) THEN
        RAISE EXCEPTION 'Learner memory deduplication key is missing';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_indexes
        WHERE schemaname = 'public'
          AND indexname = 'idx_ai_memory_jobs_pending'
    ) THEN
        RAISE EXCEPTION 'Pending memory job index is missing';
    END IF;
END
$do$;
