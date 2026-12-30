BEGIN;

DO $assert$
DECLARE
    v_programme_id uuid := gen_random_uuid();
    v_course_id uuid := gen_random_uuid();
    v_extra_course_id uuid := gen_random_uuid();
    v_capstone_course_id uuid;
    v_capstone_order integer;
    v_max_order integer;
    v_count integer;
BEGIN
    INSERT INTO public.learnora_catalogue_programmes (id, title, slug, status, learning_outcomes)
    VALUES (v_programme_id, 'Capstone trigger test', 'capstone-trigger-test-' || replace(v_programme_id::text, '-', ''), 'draft', '["Analyse a problem","Communicate a result"]'::jsonb);

    INSERT INTO public.learnora_courses (id, title, slug, status, ownership, level, estimated_hours, settings)
    VALUES (v_course_id, 'Capstone trigger prerequisite course', 'capstone-trigger-prereq-' || replace(v_course_id::text, '-', ''), 'draft', 'learnora', 'beginner', 1, '{}'::jsonb);

    INSERT INTO public.learnora_catalogue_programme_courses (programme_id, course_id, order_index, required)
    VALUES (v_programme_id, v_course_id, 0, true);

    UPDATE public.learnora_catalogue_programmes
       SET status = 'published'
     WHERE id = v_programme_id;

    SELECT pc.course_id INTO v_capstone_course_id
      FROM public.learnora_catalogue_programme_courses pc
      JOIN public.learnora_courses c ON c.id = pc.course_id
     WHERE pc.programme_id = v_programme_id
       AND c.settings->>'programme_capstone' = 'true';

    IF v_capstone_course_id IS NULL THEN
        RAISE EXCEPTION 'Publishing a Programme must automatically create its final Programme Capstone Course';
    END IF;

    SELECT count(*) INTO v_count
      FROM public.course_capstones cp
      JOIN public.course_capstone_versions cv ON cv.capstone_id = cp.id
      JOIN public.course_capstone_rubric_criteria cr ON cr.capstone_version_id = cv.id
     WHERE cp.course_id = v_capstone_course_id;
    IF v_count <> 4 THEN
        RAISE EXCEPTION 'Programme Capstone Course must be created with its brief and four weighted rubric criteria';
    END IF;

    INSERT INTO public.learnora_courses (id, title, slug, status, ownership, level, estimated_hours, settings)
    VALUES (v_extra_course_id, 'Later appended course', 'capstone-trigger-extra-' || replace(v_extra_course_id::text, '-', ''), 'draft', 'learnora', 'beginner', 1, '{}'::jsonb);

    INSERT INTO public.learnora_catalogue_programme_courses (programme_id, course_id, order_index, required)
    VALUES (v_programme_id, v_extra_course_id, 99, true);

    SELECT order_index INTO v_capstone_order
      FROM public.learnora_catalogue_programme_courses
     WHERE programme_id = v_programme_id AND course_id = v_capstone_course_id;
    SELECT max(order_index) INTO v_max_order
      FROM public.learnora_catalogue_programme_courses
     WHERE programme_id = v_programme_id;

    IF v_capstone_order IS DISTINCT FROM v_max_order THEN
        RAISE EXCEPTION 'Programme Capstone Course must remain last when another course is appended';
    END IF;
END;
$assert$;

ROLLBACK;
