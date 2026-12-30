-- PD-016 read-only live database diagnostics.
-- This file contains SELECT statements only. It is not a migration.
-- Run only after read-only access to the Pheonix Supabase project is restored.

-- 1. Presence and columns of catalogue, enrolment, learner-plan and cohort-track tables.
SELECT
  t.table_name,
  c.ordinal_position,
  c.column_name,
  c.data_type,
  c.is_nullable
FROM information_schema.tables t
LEFT JOIN information_schema.columns c
  ON c.table_schema = t.table_schema
 AND c.table_name = t.table_name
WHERE t.table_schema = 'public'
  AND t.table_name IN (
    'learnora_learning_paths',
    'learnora_learning_path_courses',
    'learnora_courses',
    'learnora_enrolments',
    'learner_onboarding_profiles',
    'learner_learning_plans',
    'certificates',
    'learnora_tracks',
    'cohort_track_options',
    'cohort_track_courses',
    'cohort_members',
    'cohort_track_tutor_assignments'
  )
ORDER BY t.table_name, c.ordinal_position;

-- 2. Foreign keys for the same relationship boundary.
SELECT
  conrelid::regclass AS table_name,
  conname AS constraint_name,
  pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE contype = 'f'
  AND conrelid::regclass::text IN (
    'learnora_learning_paths',
    'learnora_learning_path_courses',
    'learnora_enrolments',
    'learner_onboarding_profiles',
    'learner_learning_plans',
    'certificates',
    'learnora_tracks',
    'cohort_track_options',
    'cohort_track_courses',
    'cohort_members',
    'cohort_track_tutor_assignments'
  )
ORDER BY conrelid::regclass::text, conname;

-- 3. Indexes and uniqueness rules relevant to course enrolment and track links.
SELECT
  schemaname,
  tablename,
  indexname,
  indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN (
    'learnora_learning_path_courses',
    'learnora_enrolments',
    'learner_learning_plans',
    'certificates',
    'cohort_members',
    'cohort_track_options',
    'cohort_track_courses',
    'cohort_track_tutor_assignments'
  )
ORDER BY tablename, indexname;

-- 4. Trigger inventory on the affected tables.
SELECT
  event_object_table AS table_name,
  trigger_name,
  event_manipulation,
  action_timing,
  action_statement
FROM information_schema.triggers
WHERE trigger_schema = 'public'
  AND event_object_table IN (
    'learnora_learning_paths',
    'learnora_learning_path_courses',
    'learnora_enrolments',
    'learner_onboarding_profiles',
    'learner_learning_plans',
    'certificates',
    'learnora_tracks',
    'cohort_track_options',
    'cohort_track_courses',
    'cohort_members',
    'cohort_track_tutor_assignments'
  )
ORDER BY event_object_table, trigger_name, event_manipulation;

-- 5. Global catalogue path counts and course-link integrity.
SELECT
  p.status,
  count(DISTINCT p.id) AS global_path_count,
  count(lpc.id) AS course_link_count
FROM public.learnora_learning_paths p
LEFT JOIN public.learnora_learning_path_courses lpc ON lpc.path_id = p.id
WHERE p.owner_user_id IS NULL
  AND p.organisation_id IS NULL
GROUP BY p.status
ORDER BY p.status;

SELECT count(*) AS orphaned_global_path_course_links
FROM public.learnora_learning_path_courses lpc
LEFT JOIN public.learnora_learning_paths p ON p.id = lpc.path_id
LEFT JOIN public.learnora_courses c ON c.id = lpc.course_id
WHERE p.id IS NULL OR c.id IS NULL;

-- 6. Existing track-originated enrolments: aggregate only, no learner PII.
SELECT
  source_type,
  status,
  count(*) AS enrolment_count,
  count(DISTINCT user_id) AS learner_count,
  count(DISTINCT course_id) AS course_count
FROM public.learnora_enrolments
WHERE source_type LIKE 'track_enrolment:%'
GROUP BY source_type, status
ORDER BY source_type, status;

-- 7. Duplicate personal learner/course enrolments that need explicit review.
SELECT
  user_id,
  course_id,
  count(*) AS row_count,
  array_agg(status ORDER BY enrolled_at) AS statuses
FROM public.learnora_enrolments
WHERE organisation_id IS NULL
  AND cohort_id IS NULL
GROUP BY user_id, course_id
HAVING count(*) > 1
ORDER BY row_count DESC;

-- 8. Existing learning-plan source-track usage.
SELECT
  status,
  count(*) AS plan_count,
  count(source_track_id) AS plans_with_source_track
FROM public.learner_learning_plans
GROUP BY status
ORDER BY status;

-- 9. Cohort track relationship counts. These are operational records and must be preserved.
SELECT 'learnora_tracks' AS table_name, count(*) AS row_count FROM public.learnora_tracks
UNION ALL
SELECT 'cohort_track_options', count(*) FROM public.cohort_track_options
UNION ALL
SELECT 'cohort_track_courses', count(*) FROM public.cohort_track_courses
UNION ALL
SELECT 'cohort_members_with_track', count(*) FROM public.cohort_members WHERE track_id IS NOT NULL
UNION ALL
SELECT 'cohort_track_tutor_assignments', count(*) FROM public.cohort_track_tutor_assignments;

-- 10. Course-level certificate integrity. Certificate rows must remain course-scoped.
SELECT
  count(*) AS certificate_count,
  count(DISTINCT (user_id, course_id)) AS unique_learner_course_credentials,
  count(*) FILTER (WHERE course_id IS NULL) AS certificates_without_course
FROM public.certificates;
