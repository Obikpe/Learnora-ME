alter table public.quiz_active_sessions
    add column if not exists questions_snapshot jsonb;

alter table public.quiz_attempts
    add column if not exists questions_snapshot jsonb;
