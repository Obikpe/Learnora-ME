-- Roll back the free-first course capstone foundation.
-- Run only after all capstone data has been exported or deliberately discarded.
DROP TRIGGER IF EXISTS learnora_course_capstone_publish_guard ON public.learnora_courses;

DROP TABLE IF EXISTS public.course_capstone_evaluations;
DROP TABLE IF EXISTS public.course_capstone_submission_files;
DROP TABLE IF EXISTS public.course_capstone_uploads;
DROP TABLE IF EXISTS public.course_capstone_submissions;
DROP TABLE IF EXISTS public.course_capstone_rubric_criteria;
DROP TABLE IF EXISTS public.course_capstone_resources;
DROP TABLE IF EXISTS public.course_capstone_versions;
DROP TABLE IF EXISTS public.course_capstones;

DROP FUNCTION IF EXISTS public.enforce_course_capstone_before_publish();
DROP FUNCTION IF EXISTS public.protect_published_capstone_version();
DROP FUNCTION IF EXISTS public.protect_published_capstone_children();
DROP FUNCTION IF EXISTS public.validate_capstone_version_before_publish();
DROP FUNCTION IF EXISTS public.validate_course_capstone_submission_scope();
DROP FUNCTION IF EXISTS public.protect_course_capstone_submission();
DROP FUNCTION IF EXISTS public.protect_final_course_capstone_evaluation();
DROP FUNCTION IF EXISTS public.protect_course_capstone_upload_metadata();
DROP FUNCTION IF EXISTS public.validate_course_capstone_submission_file();
DROP FUNCTION IF EXISTS public.protect_course_capstone_submission_files();
DROP FUNCTION IF EXISTS public.validate_course_capstone_submission_status();
DROP FUNCTION IF EXISTS public.validate_final_course_capstone_evaluation();
DROP FUNCTION IF EXISTS public.replace_course_capstone_rubric(uuid, jsonb);
DROP FUNCTION IF EXISTS public.publish_course_capstone_version(uuid);

ALTER TABLE public.learnora_courses
    DROP COLUMN IF EXISTS capstone_required;
