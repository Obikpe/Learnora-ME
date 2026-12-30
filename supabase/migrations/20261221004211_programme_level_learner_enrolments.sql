-- Durable Programme-level enrolment records.
-- Course access remains represented by learnora_enrolments and is reconciled
-- when a linked Course becomes published.

begin;

create table if not exists public.learnora_programme_enrolments (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.users(id) on delete cascade,
    programme_id uuid not null references public.learnora_catalogue_programmes(id) on delete restrict,
    status text not null default 'active'
        check (status in ('active', 'completed', 'withdrawn')),
    enrolled_at timestamptz not null default now(),
    completed_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint learnora_programme_enrolments_user_programme_unique
        unique (user_id, programme_id),
    constraint learnora_programme_enrolments_completion_check
        check ((status = 'completed' and completed_at is not null) or status <> 'completed')
);

create index if not exists idx_learnora_programme_enrolments_programme_status
    on public.learnora_programme_enrolments(programme_id, status);

create index if not exists idx_learnora_programme_enrolments_user_status
    on public.learnora_programme_enrolments(user_id, status);

alter table public.learnora_programme_enrolments enable row level security;

revoke all on public.learnora_programme_enrolments from public, anon, authenticated;
grant all on public.learnora_programme_enrolments to service_role;

comment on table public.learnora_programme_enrolments is
    'Programme-level enrolment records for individual Learnora learners. Course access is represented separately by learnora_enrolments and is reconciled as Programme Courses are published.';

commit;
