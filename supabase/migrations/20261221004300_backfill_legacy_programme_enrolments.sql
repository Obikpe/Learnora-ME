-- Backfill Programme memberships that were explicitly recorded by the
-- earlier Course-only Programme enrolment flow. Ordinary individual Course
-- enrolments are intentionally not inferred as Programme enrolments.

begin;

with legacy_programme_enrolments as (
    select
        e.user_id,
        substring(e.source_type from length('programme_enrolment:') + 1)::uuid as programme_id,
        bool_or(e.status = 'active') as has_active_course,
        min(e.enrolled_at) as first_enrolled_at,
        max(coalesce(e.completed_at, e.enrolled_at)) as last_completed_at
    from public.learnora_enrolments e
    where e.organisation_id is null
      and e.cohort_id is null
      and e.status in ('active', 'completed')
      and e.source_type ~ '^programme_enrolment:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    group by
        e.user_id,
        substring(e.source_type from length('programme_enrolment:') + 1)::uuid
)
insert into public.learnora_programme_enrolments (
    user_id,
    programme_id,
    status,
    enrolled_at,
    completed_at
)
select
    legacy.user_id,
    legacy.programme_id,
    case when legacy.has_active_course then 'active' else 'completed' end,
    coalesce(legacy.first_enrolled_at, now()),
    case when legacy.has_active_course then null
         else coalesce(legacy.last_completed_at, now())
    end
from legacy_programme_enrolments legacy
join public.learnora_catalogue_programmes programme
  on programme.id = legacy.programme_id
on conflict (user_id, programme_id) do nothing;

commit;
