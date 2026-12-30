-- Automatically append a draft Programme Capstone Course after each published Programme.
-- The generated course remains a draft for staff curriculum/rubric review.
-- No programme credential or enrolment semantics are introduced.

BEGIN;

CREATE OR REPLACE FUNCTION public.ensure_programme_capstone_course(p_programme_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_programme public.learnora_catalogue_programmes%ROWTYPE;
    v_course_id uuid;
    v_module_id uuid;
    v_capstone_id uuid;
    v_version_id uuid;
    v_slug text;
    v_base_slug text;
    v_order integer;
    v_brief text;
    v_outcomes text;
BEGIN
    SELECT * INTO v_programme
      FROM public.learnora_catalogue_programmes
     WHERE id = p_programme_id
     FOR UPDATE;
    IF NOT FOUND OR v_programme.status <> 'published' THEN
        RETURN NULL;
    END IF;

    SELECT c.id INTO v_course_id
      FROM public.learnora_catalogue_programme_courses pc
      JOIN public.learnora_courses c ON c.id = pc.course_id
     WHERE pc.programme_id = p_programme_id
       AND COALESCE(c.settings->>'programme_capstone', 'false') = 'true'
     LIMIT 1;
    IF v_course_id IS NOT NULL THEN
        RETURN v_course_id;
    END IF;

    IF NOT EXISTS (
        SELECT 1
          FROM public.learnora_catalogue_programme_courses pc
          JOIN public.learnora_courses c ON c.id = pc.course_id
         WHERE pc.programme_id = p_programme_id
           AND c.organisation_id IS NULL
           AND c.ownership IN ('learnora','creator')
    ) THEN
        RETURN NULL;
    END IF;

    v_base_slug := trim(both '-' from regexp_replace(
        lower(COALESCE(NULLIF(v_programme.slug, ''), v_programme.title)),
        '[^a-z0-9]+', '-', 'g'
    ));
    v_slug := 'programme-capstone-' || v_base_slug;
    IF EXISTS (SELECT 1 FROM public.learnora_courses WHERE slug = v_slug AND organisation_id IS NULL) THEN
        v_slug := v_slug || '-' || substr(replace(p_programme_id::text, '-', ''), 1, 8);
    END IF;

    SELECT COALESCE(MAX(order_index) + 1, 0)
      INTO v_order
      FROM public.learnora_catalogue_programme_courses
     WHERE programme_id = p_programme_id;

    SELECT string_agg('- ' || value, E'\n')
      INTO v_outcomes
      FROM jsonb_array_elements_text(COALESCE(v_programme.learning_outcomes, '[]'::jsonb)) AS outcomes(value);

    v_brief := '# Programme Capstone: ' || v_programme.title || E'\n\n'
        || COALESCE(NULLIF(v_programme.description, ''), v_programme.short_description, 'Apply the knowledge and skills developed throughout this Programme.')
        || E'\n\n## Integrated project\n\n'
        || 'Complete an integrated project that demonstrates the core competencies from the Programme courses. Your work must connect the relevant methods, explain key decisions, validate the result and communicate the outcome clearly.'
        || E'\n\n## Programme learning outcomes\n\n'
        || COALESCE(v_outcomes, 'Use the published Programme outcomes as the assessment scope.')
        || E'\n\n## Submission\n\n'
        || 'Submit the required project artefacts and a concise explanation of your approach, evidence, limitations and recommendations. The published rubric defines how the work will be assessed.';

    INSERT INTO public.learnora_courses (
        title, slug, short_description, description, level, status,
        ownership, estimated_hours, settings, created_by, capstone_required
    )
    VALUES (
        'Programme Capstone: ' || v_programme.title,
        v_slug,
        'An integrated final project applying the skills developed across ' || v_programme.title || '.',
        'The final integrated project for the ' || v_programme.title || ' Programme.',
        COALESCE(NULLIF(v_programme.level, ''), 'beginner'),
        'draft',
        'learnora',
        0,
        jsonb_build_object(
            'programme_capstone', true,
            'programme_id', p_programme_id,
            'programme_title', v_programme.title,
            'learning_outcomes', COALESCE(v_programme.learning_outcomes, '[]'::jsonb)
        ),
        v_programme.created_by,
        true
    )
    RETURNING id INTO v_course_id;

    INSERT INTO public.learnora_catalogue_programme_courses (
        programme_id, course_id, order_index, required,
        course_summary
    )
    VALUES (
        p_programme_id, v_course_id, v_order, true,
        'Integrated final project applying learning across the Programme.'
    );

    INSERT INTO public.course_modules (course_id, title, description, order_index, status)
    VALUES (
        v_course_id,
        'Programme Capstone Project',
        'Review the integrated project brief, resources, deliverables and assessment criteria.',
        0,
        'draft'
    )
    RETURNING id INTO v_module_id;

    INSERT INTO public.learnora_lessons (
        module_id, title, slug, description, order_index,
        lesson_type, content, duration_minutes, status
    )
    VALUES (
        v_module_id,
        'Programme Capstone Brief and Submission',
        'programme-capstone-brief',
        'Understand the final integrated project and how to submit your work.',
        0,
        'text',
        v_brief,
        1,
        'draft'
    );

    INSERT INTO public.course_capstones (course_id, created_by)
    VALUES (v_course_id, v_programme.created_by)
    RETURNING id INTO v_capstone_id;

    INSERT INTO public.course_capstone_versions (
        capstone_id, version, title, brief_markdown, project_type,
        submission_requirements, passing_score, is_published, created_by
    )
    VALUES (
        v_capstone_id, 1,
        'Programme Capstone: ' || v_programme.title,
        v_brief,
        'general',
        jsonb_build_object('required_fields', jsonb_build_array('text_response','files')),
        70,
        false,
        v_programme.created_by
    )
    RETURNING id INTO v_version_id;

    INSERT INTO public.course_capstone_rubric_criteria (
        capstone_version_id, criterion_key, title, description, weight,
        scoring_guide, evidence_requirements, order_index
    )
    VALUES
        (v_version_id, 'integration', 'Integration of programme skills', 'Combines relevant skills and methods from the constituent courses.', 25, '{}'::jsonb, '[]'::jsonb, 0),
        (v_version_id, 'method', 'Approach and execution', 'Uses an appropriate, accurate and reproducible approach.', 25, '{}'::jsonb, '[]'::jsonb, 1),
        (v_version_id, 'quality', 'Quality of final artefact', 'Produces a complete result that satisfies the project requirements.', 30, '{}'::jsonb, '[]'::jsonb, 2),
        (v_version_id, 'communication', 'Explanation and recommendations', 'Explains decisions, evidence, limitations and practical implications.', 20, '{}'::jsonb, '[]'::jsonb, 3);

    UPDATE public.learnora_catalogue_programmes
       SET metadata = COALESCE(metadata, '{}'::jsonb)
           || jsonb_build_object(
               'programme_capstone_course_id', v_course_id,
               'programme_capstone_created_at', now()
           ),
           updated_at = now()
     WHERE id = p_programme_id;

    RETURN v_course_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_programme_capstone_after_publish()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $trigger$
BEGIN
    IF NEW.status = 'published'
       AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'published') THEN
        PERFORM public.ensure_programme_capstone_course(NEW.id);
    END IF;
    RETURN NEW;
END;
$trigger$;

DROP TRIGGER IF EXISTS trg_create_programme_capstone_after_publish
    ON public.learnora_catalogue_programmes;
CREATE TRIGGER trg_create_programme_capstone_after_publish
AFTER INSERT OR UPDATE OF status
ON public.learnora_catalogue_programmes
FOR EACH ROW
EXECUTE FUNCTION public.create_programme_capstone_after_publish();

-- Keep the generated Programme Capstone at the final position when later
-- courses are appended to an already-published Programme.
CREATE OR REPLACE FUNCTION public.keep_programme_capstone_last_on_course_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
DECLARE
    v_capstone_order integer;
BEGIN
    IF EXISTS (
        SELECT 1 FROM public.learnora_courses
         WHERE id = NEW.course_id
           AND COALESCE(settings->>'programme_capstone', 'false') = 'true'
    ) THEN
        RETURN NEW;
    END IF;

    SELECT pc.order_index INTO v_capstone_order
      FROM public.learnora_catalogue_programme_courses pc
      JOIN public.learnora_courses c ON c.id = pc.course_id
     WHERE pc.programme_id = NEW.programme_id
       AND COALESCE(c.settings->>'programme_capstone', 'false') = 'true'
     FOR UPDATE OF pc;

    IF v_capstone_order IS NOT NULL THEN
        UPDATE public.learnora_catalogue_programme_courses
           SET order_index = order_index + 1000000
         WHERE programme_id = NEW.programme_id
           AND order_index >= v_capstone_order;
        UPDATE public.learnora_catalogue_programme_courses
           SET order_index = order_index - 999999
         WHERE programme_id = NEW.programme_id
           AND order_index >= v_capstone_order + 1000000;
        NEW.order_index := v_capstone_order;
    END IF;
    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_keep_programme_capstone_last_on_course_insert
    ON public.learnora_catalogue_programme_courses;
CREATE TRIGGER trg_keep_programme_capstone_last_on_course_insert
BEFORE INSERT
ON public.learnora_catalogue_programme_courses
FOR EACH ROW
EXECUTE FUNCTION public.keep_programme_capstone_last_on_course_insert();

REVOKE ALL ON FUNCTION public.ensure_programme_capstone_course(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_programme_capstone_after_publish() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.keep_programme_capstone_last_on_course_insert() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_programme_capstone_course(uuid) TO service_role;

-- Backfill draft Programme Capstone Courses for programmes already published.
DO $backfill$
DECLARE
    item record;
BEGIN
    FOR item IN
        SELECT id FROM public.learnora_catalogue_programmes
         WHERE status = 'published'
         ORDER BY display_order, created_at
    LOOP
        PERFORM public.ensure_programme_capstone_course(item.id);
    END LOOP;
END;
$backfill$;

COMMIT;
