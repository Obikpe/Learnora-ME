-- Append AI-generated Courses to the end of their target Programme.
CREATE OR REPLACE FUNCTION public.create_course_from_generation_job(p_job_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_job public.learnora_course_generation_jobs%ROWTYPE;
    v_module jsonb;
    v_lesson jsonb;
    v_module_order integer;
    v_lesson_order integer;
    v_module_id uuid;
    v_lesson_id uuid;
    v_course_id uuid;
    v_course_slug text;
    v_lesson_slug text;
    v_lesson_content text;
    v_lesson_type text;
    v_duration_minutes integer;
    v_package public.learnora_lesson_production_packages%ROWTYPE;
    v_quiz_id uuid;
    v_question jsonb;
    v_question_order integer;
    v_correct_index integer;
    v_correct_answer text;
    v_estimated_hours numeric;
BEGIN
    SELECT *
      INTO v_job
      FROM public.learnora_course_generation_jobs
     WHERE id = p_job_id
     FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Course generation job was not found';
    END IF;

    IF v_job.status IN ('created', 'published') AND v_job.created_course_id IS NOT NULL THEN
        RETURN v_job.created_course_id;
    END IF;

    IF v_job.status <> 'approved' OR v_job.approved_by_staff_id IS NULL OR v_job.approved_at IS NULL THEN
        RAISE EXCEPTION 'Course generation job must be explicitly approved before course creation';
    END IF;

    IF v_job.target_programme_id IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.learnora_catalogue_programmes p
         WHERE p.id = v_job.target_programme_id AND p.status <> 'archived'
    ) THEN
        RAISE EXCEPTION 'A valid global catalogue Programme is required for this Course draft';
    END IF;

    IF jsonb_typeof(v_job.curriculum_data->'modules') IS DISTINCT FROM 'array'
       OR jsonb_array_length(v_job.curriculum_data->'modules') = 0 THEN
        RAISE EXCEPTION 'Course generation job has no valid module structure';
    END IF;

    v_course_slug := COALESCE(
        NULLIF(v_job.course_slug, ''),
        trim(both '-' from regexp_replace(lower(v_job.course_title), '[^a-z0-9]+', '-', 'g'))
    );

    IF EXISTS (
        SELECT 1
          FROM public.learnora_courses c
         WHERE c.organisation_id IS NULL
           AND c.slug = v_course_slug
    ) THEN
        v_course_slug := v_course_slug || '-' || substr(replace(p_job_id::text, '-', ''), 1, 8);
    END IF;

    SELECT COALESCE(sum(latest.estimated_duration_seconds), 0)::numeric / 3600
      INTO v_estimated_hours
      FROM (
          SELECT DISTINCT ON (p.module_order, p.lesson_order)
                 p.estimated_duration_seconds
            FROM public.learnora_lesson_production_packages p
           WHERE p.job_id = p_job_id
             AND p.status = 'approved'
           ORDER BY p.module_order, p.lesson_order, p.version DESC
      ) AS latest;

    INSERT INTO public.learnora_courses (
        title, slug, short_description, description, level, status,
        ownership, estimated_hours, settings, created_by
    )
    VALUES (
        v_job.course_title,
        v_course_slug,
        v_job.curriculum_data->>'short_description',
        v_job.curriculum_data->>'course_description',
        v_job.course_level,
        'draft',
        'learnora',
        v_estimated_hours,
        jsonb_build_object(
            'ai_generated', true,
            'generation_job_id', p_job_id,
            'learning_outcomes', COALESCE(v_job.curriculum_data->'learning_outcomes', '[]'::jsonb),
            'prerequisites', COALESCE(v_job.curriculum_data->'prerequisites', '[]'::jsonb),
            'target_programme_id', v_job.target_programme_id
        ),
        v_job.created_by_user_id
    )
    RETURNING id INTO v_course_id;

    INSERT INTO public.learnora_catalogue_programme_courses (programme_id, course_id, order_index, required)
    SELECT v_job.target_programme_id, v_course_id, COALESCE(MAX(order_index) + 1, 0), true
      FROM public.learnora_catalogue_programme_courses
     WHERE programme_id = v_job.target_programme_id;

    FOR v_module, v_module_order IN
        SELECT value, ordinality::integer - 1
          FROM jsonb_array_elements(v_job.curriculum_data->'modules')
               WITH ORDINALITY AS modules(value, ordinality)
    LOOP
        INSERT INTO public.course_modules (course_id, title, description, order_index, status)
        VALUES (v_course_id, v_module->>'title', v_module->>'description', v_module_order, 'draft')
        RETURNING id INTO v_module_id;

        IF jsonb_typeof(v_module->'lessons') IS DISTINCT FROM 'array'
           OR jsonb_array_length(v_module->'lessons') = 0 THEN
            RAISE EXCEPTION 'Generated module % has no lessons', v_module_order;
        END IF;

        FOR v_lesson, v_lesson_order IN
            SELECT value, ordinality::integer - 1
              FROM jsonb_array_elements(v_module->'lessons')
                   WITH ORDINALITY AS lessons(value, ordinality)
        LOOP
            SELECT *
              INTO v_package
              FROM public.learnora_lesson_production_packages p
             WHERE p.job_id = p_job_id
               AND p.module_order = v_module_order
               AND p.lesson_order = v_lesson_order
               AND p.version = (
                   SELECT max(p2.version)
                     FROM public.learnora_lesson_production_packages p2
                    WHERE p2.job_id = p_job_id
                      AND p2.module_order = v_module_order
                      AND p2.lesson_order = v_lesson_order
               )
               AND p.status = 'approved'
             LIMIT 1;

            IF NOT FOUND THEN
                RAISE EXCEPTION 'Lesson production package is not approved for module % lesson %',
                    v_module_order, v_lesson_order;
            END IF;

            v_lesson_content := v_package.concise_note;
            IF NULLIF(trim(v_package.practice_activity), '') IS NOT NULL THEN
                v_lesson_content := v_lesson_content || E'\n\n## Practice\n\n' || v_package.practice_activity;
            END IF;

            v_lesson_type := CASE v_package.lesson_format
                WHEN 'text_practice' THEN 'text'
                WHEN 'mixed' THEN 'mixed'
                ELSE 'video'
            END;

            v_duration_minutes := greatest(
                1,
                least(5, ceil(v_package.estimated_duration_seconds::numeric / 60)::integer)
            );

            v_lesson_slug := trim(
                both '-' from regexp_replace(lower(v_lesson->>'title'), '[^a-z0-9]+', '-', 'g')
            ) || '-' || (v_module_order + 1)::text || '-' || (v_lesson_order + 1)::text;

            INSERT INTO public.learnora_lessons (
                module_id, title, slug, description, order_index,
                lesson_type, content, duration_minutes, status
            )
            VALUES (
                v_module_id,
                v_lesson->>'title',
                v_lesson_slug,
                v_lesson->>'description',
                v_lesson_order,
                v_lesson_type,
                v_lesson_content,
                v_duration_minutes,
                'draft'
            )
            RETURNING id INTO v_lesson_id;

            UPDATE public.learnora_lesson_production_packages
               SET lesson_id = v_lesson_id
             WHERE id = v_package.id;

            IF jsonb_typeof(v_package.knowledge_check) = 'array'
               AND jsonb_array_length(v_package.knowledge_check) > 0 THEN
                INSERT INTO public.quizzes (
                    course_id, module_id, lesson_id, title, description,
                    passing_score, is_published
                )
                VALUES (
                    v_course_id,
                    v_module_id,
                    v_lesson_id,
                    'Quick check: ' || (v_lesson->>'title'),
                    'Check your understanding of ' || (v_lesson->>'title') || '.',
                    70,
                    false
                )
                RETURNING id INTO v_quiz_id;

                FOR v_question, v_question_order IN
                    SELECT value, ordinality::integer - 1
                      FROM jsonb_array_elements(v_package.knowledge_check)
                           WITH ORDINALITY AS questions(value, ordinality)
                LOOP
                    v_correct_index := NULLIF(v_question->>'correct_option', '')::integer;
                    IF jsonb_typeof(v_question->'options') IS DISTINCT FROM 'array' THEN
                        RAISE EXCEPTION 'Knowledge-check options are invalid for lesson %', v_lesson_order;
                    END IF;
                    IF v_correct_index IS NULL
                       OR v_correct_index < 0
                       OR v_correct_index >= jsonb_array_length(v_question->'options')
                       OR NULLIF(trim(v_question->>'question'), '') IS NULL THEN
                        RAISE EXCEPTION 'Knowledge-check answer or question is invalid for lesson %', v_lesson_order;
                    END IF;

                    v_correct_answer := v_question->'options'->>v_correct_index;
                    INSERT INTO public.quiz_questions (
                        quiz_id, question, question_type, options, correct_answer,
                        explanation, points, order_index
                    )
                    VALUES (
                        v_quiz_id,
                        v_question->>'question',
                        'multiple_choice',
                        v_question->'options',
                        to_jsonb(v_correct_answer),
                        v_question->>'explanation',
                        1,
                        v_question_order
                    );
                END LOOP;
            END IF;

            IF v_package.video_source = 'ai'
               AND v_package.lesson_format <> 'text_practice'
               AND jsonb_typeof(v_package.video_plan) = 'array'
               AND jsonb_array_length(v_package.video_plan) > 0 THEN
                INSERT INTO public.learnora_video_render_jobs (
                    generation_job_id, production_package_id, lesson_id,
                    object_key, voice_id, status, queued_by_staff_id
                )
                VALUES (
                    p_job_id,
                    v_package.id,
                    v_lesson_id,
                    'courses/' || v_course_id::text ||
                    '/modules/' || v_module_id::text ||
                    '/lessons/' || v_lesson_id::text ||
                    '/' || v_package.id::text || '.mp4',
                    'bf_emma',
                    'queued',
                    v_job.approved_by_staff_id
                )
                ON CONFLICT (production_package_id) DO NOTHING;
            END IF;
        END LOOP;
    END LOOP;

    UPDATE public.learnora_course_generation_jobs
       SET status = 'created',
           created_course_id = v_course_id
     WHERE id = p_job_id;

    RETURN v_course_id;
END;
$function$;

