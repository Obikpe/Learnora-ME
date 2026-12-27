-- Pheonix conversational memory: rolling summaries, durable learner memories and retryable maintenance jobs.
-- Original chat transcripts remain in learnora_ai_conversations / learnora_ai_messages.

create table if not exists public.learnora_ai_conversation_summaries (
    id uuid primary key default gen_random_uuid(),
    conversation_id uuid not null unique references public.learnora_ai_conversations(id) on delete cascade,
    user_id uuid not null references public.users(id) on delete cascade,
    summary_text text not null,
    covered_through_message_id uuid references public.learnora_ai_messages(id) on delete set null,
    covered_through_created_at timestamptz,
    covered_message_count integer not null default 0 check (covered_message_count >= 0),
    summary_version integer not null default 1 check (summary_version > 0),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists idx_ai_conversation_summaries_user
    on public.learnora_ai_conversation_summaries(user_id, updated_at desc);

create table if not exists public.learnora_ai_user_memories (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.users(id) on delete cascade,
    category text not null check (category in ('goal','preference','learning_need','prior_knowledge','project','constraint','other')),
    content text not null check (length(btrim(content)) between 1 and 1000),
    content_hash text not null,
    provenance text not null check (provenance in ('explicit','observed')),
    status text not null default 'active' check (status in ('active','superseded','disputed')),
    confidence numeric(4,3) not null default 1.000 check (confidence >= 0 and confidence <= 1),
    source_conversation_id uuid references public.learnora_ai_conversations(id) on delete set null,
    source_message_ids uuid[] not null default '{}'::uuid[],
    last_confirmed_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint learnora_ai_user_memories_user_hash_key unique (user_id, content_hash)
);

create index if not exists idx_ai_user_memories_user_updated
    on public.learnora_ai_user_memories(user_id, updated_at desc);

create index if not exists idx_ai_user_memories_user_category
    on public.learnora_ai_user_memories(user_id, category);

create table if not exists public.learnora_ai_memory_jobs (
    id uuid primary key default gen_random_uuid(),
    conversation_id uuid not null unique references public.learnora_ai_conversations(id) on delete cascade,
    user_id uuid not null references public.users(id) on delete cascade,
    status text not null default 'pending' check (status in ('pending','processing','completed','failed')),
    attempts integer not null default 0 check (attempts >= 0),
    available_at timestamptz not null default now(),
    locked_at timestamptz,
    last_memory_extracted_message_id uuid references public.learnora_ai_messages(id) on delete set null,
    last_error text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists idx_ai_memory_jobs_pending
    on public.learnora_ai_memory_jobs(user_id, status, available_at, created_at);

alter table public.learnora_ai_conversation_summaries enable row level security;
alter table public.learnora_ai_user_memories enable row level security;
alter table public.learnora_ai_memory_jobs enable row level security;

-- All memory operations go through the authenticated FastAPI layer using the
-- service role and explicit owner checks. Browser roles receive no direct access.
revoke all on public.learnora_ai_conversation_summaries from anon, authenticated;
revoke all on public.learnora_ai_user_memories from anon, authenticated;
revoke all on public.learnora_ai_memory_jobs from anon, authenticated;
grant all on public.learnora_ai_conversation_summaries to service_role;
grant all on public.learnora_ai_user_memories to service_role;
grant all on public.learnora_ai_memory_jobs to service_role;
