drop trigger if exists trg_validate_cohort_track_tutor_assignment
    on public.cohort_track_tutor_assignments;
drop trigger if exists trg_validate_cohort_member_course_tutor_role
    on public.cohort_member_course_assignments;

drop function if exists public.validate_cohort_track_tutor_assignment();
drop function if exists public.validate_cohort_member_course_tutor_role();

drop table if exists public.cohort_track_tutor_assignments;
