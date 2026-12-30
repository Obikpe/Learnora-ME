-- Global Learnora ME catalogue hierarchy.
-- Deliberately separate from organisation-scoped learnora_programmes and cohort learnora_tracks.
-- Existing learner/course records are not migrated or deleted by this additive change.

begin;

create table if not exists public.learnora_catalogue_tracks (
    id uuid primary key default gen_random_uuid(),
    title text not null,
    slug text not null unique,
    description text,
    status text not null default 'draft'
        check (status in ('draft','published','archived')),
    display_order integer not null default 0 check (display_order >= 0),
    metadata jsonb not null default '{}'::jsonb
        check (jsonb_typeof(metadata) = 'object'),
    created_by uuid references public.users(id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.learnora_catalogue_programmes (
    id uuid primary key default gen_random_uuid(),
    title text not null,
    slug text not null unique,
    short_description text,
    description text,
    intended_audience text,
    learning_outcomes jsonb not null default '[]'::jsonb
        check (jsonb_typeof(learning_outcomes) = 'array'),
    skills jsonb not null default '[]'::jsonb
        check (jsonb_typeof(skills) = 'array'),
    tools jsonb not null default '[]'::jsonb
        check (jsonb_typeof(tools) = 'array'),
    recommended_experience text,
    level text,
    estimated_hours numeric(8,2)
        check (estimated_hours is null or estimated_hours >= 0),
    weekly_effort text,
    language text,
    delivery_details text,
    status text not null default 'draft'
        check (status in ('draft','published','archived')),
    display_order integer not null default 0 check (display_order >= 0),
    metadata jsonb not null default '{}'::jsonb
        check (jsonb_typeof(metadata) = 'object'),
    created_by uuid references public.users(id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.learnora_catalogue_track_programmes (
    id uuid primary key default gen_random_uuid(),
    track_id uuid not null references public.learnora_catalogue_tracks(id) on delete cascade,
    programme_id uuid not null references public.learnora_catalogue_programmes(id) on delete cascade,
    order_index integer not null default 0 check (order_index >= 0),
    created_at timestamptz not null default now(),
    constraint learnora_catalogue_track_programmes_unique
        unique (track_id, programme_id)
);

create index if not exists idx_catalogue_track_programmes_programme
    on public.learnora_catalogue_track_programmes(programme_id, track_id);

create table if not exists public.learnora_catalogue_programme_courses (
    id uuid primary key default gen_random_uuid(),
    programme_id uuid not null references public.learnora_catalogue_programmes(id) on delete restrict,
    course_id uuid not null references public.learnora_courses(id) on delete restrict,
    order_index integer not null default 0 check (order_index >= 0),
    required boolean not null default true,
    course_summary text,
    created_at timestamptz not null default now(),
    constraint learnora_catalogue_programme_courses_course_unique unique (course_id),
    constraint learnora_catalogue_programme_courses_position_unique
        unique (programme_id, order_index)
);

create index if not exists idx_catalogue_programme_courses_programme
    on public.learnora_catalogue_programme_courses(programme_id, order_index);

create or replace function public.learnora_validate_global_catalogue_course_link()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
declare
    v_course public.learnora_courses%rowtype;
begin
    select * into v_course
      from public.learnora_courses
     where id = new.course_id
     for key share;

    if not found then
        raise exception 'Catalogue Course does not exist';
    end if;
    if v_course.organisation_id is not null then
        raise exception 'Organisation-owned Courses cannot be placed in the global catalogue';
    end if;
    if v_course.ownership not in ('learnora','creator') then
        raise exception 'Only Learnora or approved Creator Courses can enter the global catalogue';
    end if;

    return new;
end;
$$;

drop trigger if exists trg_validate_global_catalogue_course_link
    on public.learnora_catalogue_programme_courses;
create trigger trg_validate_global_catalogue_course_link
before insert or update of programme_id, course_id
on public.learnora_catalogue_programme_courses
for each row execute function public.learnora_validate_global_catalogue_course_link();

create or replace function public.learnora_require_catalogue_programme_before_publish()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
declare
    v_programme_status text;
begin
    if new.organisation_id is null
       and new.ownership in ('learnora','creator')
       and new.status = 'published'
       and (tg_op = 'INSERT' or old.status is distinct from 'published') then

        select p.status into v_programme_status
          from public.learnora_catalogue_programme_courses pc
          join public.learnora_catalogue_programmes p on p.id = pc.programme_id
         where pc.course_id = new.id;

        if v_programme_status is distinct from 'published' then
            raise exception 'A global catalogue Course must belong to exactly one published Programme before publication';
        end if;
    end if;
    return new;
end;
$$;

drop trigger if exists trg_require_catalogue_programme_before_publish
    on public.learnora_courses;
create trigger trg_require_catalogue_programme_before_publish
before insert or update of status, organisation_id, ownership
on public.learnora_courses
for each row execute function public.learnora_require_catalogue_programme_before_publish();

create or replace function public.learnora_require_programme_courses_before_publish()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
    if new.status = 'published'
       and (tg_op = 'INSERT' or old.status is distinct from 'published')
       and not exists (
           select 1 from public.learnora_catalogue_programme_courses pc
           join public.learnora_courses c on c.id = pc.course_id
           where pc.programme_id = new.id
             and c.organisation_id is null
             and c.ownership in ('learnora','creator')
       ) then
        raise exception 'A catalogue Programme must contain at least one eligible global Course before publication';
    end if;
    return new;
end;
$$;

drop trigger if exists trg_require_programme_courses_before_publish
    on public.learnora_catalogue_programmes;
create trigger trg_require_programme_courses_before_publish
before insert or update of status
on public.learnora_catalogue_programmes
for each row execute function public.learnora_require_programme_courses_before_publish();

alter table public.learnora_catalogue_tracks enable row level security;
alter table public.learnora_catalogue_programmes enable row level security;
alter table public.learnora_catalogue_track_programmes enable row level security;
alter table public.learnora_catalogue_programme_courses enable row level security;

revoke all on public.learnora_catalogue_tracks,
    public.learnora_catalogue_programmes,
    public.learnora_catalogue_track_programmes,
    public.learnora_catalogue_programme_courses
from public, anon, authenticated;

grant all on public.learnora_catalogue_tracks,
    public.learnora_catalogue_programmes,
    public.learnora_catalogue_track_programmes,
    public.learnora_catalogue_programme_courses
to service_role;

revoke all on function public.learnora_validate_global_catalogue_course_link() from public, anon, authenticated;
revoke all on function public.learnora_require_catalogue_programme_before_publish() from public, anon, authenticated;
revoke all on function public.learnora_require_programme_courses_before_publish() from public, anon, authenticated;

comment on table public.learnora_catalogue_tracks is
    'Global Learnora ME discovery Tracks. Separate from cohort-scoped public.learnora_tracks.';
comment on table public.learnora_catalogue_programmes is
    'Global catalogue Programmes. Separate from organisation-scoped public.learnora_programmes.';
comment on table public.learnora_catalogue_track_programmes is
    'Many-to-many discovery association: a Programme may appear under multiple global Tracks.';
comment on table public.learnora_catalogue_programme_courses is
    'Ordered global catalogue Courses. A unique course_id enforces one Programme per Course.';
comment on column public.learnora_catalogue_programme_courses.course_summary is
    'Safe public summary of the Course for Programme previews; must not contain lesson titles or lesson content.';

commit;
