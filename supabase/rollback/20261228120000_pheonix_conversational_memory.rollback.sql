-- Roll back Pheonix conversational memory without altering original chat transcripts.
DROP TABLE IF EXISTS public.learnora_ai_memory_jobs;
DROP TABLE IF EXISTS public.learnora_ai_user_memories;
DROP TABLE IF EXISTS public.learnora_ai_conversation_summaries;
