-- Registry of verified Practice Lab uploads. Browser roles cannot read or mutate it.
create table if not exists public.practice_submission_uploads (
  id uuid primary key default gen_random_uuid(),
  storage_path text not null unique,
  user_id uuid not null,
  project_id uuid not null,
  submission_id uuid null,
  file_name text not null,
  byte_size bigint not null check (byte_size > 0 and byte_size <= 52428800),
  content_type text not null,
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  scan_status text not null check (scan_status in ('clean')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);

create index if not exists practice_submission_uploads_owner_project_idx
  on public.practice_submission_uploads (user_id, project_id, created_at desc);
create index if not exists practice_submission_uploads_expiry_idx
  on public.practice_submission_uploads (expires_at)
  where submission_id is null;
create index if not exists practice_submission_uploads_submission_idx
  on public.practice_submission_uploads (submission_id)
  where submission_id is not null;

alter table public.practice_submission_uploads enable row level security;
revoke all on public.practice_submission_uploads from anon, authenticated;
grant all on public.practice_submission_uploads to service_role;
