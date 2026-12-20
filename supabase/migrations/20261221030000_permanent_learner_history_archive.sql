-- Permanent learner history is separate from operational account records.
-- It deliberately has no foreign keys to live users, organisations, cohorts or courses.
CREATE TABLE IF NOT EXISTS public.learner_history_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  record_key text NOT NULL UNIQUE,
  learner_key text NOT NULL,
  source_user_id uuid,
  source_cohort_account_id uuid,
  source_cohort_member_id uuid,
  first_name text NOT NULL DEFAULT 'Unknown',
  last_name text,
  organisation_id uuid,
  organisation_name text NOT NULL DEFAULT 'Learnora',
  cohort_id uuid,
  cohort_name text,
  academic_year integer,
  track_id uuid,
  track_name text,
  courses jsonb NOT NULL DEFAULT '[]'::jsonb,
  lesson_progress jsonb NOT NULL DEFAULT '[]'::jsonb,
  completion_status text NOT NULL DEFAULT 'not_started',
  record_source text NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS learner_history_records_learner_idx
  ON public.learner_history_records (learner_key, recorded_at DESC);
CREATE INDEX IF NOT EXISTS learner_history_records_org_idx
  ON public.learner_history_records (organisation_id, academic_year DESC);
CREATE INDEX IF NOT EXISTS learner_history_records_cohort_idx
  ON public.learner_history_records (cohort_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS public.learner_history_records_backup (
  archive_record_id uuid PRIMARY KEY,
  record_key text NOT NULL UNIQUE,
  record_payload jsonb NOT NULL,
  backed_up_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.learner_history_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learner_history_records_backup ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.learner_history_records FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.learner_history_records_backup FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.learner_history_records TO service_role;
GRANT SELECT, INSERT ON public.learner_history_records_backup TO service_role;

CREATE OR REPLACE FUNCTION public.prevent_learner_history_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
BEGIN
  RAISE EXCEPTION 'Permanent learner history is append-only and cannot be updated or deleted.'
    USING ERRCODE = '55000';
END;
$function$;

REVOKE ALL ON FUNCTION public.prevent_learner_history_mutation() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prevent_learner_history_mutation() TO service_role;

DROP TRIGGER IF EXISTS learner_history_records_append_only ON public.learner_history_records;
CREATE TRIGGER learner_history_records_append_only
BEFORE UPDATE OR DELETE ON public.learner_history_records
FOR EACH ROW EXECUTE FUNCTION public.prevent_learner_history_mutation();

DROP TRIGGER IF EXISTS learner_history_records_backup_append_only ON public.learner_history_records_backup;
CREATE TRIGGER learner_history_records_backup_append_only
BEFORE UPDATE OR DELETE ON public.learner_history_records_backup
FOR EACH ROW EXECUTE FUNCTION public.prevent_learner_history_mutation();

CREATE OR REPLACE FUNCTION public.backup_learner_history_record()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
BEGIN
  INSERT INTO public.learner_history_records_backup (
    archive_record_id, record_key, record_payload, backed_up_at
  )
  VALUES (NEW.id, NEW.record_key, to_jsonb(NEW), now())
  ON CONFLICT (archive_record_id) DO NOTHING;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.backup_learner_history_record() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.backup_learner_history_record() TO service_role;

DROP TRIGGER IF EXISTS learner_history_records_backup_insert ON public.learner_history_records;
CREATE TRIGGER learner_history_records_backup_insert
AFTER INSERT ON public.learner_history_records
FOR EACH ROW EXECUTE FUNCTION public.backup_learner_history_record();

CREATE OR REPLACE FUNCTION public.capture_learner_history_snapshot(
  p_record_key text,
  p_learner_key text,
  p_user_id uuid DEFAULT NULL,
  p_cohort_account_id uuid DEFAULT NULL,
  p_cohort_member_id uuid DEFAULT NULL,
  p_organisation_id uuid DEFAULT NULL,
  p_cohort_id uuid DEFAULT NULL,
  p_track_id uuid DEFAULT NULL,
  p_first_name text DEFAULT NULL,
  p_last_name text DEFAULT NULL,
  p_record_source text DEFAULT 'account_snapshot',
  p_recorded_at timestamptz DEFAULT now(),
  p_course_history jsonb DEFAULT NULL,
  p_lesson_progress jsonb DEFAULT NULL,
  p_completion_status text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_user_name text;
  v_user_created_at timestamptz;
  v_cohort_first_name text;
  v_cohort_last_name text;
  v_org_id uuid := p_organisation_id;
  v_org_name text;
  v_cohort_id uuid := p_cohort_id;
  v_cohort_name text;
  v_cohort_start date;
  v_track_id uuid := p_track_id;
  v_track_name text;
  v_preferred_track text;
  v_first_name text;
  v_last_name text;
  v_courses jsonb := p_course_history;
  v_progress jsonb := p_lesson_progress;
  v_completion text := p_completion_status;
  v_year integer;
BEGIN
  IF p_user_id IS NOT NULL THEN
    SELECT u.name, u.created_at
      INTO v_user_name, v_user_created_at
      FROM public.users u
     WHERE u.id = p_user_id;

    SELECT lop.preferred_track
      INTO v_preferred_track
      FROM public.learner_onboarding_profiles lop
     WHERE lop.user_id = p_user_id;

    IF v_org_id IS NULL THEN
      SELECT om.organisation_id, o.name
        INTO v_org_id, v_org_name
        FROM public.organisation_members om
        JOIN public.organisations o ON o.id = om.organisation_id
       WHERE om.user_id = p_user_id
         AND om.role = 'learner'
       ORDER BY (om.status = 'active') DESC, om.joined_at DESC
       LIMIT 1;
    END IF;

    IF v_cohort_id IS NULL THEN
      SELECT cm.cohort_id, cm.track_id
        INTO v_cohort_id, v_track_id
        FROM public.cohort_members cm
       WHERE cm.user_id = p_user_id
       ORDER BY (cm.status = 'active') DESC, cm.joined_at DESC
       LIMIT 1;
    END IF;
  END IF;

  IF p_cohort_account_id IS NOT NULL THEN
    SELECT ca.first_name, ca.last_name
      INTO v_cohort_first_name, v_cohort_last_name
      FROM public.cohort_accounts ca
     WHERE ca.id = p_cohort_account_id;
  END IF;

  IF v_cohort_id IS NOT NULL THEN
    SELECT c.name, c.organisation_id, c.start_date
      INTO v_cohort_name, v_org_id, v_cohort_start
      FROM public.cohorts c
     WHERE c.id = v_cohort_id;
  END IF;

  IF v_org_id IS NOT NULL THEN
    SELECT o.name INTO v_org_name
      FROM public.organisations o
     WHERE o.id = v_org_id;
  END IF;

  IF v_track_id IS NOT NULL THEN
    SELECT t.name INTO v_track_name
      FROM public.learnora_tracks t
     WHERE t.id = v_track_id;
  END IF;
  v_track_name := COALESCE(v_track_name, v_preferred_track);

  v_first_name := COALESCE(
    NULLIF(btrim(p_first_name), ''),
    NULLIF(btrim(v_cohort_first_name), ''),
    NULLIF(split_part(btrim(COALESCE(v_user_name, '')), ' ', 1), ''),
    'Unknown'
  );
  v_last_name := COALESCE(
    NULLIF(btrim(p_last_name), ''),
    NULLIF(btrim(v_cohort_last_name), ''),
    NULLIF(btrim(substr(btrim(COALESCE(v_user_name, '')),
      length(split_part(btrim(COALESCE(v_user_name, '')), ' ', 1)) + 1)), '')
  );

  IF v_courses IS NULL THEN
    IF p_user_id IS NOT NULL THEN
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'course_id', e.course_id,
            'course_name', lc.title,
            'completion_status', CASE
              WHEN e.status = 'completed' OR e.completed_at IS NOT NULL THEN 'completed'
              ELSE COALESCE(e.status, 'enrolled')
            END,
            'enrolled_at', e.enrolled_at,
            'completed_at', e.completed_at,
            'total_lessons', (
              SELECT count(*)
                FROM public.learnora_lessons ll
                JOIN public.course_modules cm ON cm.id = ll.module_id
               WHERE cm.course_id = e.course_id
            ),
            'completed_lessons', (
              SELECT count(*)
                FROM public.learnora_lesson_progress lp
                JOIN public.learnora_lessons ll ON ll.id = lp.lesson_id
                JOIN public.course_modules cm ON cm.id = ll.module_id
               WHERE lp.user_id = p_user_id
                 AND cm.course_id = e.course_id
                 AND lp.completed = true
            ),
            'quiz_attempt_count', (
              SELECT count(*)
                FROM public.quiz_attempts qa
                JOIN public.quizzes q ON q.id = qa.quiz_id
                JOIN public.course_modules cm ON cm.id = q.module_id
               WHERE qa.user_id = p_user_id
                 AND cm.course_id = e.course_id
            ),
            'passed_quiz_attempt_count', (
              SELECT count(*)
                FROM public.quiz_attempts qa
                JOIN public.quizzes q ON q.id = qa.quiz_id
                JOIN public.course_modules cm ON cm.id = q.module_id
               WHERE qa.user_id = p_user_id
                 AND cm.course_id = e.course_id
                 AND qa.passed = true
            )
          )
          ORDER BY e.enrolled_at
        ),
        '[]'::jsonb
      )
      INTO v_courses
      FROM public.learnora_enrolments e
      LEFT JOIN public.learnora_courses lc ON lc.id = e.course_id
      WHERE e.user_id = p_user_id
        AND (p_organisation_id IS NULL OR e.organisation_id = p_organisation_id)
        AND (p_cohort_id IS NULL OR e.cohort_id = p_cohort_id);
    ELSIF p_cohort_member_id IS NOT NULL THEN
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'course_id', cca.course_id,
            'course_name', lc.title,
            'completion_status', cca.status,
            'assigned_at', cca.assigned_at,
            'completed_lessons', (
              SELECT count(*)
                FROM public.cohort_account_lesson_progress cap
               WHERE cap.cohort_member_id = p_cohort_member_id
                 AND cap.course_assignment_id = cca.id
                 AND cap.completed = true
            )
          )
          ORDER BY cca.assigned_at
        ),
        '[]'::jsonb
      )
      INTO v_courses
      FROM public.cohort_member_course_assignments cca
      JOIN public.learnora_courses lc ON lc.id = cca.course_id
      WHERE cca.cohort_member_id = p_cohort_member_id;
    ELSE
      v_courses := '[]'::jsonb;
    END IF;
  END IF;

  IF v_progress IS NULL THEN
    IF p_user_id IS NOT NULL THEN
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'lesson_id', lp.lesson_id,
            'lesson_name', ll.title,
            'course_id', cm.course_id,
            'course_name', lc.title,
            'progress_percent', lp.progress_percent,
            'completed', lp.completed,
            'first_started_at', lp.first_started_at,
            'last_accessed_at', lp.last_accessed_at,
            'completed_at', lp.completed_at
          )
          ORDER BY lp.last_accessed_at NULLS LAST
        ),
        '[]'::jsonb
      )
      INTO v_progress
      FROM public.learnora_lesson_progress lp
      JOIN public.learnora_lessons ll ON ll.id = lp.lesson_id
      JOIN public.course_modules cm ON cm.id = ll.module_id
      LEFT JOIN public.learnora_courses lc ON lc.id = cm.course_id
      WHERE lp.user_id = p_user_id;
    ELSIF p_cohort_member_id IS NOT NULL THEN
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'lesson_id', cap.lesson_id,
            'progress_percent', cap.progress_percent,
            'completed', cap.completed,
            'first_started_at', cap.first_started_at,
            'last_accessed_at', cap.last_accessed_at,
            'completed_at', cap.completed_at
          )
          ORDER BY cap.last_accessed_at NULLS LAST
        ),
        '[]'::jsonb
      )
      INTO v_progress
      FROM public.cohort_account_lesson_progress cap
      WHERE cap.cohort_member_id = p_cohort_member_id;
    ELSE
      v_progress := '[]'::jsonb;
    END IF;
  END IF;

  IF v_completion IS NULL THEN
    IF jsonb_typeof(v_courses) = 'array' AND jsonb_array_length(v_courses) = 0 THEN
      v_completion := 'not_started';
    ELSIF jsonb_typeof(v_courses) = 'array'
      AND NOT EXISTS (
        SELECT 1
          FROM jsonb_array_elements(v_courses) course_row
         WHERE COALESCE(course_row->>'completion_status', 'in_progress') <> 'completed'
      ) THEN
      v_completion := 'completed';
    ELSE
      v_completion := 'in_progress';
    END IF;
  END IF;

  v_year := EXTRACT(YEAR FROM COALESCE(
    v_cohort_start,
    v_user_created_at,
    NULLIF(p_metadata->>'account_created_at', '')::timestamptz,
    p_recorded_at
  ))::integer;

  INSERT INTO public.learner_history_records (
    record_key, learner_key, source_user_id, source_cohort_account_id,
    source_cohort_member_id, first_name, last_name, organisation_id,
    organisation_name, cohort_id, cohort_name, academic_year, track_id,
    track_name, courses, lesson_progress, completion_status, record_source,
    recorded_at, metadata
  )
  VALUES (
    p_record_key,
    p_learner_key,
    p_user_id,
    p_cohort_account_id,
    p_cohort_member_id,
    v_first_name,
    v_last_name,
    v_org_id,
    COALESCE(v_org_name, 'Learnora'),
    v_cohort_id,
    v_cohort_name,
    v_year,
    v_track_id,
    v_track_name,
    COALESCE(v_courses, '[]'::jsonb),
    COALESCE(v_progress, '[]'::jsonb),
    COALESCE(v_completion, 'not_started'),
    p_record_source,
    COALESCE(p_recorded_at, now()),
    COALESCE(p_metadata, '{}'::jsonb) ||
      jsonb_build_object(
        'account_created_at', COALESCE(v_user_created_at, NULLIF(p_metadata->>'account_created_at', '')::timestamptz),
        'preferred_track', COALESCE(v_preferred_track, p_metadata->>'preferred_track')
      )
  )
  ON CONFLICT (record_key) DO NOTHING;
END;
$function$;

REVOKE ALL ON FUNCTION public.capture_learner_history_snapshot(
  text,text,uuid,uuid,uuid,uuid,uuid,uuid,text,text,text,timestamptz,jsonb,jsonb,text,jsonb
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.capture_learner_history_snapshot(
  text,text,uuid,uuid,uuid,uuid,uuid,uuid,text,text,text,timestamptz,jsonb,jsonb,text,jsonb
) TO service_role;

CREATE OR REPLACE FUNCTION public.capture_new_learner_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NEW.role = 'normal' THEN
    PERFORM public.capture_learner_history_snapshot(
      'user-created:' || NEW.id::text,
      'user:' || NEW.id::text,
      NEW.id,
      p_record_source => 'account_created',
      p_recorded_at => COALESCE(NEW.created_at, now()),
      p_metadata => jsonb_build_object('account_status', NEW.account_status)
    );
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.capture_learner_deactivation_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NEW.role = 'normal'
     AND NEW.account_status = 'deactivation_pending'
     AND OLD.account_status IS DISTINCT FROM 'deactivation_pending' THEN
    PERFORM public.capture_learner_history_snapshot(
      'account-deactivated:' || NEW.id::text || ':' ||
        COALESCE(NEW.account_deletion_requested_at::text, now()::text),
      'user:' || NEW.id::text,
      NEW.id,
      p_record_source => 'account_deactivated',
      p_recorded_at => now(),
      p_completion_status => 'deactivated',
      p_metadata => jsonb_build_object(
        'deactivation_until', NEW.account_deactivation_until,
        'deletion_reason', NEW.deletion_reason,
        'restriction_reason', NEW.account_restriction_reason
      )
    );
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.capture_learner_enrolment_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NEW.user_id IS NOT NULL THEN
    PERFORM public.capture_learner_history_snapshot(
      'enrolment:' || NEW.id::text || ':' || COALESCE(NEW.status, '') || ':' ||
        COALESCE(NEW.completed_at::text, 'not-completed'),
      'user:' || NEW.user_id::text,
      NEW.user_id,
      p_organisation_id => NEW.organisation_id,
      p_cohort_id => NEW.cohort_id,
      p_record_source => 'enrolment_changed',
      p_recorded_at => COALESCE(NEW.completed_at, NEW.enrolled_at, now()),
      p_metadata => jsonb_build_object(
        'enrolment_id', NEW.id,
        'source_type', NEW.source_type,
        'changed_enrolment_status', NEW.status,
        'changed_enrolment_completed_at', NEW.completed_at
      )
    );
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.capture_completed_lesson_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NEW.user_id IS NOT NULL AND (NEW.completed = true OR NEW.progress_percent >= 100) THEN
    PERFORM public.capture_learner_history_snapshot(
      'lesson-completed:' || NEW.id::text || ':' ||
        COALESCE(NEW.completed_at::text, now()::text),
      'user:' || NEW.user_id::text,
      NEW.user_id,
      p_record_source => 'lesson_completed',
      p_recorded_at => COALESCE(NEW.completed_at, now()),
      p_metadata => jsonb_build_object(
        'lesson_progress_id', NEW.id,
        'lesson_id', NEW.lesson_id,
        'lesson_completed_event', true
      )
    );
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.capture_organisation_learner_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_row record;
  v_user_id uuid;
  v_org_id uuid;
  v_member_id uuid;
  v_event text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_row := OLD;
    v_event := 'removed';
  ELSE
    v_row := NEW;
    v_event := 'added';
  END IF;

  IF v_row.role = 'learner' AND v_row.user_id IS NOT NULL THEN
    PERFORM public.capture_learner_history_snapshot(
      'org-member-' || v_event || ':' || v_row.id::text,
      'user:' || v_row.user_id::text,
      v_row.user_id,
      p_organisation_id => v_row.organisation_id,
      p_record_source => 'organisation_member_' || v_event,
      p_recorded_at => COALESCE(v_row.joined_at, now()),
      p_completion_status => CASE WHEN v_event = 'removed' THEN 'membership_ended' ELSE 'member' END,
      p_metadata => jsonb_build_object('organisation_membership_id', v_row.id, 'membership_status', v_row.status)
    );
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.capture_cohort_member_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_learner_key text;
BEGIN
  v_learner_key := CASE
    WHEN NEW.user_id IS NOT NULL THEN 'user:' || NEW.user_id::text
    ELSE 'cohort-account:' || NEW.cohort_account_id::text
  END;

  PERFORM public.capture_learner_history_snapshot(
    'cohort-member-created:' || NEW.id::text,
    v_learner_key,
    NEW.user_id,
    NEW.cohort_account_id,
    NEW.id,
    p_cohort_id => NEW.cohort_id,
    p_track_id => NEW.track_id,
    p_record_source => 'cohort_member_added',
    p_recorded_at => COALESCE(NEW.joined_at, now()),
    p_completion_status => NEW.status,
    p_metadata => jsonb_build_object('membership_status', NEW.status)
  );
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.capture_archived_cohort_member_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_cohort record;
  v_learner_key text;
  v_first text;
  v_last text;
  v_status text;
BEGIN
  SELECT ca.cohort_id, ca.organisation_id, ca.cohort_name, ca.start_date
    INTO v_cohort
    FROM public.learnora_cohort_archive ca
   WHERE ca.id = NEW.cohort_archive_id;

  v_learner_key := CASE
    WHEN NEW.source_user_id IS NOT NULL THEN 'user:' || NEW.source_user_id::text
    ELSE 'cohort-account:' || NEW.source_cohort_account_id::text
  END;
  v_first := NULLIF(split_part(btrim(COALESCE(NEW.display_name, '')), ' ', 1), '');
  v_last := NULLIF(btrim(substr(btrim(COALESCE(NEW.display_name, '')),
    length(split_part(btrim(COALESCE(NEW.display_name, '')), ' ', 1)) + 1)), '');
  v_status := CASE WHEN NEW.membership_status = 'completed' THEN 'completed' ELSE 'archived' END;

  PERFORM public.capture_learner_history_snapshot(
    'cohort-member-archive:' || NEW.source_cohort_member_id::text,
    v_learner_key,
    NEW.source_user_id,
    NEW.source_cohort_account_id,
    NEW.source_cohort_member_id,
    v_cohort.organisation_id,
    v_cohort.cohort_id,
    NEW.track_id,
    v_first,
    v_last,
    'cohort_archive',
    COALESCE(NEW.archived_at, now()),
    NEW.course_history,
    NEW.lesson_progress,
    v_status,
    jsonb_build_object(
      'cohort_archive_id', NEW.cohort_archive_id,
      'track_name', NEW.track_name,
      'learner_notes', NEW.learner_notes,
      'membership_status', NEW.membership_status
    )
  );
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.capture_new_learner_history() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.capture_learner_deactivation_history() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.capture_learner_enrolment_history() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.capture_completed_lesson_history() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.capture_organisation_learner_history() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.capture_cohort_member_history() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.capture_archived_cohort_member_history() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.capture_new_learner_history() TO service_role;
GRANT EXECUTE ON FUNCTION public.capture_learner_deactivation_history() TO service_role;
GRANT EXECUTE ON FUNCTION public.capture_learner_enrolment_history() TO service_role;
GRANT EXECUTE ON FUNCTION public.capture_completed_lesson_history() TO service_role;
GRANT EXECUTE ON FUNCTION public.capture_organisation_learner_history() TO service_role;
GRANT EXECUTE ON FUNCTION public.capture_cohort_member_history() TO service_role;
GRANT EXECUTE ON FUNCTION public.capture_archived_cohort_member_history() TO service_role;

DROP TRIGGER IF EXISTS users_capture_learner_history_on_insert ON public.users;
CREATE TRIGGER users_capture_learner_history_on_insert
AFTER INSERT ON public.users
FOR EACH ROW WHEN (NEW.role = 'normal')
EXECUTE FUNCTION public.capture_new_learner_history();

DROP TRIGGER IF EXISTS users_capture_learner_history_on_deactivation ON public.users;
CREATE TRIGGER users_capture_learner_history_on_deactivation
BEFORE UPDATE OF account_status ON public.users
FOR EACH ROW
EXECUTE FUNCTION public.capture_learner_deactivation_history();

DROP TRIGGER IF EXISTS learnora_enrolments_capture_learner_history ON public.learnora_enrolments;
CREATE TRIGGER learnora_enrolments_capture_learner_history
AFTER INSERT OR UPDATE OF status, completed_at ON public.learnora_enrolments
FOR EACH ROW
EXECUTE FUNCTION public.capture_learner_enrolment_history();

DROP TRIGGER IF EXISTS learnora_lesson_progress_capture_history ON public.learnora_lesson_progress;
CREATE TRIGGER learnora_lesson_progress_capture_history
AFTER INSERT OR UPDATE OF progress_percent, completed ON public.learnora_lesson_progress
FOR EACH ROW WHEN (NEW.completed = true OR NEW.progress_percent >= 100)
EXECUTE FUNCTION public.capture_completed_lesson_history();

DROP TRIGGER IF EXISTS organisation_members_capture_history_on_insert ON public.organisation_members;
CREATE TRIGGER organisation_members_capture_history_on_insert
AFTER INSERT ON public.organisation_members
FOR EACH ROW WHEN (NEW.role = 'learner')
EXECUTE FUNCTION public.capture_organisation_learner_history();

DROP TRIGGER IF EXISTS organisation_members_capture_history_before_delete ON public.organisation_members;
CREATE TRIGGER organisation_members_capture_history_before_delete
BEFORE DELETE ON public.organisation_members
FOR EACH ROW WHEN (OLD.role = 'learner')
EXECUTE FUNCTION public.capture_organisation_learner_history();

DROP TRIGGER IF EXISTS cohort_members_capture_history_on_insert ON public.cohort_members;
CREATE TRIGGER cohort_members_capture_history_on_insert
AFTER INSERT ON public.cohort_members
FOR EACH ROW
EXECUTE FUNCTION public.capture_cohort_member_history();

DROP TRIGGER IF EXISTS cohort_member_archive_capture_history ON public.learnora_cohort_member_archive;
CREATE TRIGGER cohort_member_archive_capture_history
AFTER INSERT ON public.learnora_cohort_member_archive
FOR EACH ROW
EXECUTE FUNCTION public.capture_archived_cohort_member_history();

-- Backfill all current individual, organisation and cohort learners. The rows
-- contain no email addresses, usernames, passwords, birth dates or credentials.
DO $backfill$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT id, name FROM public.users WHERE role = 'normal'
  LOOP
    PERFORM public.capture_learner_history_snapshot(
      'backfill:user:' || r.id::text,
      'user:' || r.id::text,
      r.id,
      p_record_source => 'initial_backfill',
      p_recorded_at => now(),
      p_metadata => jsonb_build_object('backfill', true)
    );
  END LOOP;

  FOR r IN SELECT id, user_id, organisation_id, joined_at, status
             FROM public.organisation_members
            WHERE role = 'learner' AND user_id IS NOT NULL
  LOOP
    PERFORM public.capture_learner_history_snapshot(
      'backfill:organisation-member:' || r.id::text,
      'user:' || r.user_id::text,
      r.user_id,
      p_organisation_id => r.organisation_id,
      p_record_source => 'initial_backfill',
      p_recorded_at => COALESCE(r.joined_at, now()),
      p_completion_status => CASE WHEN r.status = 'active' THEN 'member' ELSE 'membership_inactive' END,
      p_metadata => jsonb_build_object('organisation_membership_id', r.id, 'backfill', true)
    );
  END LOOP;

  FOR r IN
    SELECT cm.id, cm.user_id, cm.cohort_account_id, cm.cohort_id, cm.track_id, cm.joined_at, cm.status
      FROM public.cohort_members cm
  LOOP
    PERFORM public.capture_learner_history_snapshot(
      'backfill:cohort-member:' || r.id::text,
      CASE WHEN r.user_id IS NOT NULL THEN 'user:' || r.user_id::text
           ELSE 'cohort-account:' || r.cohort_account_id::text END,
      r.user_id,
      r.cohort_account_id,
      r.id,
      p_cohort_id => r.cohort_id,
      p_track_id => r.track_id,
      p_record_source => 'initial_backfill',
      p_recorded_at => COALESCE(r.joined_at, now()),
      p_completion_status => r.status,
      p_metadata => jsonb_build_object('backfill', true)
    );
  END LOOP;

  FOR r IN
    SELECT ma.id, ma.source_user_id, ma.source_cohort_account_id,
           ma.source_cohort_member_id, ma.display_name, ma.track_id,
           ma.track_name, ma.membership_status, ma.course_history,
           ma.lesson_progress, ma.learner_notes, ma.cohort_archive_id,
           ca.cohort_id, ca.organisation_id, ca.cohort_name, ca.start_date,
           ma.archived_at
      FROM public.learnora_cohort_member_archive ma
      JOIN public.learnora_cohort_archive ca ON ca.id = ma.cohort_archive_id
  LOOP
    PERFORM public.capture_learner_history_snapshot(
      'backfill:cohort-member-archive:' || r.source_cohort_member_id::text,
      CASE WHEN r.source_user_id IS NOT NULL THEN 'user:' || r.source_user_id::text
           ELSE 'cohort-account:' || r.source_cohort_account_id::text END,
      r.source_user_id,
      r.source_cohort_account_id,
      r.source_cohort_member_id,
      r.organisation_id,
      r.cohort_id,
      r.track_id,
      NULLIF(split_part(btrim(COALESCE(r.display_name, '')), ' ', 1), ''),
      NULLIF(btrim(substr(btrim(COALESCE(r.display_name, '')),
        length(split_part(btrim(COALESCE(r.display_name, '')), ' ', 1)) + 1)), ''),
      'initial_backfill',
      COALESCE(r.archived_at, now()),
      r.course_history,
      r.lesson_progress,
      CASE WHEN r.membership_status = 'completed' THEN 'completed' ELSE 'archived' END,
      jsonb_build_object('cohort_archive_id', r.cohort_archive_id, 'track_name', r.track_name,
                         'learner_notes', r.learner_notes, 'backfill', true)
    );
  END LOOP;

  FOR r IN SELECT original_user_id, display_name, account_role, account_created_at,
                  deleted_at, deletion_reason, deletion_reason_details
             FROM public.deleted_account_history
  LOOP
    PERFORM public.capture_learner_history_snapshot(
      'backfill:deleted-account:' || r.original_user_id::text,
      'user:' || r.original_user_id::text,
      p_first_name => NULLIF(split_part(btrim(COALESCE(r.display_name, '')), ' ', 1), ''),
      p_last_name => NULLIF(btrim(substr(btrim(COALESCE(r.display_name, '')),
        length(split_part(btrim(COALESCE(r.display_name, '')), ' ', 1)) + 1)), ''),
      p_record_source => 'deleted_account_backfill',
      p_recorded_at => COALESCE(r.deleted_at, now()),
      p_completion_status => 'deleted',
      p_metadata => jsonb_build_object(
        'account_role', r.account_role,
        'account_created_at', r.account_created_at,
        'deletion_reason', r.deletion_reason,
        'deletion_reason_details', r.deletion_reason_details,
        'backfill', true
      )
    );
  END LOOP;
END;
$backfill$;

CREATE OR REPLACE FUNCTION public.get_learner_history_counts()
RETURNS TABLE (unique_learners bigint, history_records bigint, backup_records bigint)
LANGUAGE sql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
  SELECT
    (SELECT count(DISTINCT learner_key) FROM public.learner_history_records),
    (SELECT count(*) FROM public.learner_history_records),
    (SELECT count(*) FROM public.learner_history_records_backup);
$function$;

REVOKE ALL ON FUNCTION public.get_learner_history_counts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_learner_history_counts() TO service_role;
