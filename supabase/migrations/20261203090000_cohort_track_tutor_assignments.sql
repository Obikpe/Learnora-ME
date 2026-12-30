-- Explicit tutor-to-track assignments.
-- A tutor's organisation membership or team membership alone never grants track access.

create table if not exists public.cohort_track_tutor_assignments (
    id uuid primary key default gen_random_uuid(),
    organisation_id uuid not null references public.organisations(id) on delete cascade,
    cohort_id uuid not null references public.cohorts(id) on delete cascade,
    track_id uuid not null references public.learnora_tracks(id) on delete restrict,
    tutor_user_id uuid not null references public.users(id) on delete cascade,
    status text not null default 'active'
        check (status in ('active', 'inactive')),
    assigned_by uuid null references public.users(id) on delete set null,
    assigned_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    revoked_at timestamptz null,
    constraint cohort_track_tutor_assignment_option_fk
        foreign key (cohort_id, track_id)
        references public.cohort_track_options(cohort_id, track_id)
        on delete cascade
);

create unique index if not exists cohort_track_tutor_active_unique_idx
    on public.cohort_track_tutor_assignments(cohort_id, track_id, tutor_user_id)
    where status = 'active';

create index if not exists cohort_track_tutor_assignments_org_status_idx
    on public.cohort_track_tutor_assignments(organisation_id, status);
create index if not exists cohort_track_tutor_assignments_tutor_status_idx
    on public.cohort_track_tutor_assignments(tutor_user_id, status);
create index if not exists cohort_track_tutor_assignments_track_status_idx
    on public.cohort_track_tutor_assignments(cohort_id, track_id, status);

create or replace function public.validate_cohort_track_tutor_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    cohort_org uuid;
    cohort_state text;
    option_state text;
    tutor_role text;
    tutor_state text;
begin
    select c.organisation_id, c.status
      into cohort_org, cohort_state
      from public.cohorts c
     where c.id = new.cohort_id;

    if cohort_org is null then
        raise exception 'Cohort does not exist';
    end if;
    if cohort_org <> new.organisation_id then
        raise exception 'Tutor assignment organisation does not match the cohort';
    end if;
    if new.status = 'active' then
        if cohort_state not in ('draft', 'upcoming', 'active') then
            raise exception 'Cohort is closed to tutor assignments';
        end if;

        select cto.status
          into option_state
          from public.cohort_track_options cto
         where cto.cohort_id = new.cohort_id
           and cto.track_id = new.track_id;
        if option_state is distinct from 'active' then
            raise exception 'Tutor track must be active in this cohort';
        end if;

        select om.role, om.status
          into tutor_role, tutor_state
          from public.organisation_members om
         where om.organisation_id = new.organisation_id
           and om.user_id = new.tutor_user_id;

        if tutor_role is distinct from 'instructor'
           or tutor_state is distinct from 'active' then
            raise exception 'Tutor must have an active instructor membership in this organisation';
        end if;
    end if;

    new.updated_at := now();
    if new.status = 'active' then
        new.revoked_at := null;
    elsif new.status = 'inactive' then
        new.revoked_at := coalesce(new.revoked_at, now());
    end if;
    return new;
end;
$$;

drop trigger if exists trg_validate_cohort_track_tutor_assignment
    on public.cohort_track_tutor_assignments;
create trigger trg_validate_cohort_track_tutor_assignment
before insert or update of organisation_id, cohort_id, track_id, tutor_user_id, status
on public.cohort_track_tutor_assignments
for each row execute function public.validate_cohort_track_tutor_assignment();

-- Keep the legacy per-learner tutor field safe as well. It remains useful
-- for course-level attribution, but it cannot grant broader track access.
create or replace function public.validate_cohort_member_course_tutor_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    cohort_org uuid;
    tutor_role text;
    tutor_state text;
begin
    if new.tutor_user_id is null then
        return new;
    end if;

    select c.organisation_id
      into cohort_org
      from public.cohorts c
     where c.id = new.cohort_id;

    select om.role, om.status
      into tutor_role, tutor_state
      from public.organisation_members om
     where om.organisation_id = cohort_org
       and om.user_id = new.tutor_user_id;

    if tutor_role is distinct from 'instructor'
       or tutor_state is distinct from 'active' then
        raise exception 'Assigned tutor must have an active instructor membership in the cohort organisation';
    end if;

    return new;
end;
$$;

drop trigger if exists trg_validate_cohort_member_course_tutor_role
    on public.cohort_member_course_assignments;
create trigger trg_validate_cohort_member_course_tutor_role
before insert or update of cohort_id, tutor_user_id
on public.cohort_member_course_assignments
for each row execute function public.validate_cohort_member_course_tutor_role();

alter table public.cohort_track_tutor_assignments enable row level security;
revoke all on public.cohort_track_tutor_assignments from public, anon, authenticated;
grant all on public.cohort_track_tutor_assignments to service_role;

revoke execute on function public.validate_cohort_track_tutor_assignment() from public, anon, authenticated;
revoke execute on function public.validate_cohort_member_course_tutor_role() from public, anon, authenticated;
grant execute on function public.validate_cohort_track_tutor_assignment() to service_role;
grant execute on function public.validate_cohort_member_course_tutor_role() to service_role;
