# Pheonix Conversational Memory and Quiz Output Specification

**Status:** Conversational memory and sequential quiz rendering deployed 28 December 2026; unified chat interface and assistant prompt implemented in source, release checks pending  
**Decision date:** 28 December 2026  
**Repository:** `Obikpe/Learnora-ME`, branch `main`  
**Primary application:** Learnora ME individual learner experience (`frontend-v02/`)  
**AI service:** Shared FastAPI backend (`backend-python/`) and existing Pheonix AI gateway  
**Data platform:** Active Pheonix Supabase project and repository migrations  
**Scope:** One unified Pheonix chat interface, private conversational continuity, learner-specific memory, rolling summaries, personalised recommendations, and reliable sequential numbering for AI-generated quizzes.

## 1. Purpose

Pheonix must provide continuity across conversations. A learner should be able to return to an earlier conversation and continue it, while a new conversation should be able to draw on relevant information the learner has shared previously. Pheonix should use this context to personalise explanations, practice suggestions, learning recommendations and next steps.

The system must preserve the distinction between:
- **Conversation history:** what was said in a particular conversation.
- **Conversation summary:** a compact representation of older messages in that same conversation.
- **Long-term learner memory:** selected, durable information that is useful across conversations.

These are connected but are not interchangeable. A summary is not a replacement for the original chat record. A long-term memory is not a transcript of every question the learner has asked.

This specification also fixes a separate output defect: when Pheonix generates a multi-question quiz, every question must have a unique, sequential number rather than restarting at 1.

## 2. Product requirements and boundaries

1. Each authenticated learner has an isolated set of conversations and memories.
2. Conversations are privately stored, titled and timestamped for Pheonix continuity; learners are not shown a transcript browser or previous-chat list.
3. Messages are stored with their author/role, content, ordering and timestamps.
4. New conversations can retrieve relevant learner memory and, where appropriate, relevant summaries from prior conversations.
5. Memory retrieval is relevance-scoped. Do not inject every historical message or memory into every prompt.
6. Older conversation messages are periodically summarised. Recent messages remain available verbatim for immediate continuity.
7. The original transcript is retained by default. Summarisation is a context/token optimisation, not automatic deletion or a claim of database-storage reduction.
8. A learner can inspect, correct and delete long-term memories. Learners can delete individual conversations. Deleting a conversation does not automatically delete separately stored learner memories unless the learner chooses to clear those memories too.
9. Pheonix must not store every passing question as a durable memory. Prefer explicit goals, stable preferences, learning objectives, demonstrated learning needs and ongoing projects when useful.
10. Distinguish facts explicitly stated by the learner from uncertain inferences. Record confidence/provenance and avoid presenting inferences as facts.
11. Sensitive disclosures must not be automatically extracted into long-term memory. Apply data minimisation and the applicable privacy policy.
12. Memory is user-specific and must never be shared across learners, cohorts or organisations unless a separately approved, explicitly aggregated and non-identifying feature requires it.
13. The feature uses the existing free Pheonix AI infrastructure and approved provider configuration. No paid memory provider, paid fallback or automatic paid upgrade is permitted.
14. Memory retrieval, summarisation or extraction failures must not prevent ordinary chat. Fall back to the current conversation context and log a safe operational event.
15. Existing conversations and messages must be migrated or adopted without losing learner history. Do not create a parallel chat store before inspecting the existing schema and APIs.

## 3. Conversation history lifecycle

### 3.1 Conversation identity and message ordering

Every conversation belongs to exactly one authenticated learner. Each message belongs to exactly one conversation. Store stable message identity, role, content, creation time and deterministic order. Do not rely on timestamp equality alone to order messages.

Conversation metadata should support at least a title, created/updated timestamps, last activity, ownership and archival/deletion state. The learner UI is one continuous chat surface. It may start a fresh chat, but it must not display a previous-chat list or transcript browser. Pheonix retrieves relevant summaries and memories behind the scenes.

A conversation must remain isolated from other learners even if a client submits another user's conversation identifier. Ownership must be checked server-side and enforced through database access controls.

### 3.2 Recent context window

For each AI turn, construct the prompt from:
- system and product instructions;
- relevant learner memories;
- the current conversation's rolling summary, if one exists;
- a bounded window of the most recent verbatim messages;
- the current learner message;
- relevant learning/course context that the learner is authorised to access.

Use token-aware context budgeting rather than a fixed message count alone. Preserve enough recent verbatim messages for conversational coherence. Avoid duplicating the same information in both summary and recent messages.

### 3.3 Rolling summarisation

Summarisation runs when the conversation crosses a configurable token/message threshold or when a safe background maintenance job identifies a conversation that needs compaction.

The summariser should:
1. Select an older contiguous message range, excluding the recent verbatim window.
2. Combine that range with the previous summary, if present.
3. Produce a structured, concise summary.
4. Preserve the learner's goal, key context, decisions, explanations already given, unresolved questions, commitments/next steps, relevant constraints and learning difficulties explicitly demonstrated.
5. Distinguish learner statements from assistant suggestions and unconfirmed assumptions.
6. Preserve important exact values, names, dates or code only when needed for continuity; do not attempt to reproduce the full transcript.
7. Record the covered message range, source message IDs, summary version, model/profile, timestamps and processing status.
8. Commit the new summary and its coverage marker atomically so a failed run cannot mark unsummarised messages as processed.
9. Be idempotent. Retrying a job must not duplicate summaries or skip messages.
10. Never delete the original messages as a side effect of summarisation.

A failed or empty summary must not overwrite a valid previous summary. Retry with bounded attempts and safe backoff. Keep summarisation asynchronous where the existing job infrastructure permits; it must not delay the learner's immediate response.

### 3.4 Storage and retention

The initial policy retains original messages and summaries. This improves auditability and lets the system regenerate summaries if the summarisation strategy changes. It also means summarisation alone does not reduce raw database storage. Storage retention, export and permanent deletion require explicit lifecycle rules and must be implemented separately.

## 4. Long-term learner memory

### 4.1 Eligible memory categories

Potential memory categories include:
- learner-stated goals and learning objectives;
- stable explanation or practice preferences;
- prior knowledge the learner has explicitly described or demonstrated;
- recurring topics that need reinforcement;
- active projects and their current status;
- constraints relevant to learning recommendations;
- decisions or commitments that are likely to matter in future sessions.

Do not store credentials, authentication secrets, payment data, or sensitive personal disclosures as memory. Do not infer protected or sensitive traits. Do not turn one-off curiosity into a durable preference.

### 4.2 Memory record requirements

A memory record should support:
- owner learner ID;
- memory category and concise content;
- provenance (explicit learner statement, observed interaction or other approved source);
- confidence where the content is inferred;
- source conversation/message references where available;
- created and last-confirmed timestamps;
- last-used timestamp where useful;
- status (active, superseded, disputed or deleted);
- optional expiry/review timestamp;
- version/update history or audit event.

The schema must be derived after inspecting current tables and identity relationships. Names in this specification are conceptual and do not authorise creating duplicate tables if equivalent structures already exist.

### 4.3 Extraction, correction and conflict handling

Memory extraction should be conservative and preferably asynchronous. Only save information with plausible future value. Explicit statements have stronger authority than inferred patterns.

When a learner corrects a memory, update or supersede it and preserve the correction's provenance. When two memories conflict, prefer the latest explicit statement where the meaning is clear; otherwise ask the learner rather than silently guessing. Do not retain contradictory active memories as if both are certain.

### 4.4 Personalised retrieval and recommendations

Retrieve only memories relevant to the current request. Relevance can be based on category, recency, confidence and semantic similarity if an approved free/local embedding approach is available. Embeddings are optional; they are not a prerequisite for a useful first implementation.

Examples:
- A learner who explicitly says they are new to Python can receive beginner-appropriate explanations.
- A learner who repeatedly requests worked examples may receive more worked examples, while retaining the ability to change that preference.
- A learner who struggled with a concept can receive targeted practice when that concept is relevant.
- A learner asking what to study next can receive recommendations informed by their goals, course progress and relevant prior discussions.

Memory must not override the learner's current request, course prerequisites, verified learning progress, safety requirements or access permissions. Recommendations should not claim mastery or weakness based only on a single question.

### 4.5 Learner controls

Provide an understandable memory-management surface where the learner can:
- review saved memories;
- correct a memory;
- delete an individual memory;
- clear all long-term memories;
- delete an individual conversation;
- understand that deleting a conversation does not automatically remove independently stored memories derived from it.

Any full account deletion flow must follow the platform's separately approved account lifecycle policy. Respect deletion across derived summaries, embeddings, caches and other memory indexes where required.

## 5. Data security, privacy and reliability

- Scope every read/write by the authenticated learner on the server.
- Enable and verify Row Level Security for learner-owned records; service-role operations must perform explicit ownership checks and never trust client-supplied learner IDs.
- Do not expose service-role keys or privileged database access to the browser.
- Validate conversation and message ownership before appending, reading, summarising, exporting or deleting.
- Apply appropriate rate limits and payload-size limits to chat and memory-maintenance endpoints.
- Avoid logging raw chat content or memory values in application logs. Use identifiers and safe status/error metadata.
- Prevent prompt injection in stored messages or retrieved summaries from changing system policy. Treat all retrieved user-generated content as untrusted context, not instructions.
- Keep memory retrieval bounded to prevent context bloat and accidental disclosure.
- Test cross-account isolation, deletion, correction, retry and concurrent message writes.
- Do not make memory availability a dependency for normal chat availability.

## 6. Conceptual data model

Inspect and reuse the current chat/conversation/message schema before adding tables. The following are logical entities, not mandatory literal table names:

| Logical entity | Responsibility |
|---|---|
| Conversation | Learner-owned chat identity and metadata |
| Message | Ordered user/assistant/system/tool message record for a conversation |
| Conversation summary | Versioned rolling summary with exact covered message range |
| Learner memory | Durable, curated, learner-owned memory with provenance and confidence |
| Memory source link | Traceability to source conversations/messages |
| Memory job | Retryable summarisation/extraction work and processing status, if existing job infrastructure cannot represent it |

Semantic embeddings are optional. If used, they must have the same owner isolation and deletion lifecycle as the memory record they represent.

## 7. Quiz generation: sequential question numbering

### 7.1 Required behaviour

Whenever Pheonix generates a quiz with multiple questions, question numbering must be unique and sequential within that quiz:
- first question: 1
- second question: 2
- third question: 3
- continue incrementing by one through the final question.

The same numbering must be preserved across the quiz prompt, structured AI response, rendered chat output and any regenerated/continued quiz segment. Numbering must not restart at 1 for every item.

### 7.2 Structured output first

Prefer a structured quiz representation in which questions are an ordered array and numbering is assigned by the application renderer from the array index (index + 1), rather than trusting the model to emit literal numbers. Each question should have a stable item identity or array position, prompt, options where applicable, and answer/explanation fields according to the existing quiz contract.

If Pheonix returns Markdown instead of a structured quiz, require a single ordered numbered list and validate the output before rendering. Do not create a separate numbered list for each question. Do not use repeated headings or nested lists that cause every item to render as “1.”.

For streamed responses, numbering must remain stable as tokens arrive. Prefer parsing/rendering structured question objects or a single continuous ordered list. Do not re-mount each question as an independent ordered list with a fresh starting number.

### 7.3 Prompt and rendering rules

The quiz-generation prompt must explicitly state:
- generate the requested number of distinct questions;
- output them in one ordered sequence;
- number them 1 through N with no resets, duplicates or omissions when literal numbering is required;
- keep answer options nested under their parent question and do not number options as questions;
- when continuing a partial quiz, continue from the next number rather than restarting;
- do not use separate independent ordered lists for each question.

The renderer is the final authority for numbering. Even if the model emits malformed numbering, the UI must display a continuous sequence. If the quiz is generated in batches, carry an explicit starting index or combine batches into one ordered collection before rendering.

### 7.4 Regression cases

Test:
1. Three-question quiz renders 1, 2, 3.
2. Ten-question quiz renders 1 through 10.
3. Questions with nested A/B/C/D options keep options separate from question numbering.
4. A quiz streamed incrementally does not show every question as 1.
5. A continued quiz starting after question 3 begins at 4.
6. Markdown output with repeated ordered-list blocks is normalised into one continuous sequence.
7. Structured output with missing or duplicate display numbers is rendered from array order.
8. Explanations and follow-up prompts do not accidentally become quiz questions.

## 8. Implementation sequence

1. **Inspect current architecture first:** locate existing chat endpoints, conversation/message persistence, Pheonix prompt construction, streaming parser/renderer, quiz generation prompts and existing migrations.
2. **Reconcile documentation and live schema:** verify the actual current Pheonix schema and active migration history. Do not assume conceptual table names in this document already exist or are required.
3. **Document the concrete schema/API design:** identify reused objects, additive migrations, RLS policies, indexes, ownership checks and background-job mechanism.
4. **Implement sequential quiz numbering:** fix the prompt and the final renderer/structured output path, with regression tests.
5. **Implement durable conversation persistence:** ensure every message is reliably stored and conversations can be reopened without cross-user access.
6. **Implement rolling summaries:** add bounded, idempotent asynchronous summarisation with exact coverage tracking and retry handling.
7. **Implement learner memory:** conservative extraction, relevant retrieval, correction and deletion controls.
8. **Integrate personalisation:** use relevant memory alongside current course progress and conversation context, without overriding current instructions.
9. **Verify:** backend tests, frontend build, migration replay/rollback, RLS/cross-user tests, streaming tests, quiz numbering tests, summarisation idempotency, deletion propagation and live smoke tests where authorised.
10. **Deploy only after explicit instruction and after release checks pass.** Do not apply production migrations or deploy as an assumed consequence of this specification.

## 9. Acceptance criteria

The feature is complete only when all of the following are demonstrated:

### Conversation continuity
- Conversation records and messages are stored privately for Pheonix's internal continuity, summarisation and memory retrieval.
- Learners are not expected to browse, list, reopen or manage previous chats. No learner-facing chat-history interface is required.
- Learners can ask Pheonix again in a new interaction; Pheonix retrieves relevant saved context where appropriate without requiring the learner to locate an earlier conversation.
- Messages are persisted and retain deterministic order.
- A new conversation can use relevant long-term memories without loading unrelated full transcripts.
- Conversation summaries accurately preserve the important context and unresolved work from covered messages.
- Recent messages remain verbatim and summary coverage has no gaps or overlaps.
- Summary retries are idempotent and failures preserve the last valid summary.

### Learner memory
- Explicit, useful learner preferences/goals can be retained and used in relevant future conversations.
- One-off questions are not automatically promoted into durable memories.
- Inferred information is labelled as inferred with confidence/provenance.
- Learners can inspect, correct and delete memories.
- Deleting one conversation does not silently delete unrelated memories; deletion semantics are clearly communicated.
- Cross-account memory access is blocked and tested.

### Quiz numbering
- Multi-question quizzes render a continuous 1..N sequence.
- Nested answer options do not affect question numbering.
- Streaming and continuation do not restart numbering.
- The UI normalises malformed model numbering using structured array order or one continuous ordered list.

### Product and operational constraints
- Existing chat works if memory services fail.
- No paid provider or paid fallback is introduced.
- Original transcripts are not deleted by summarisation.
- No production migration or deployment occurs without the required approval.

## 10. Related documents

- [Documentation guide](README.md)
- [Product decisions](PRODUCT_DECISIONS.md)
- [AI course production and media architecture](AI_COURSE_PRODUCTION_AND_MEDIA_ARCHITECTURE.md)
- [Product engineering specification](PRODUCT_ENGINEERING_SPEC.md)
- [Engineering history and decisions](ENGINEERING_HISTORY_AND_DECISIONS.md)

## 12. Product decision — one unified Pheonix chat interface

**Decision date:** 28 December 2026

Pheonix is one assistant, not a collection of separately selected AI products. The learner-facing AI Assistant section must present one straightforward chat interface. Remove the AI Tutor / AI Quiz split and any tutor, coach, practice, project or summariser mode cards, tabs, selectors, labels or separate chat entry points from this learner-facing section.

### Required learner experience

- The page is a single chat surface headed **Pheonix** (or **AI chat**), with one message composer and one send action.
- Learners ask naturally for explanations, tutoring, practice questions, quizzes, study plans, summaries, project help, feedback or general learning support in the same conversation.
- Pheonix infers the task from the learner's message and responds appropriately. It must not ask the learner to switch modes or imply that a separate AI Quiz product is required.
- AI-generated practice quizzes are created and discussed in the same chat, with continuous question numbering and answer options nested under each question.
- The interface must not display a previous-chat list or transcript browser. Conversation records, summaries and memory remain available to Pheonix behind the scenes for continuity. A memory-management link remains available as a separate learner control.
- Keep a simple **New chat** action if needed to start a fresh conversation. Do not expose mode-specific conversation histories.
- When opened with verified lesson context, the same chat receives that context without changing assistant identity or UI.
- Official course assessments remain distinct learning records with their existing grading, progress and integrity rules. This decision does not permit AI assistance during a live graded assessment where such assistance is currently prohibited. Learners may ask Pheonix to generate practice quizzes in ordinary chat.
- Keep the current free-provider restriction, learner memory privacy, server-side ownership checks, streaming behaviour, markdown rendering, responsive layout and safe error handling.

### Implementation contract

- The learner-facing page sends all ordinary chat requests through one stable assistant feature key for backwards compatibility with existing quota and permission configuration; the key is an implementation detail, not a visible mode.
- The Pheonix system prompt defines one general-purpose learning assistant that can teach, explain, generate practice quizzes, plan, summarise learner-provided material and guide projects. It must preserve assessment integrity and never invent verified scores or completion.
- Legacy feature-specific transcripts may remain stored internally. Do not show separate feature modes or feature-specific history to learners.
- Remove mode-specific UI state, mode switching, mode-specific placeholders and mode-specific empty states from the learner AI page.
- Update the automated checks to assert one chat experience and ensure generated quizzes still render as one continuous numbered sequence.

### Acceptance checks

1. The learner AI page has one chat interface and no tutor/quiz/mode selector cards.
2. The learner can ask for a lesson explanation and then request a quiz in the same conversation without changing modes.
3. Pheonix can also respond to planning, summarisation and project-help requests in that same conversation.
4. A three- or ten-question generated quiz renders 1, 2, 3 … N without resetting.
5. No previous-chat list or transcript browser is displayed; private continuity still works through the backend.
6. Lesson context remains attached when the chat is opened from a lesson.
7. Live graded-assessment restrictions remain enforced.
8. Existing memory management remains accessible and all ordinary chat requests continue to use the approved free AI provider only.

## 13. Implementation log — 28 December 2026

### Implemented in the repository

- Reused the existing `learnora_ai_conversations` and `learnora_ai_messages` tables as the canonical transcript store; no duplicate chat store was created.
- Retained owner-scoped conversation and message records in the backend. The learner chat component keeps only the active conversation ID for the current interaction; it does not display a previous-chat list or offer a reopen-chat workflow.
- Added the additive migration `20261228120000_pheonix_conversational_memory.sql` defining:
  - `learnora_ai_conversation_summaries` for rolling, versioned per-chat summaries and coverage markers;
  - `learnora_ai_user_memories` for curated cross-chat learner context with category, provenance, confidence, source references and lifecycle status;
  - `learnora_ai_memory_jobs` for bounded, retryable background maintenance and extraction checkpoints.
- The migration enables RLS, revokes direct browser-role privileges and grants the backend service role access. FastAPI operations additionally use authenticated account type, role, organisation scope and owner filters.
- Background maintenance is scheduled after successful individual-learner chat turns. It keeps the most recent 18 messages verbatim, summarises older contiguous messages in bounded chunks, and uses the summary coverage marker to avoid replaying already summarised messages. Failed memory extraction can retry the most recent unprocessed learner statement even when the learner's next turn does not repeat a memory cue.
- Durable memory extraction is conservative: explicit learner statements can be captured even in short conversations; older summarised messages can also contribute stable learning goals, preferences, prior knowledge, needs and projects. Credentials and several common sensitive disclosure categories are blocked by an explicit filter; the extractor is also instructed not to retain other sensitive disclosures.
- New conversations can retrieve the current chat summary, up to two relevant summaries from other conversations, and up to six relevant long-term learner memories. Specific requests exclude unrelated memories; broad planning requests can retrieve explicit goals, preferences and constraints without keyword overlap. Sensitive sentences are filtered from old/current summaries and sensitive saved memories are excluded at retrieval as well as write time. Retrieval uses bounded keyword/category/confidence ranking; semantic embeddings are not required for this first version.
- Added learner controls at `/dashboard/ai/memory` to inspect, correct, delete individual memories and clear long-term memories. The page explains that deleting a memory does not erase its source chat summary. Deleting a conversation removes its summary/job but leaves separately stored learner memories, which the learner can delete separately.
- The learner-facing product decision is behind-the-scenes continuity: learners ask Pheonix naturally and relevant prior summaries/memories are retrieved without asking them to locate earlier chats. The separate memory page lets learners inspect, correct and delete saved memories; it is not a transcript browser.
- Quiz instructions now apply to the unified Pheonix chat. The Markdown renderer normalises repeated ordered-list items and numbered Markdown headings into one continuous ordered list, keeps lettered answer options inside their parent question, and preserves a continuation start number.
- Added backend memory helper tests and frontend renderer regression tests for repeated numbering, 3- and 10-question lists, answer options, Markdown headings and continuation numbering. The frontend test is wired into the production-check workflow.
- Removed the second “Preparing your learning process” screen from the learner dashboard loading path; it now retains the skeleton loading state only.

### Migration and release status

**Live status checked 28 December 2026:** the three memory tables exist and their RLS/role privileges are correct, but migration version `20261228120000` is not recorded in the live migration ledger. Treat this as migration-history drift, not as an empty schema. Do not reapply the migration or run `db push` until the ledger discrepancy is reconciled. The memory and quiz-numbering code was deployed to the frontend and backend on 28 December 2026. The subsequent unified-chat UI and prompt changes are source-only until their own release checks and deployment approval.

A read-only comparison of the live migration ledger and active repository migration filenames on 28 December 2026 found:
- 85 versions in the live Supabase migration ledger;
- 82 active SQL migration files in the repository;
- 67 exact same-version source/ledger matches;
- 15 repository-only migration files, including `20261228120000_pheonix_conversational_memory.sql`;
- 18 live ledger versions without an exact same-version source file in the active repository.

No filename aliases have been assumed or declared without SQL equivalence evidence. The inventory test now records these groups explicitly. Do not run `supabase db push` or otherwise apply pending migrations until the 18 unmatched live versions and 15 repository-only candidates have been reconciled and the release sequence approved.

### Remaining verification

- Complete the latest CI run, including the Python suite, migration replay/rollback, frontend renderer regression tests and frontend production build. The renderer regression script now covers three-question quizzes, ten-question quizzes, nested A/B/C/D options, repeated numbered headings, continuation from question four and incremental streamed prefixes.
- Verify memory extraction/retrieval, retry idempotency, deletion semantics and cross-account isolation against a disposable database with the migration applied.
- Reconcile the live/repository migration-version drift before any production migration.
- Deploy only after the migration and code release sequence is reviewed and explicitly authorised.

## 14. Implementation log — unified Pheonix chat

### Implemented in source

- Replaced the learner AI dashboard's five selectable modes (tutor, coach, practice, project and summariser) with one Pheonix chat interface.
- Removed the learner-facing previous-conversation list and feature-specific conversation controls. Conversation persistence remains private and the latest tutor-keyed conversation can be restored behind the scenes.
- Kept the separate memory-management page and lesson-context hand-off.
- Routed all learner AI dashboard messages through the existing `tutor` feature key for compatibility with current permissions and quota configuration. This is not a visible mode.
- Updated the Pheonix system prompt so the same assistant can teach, explain, create practice exercises and quizzes, plan learning, summarise supplied material and guide projects in one conversation.
- Preserved sequential quiz numbering instructions, free-provider-only routing and the restriction against AI use during an active graded assessment.
- No database schema change is required for this UI/prompt consolidation.

### Release verification

- Frontend production build, backend tests and source/security checks must pass for the new commit.
- Do not deploy this change until those checks are green and deployment is explicitly authorised.
- The known Supabase migration-ledger discrepancy remains separate and must not be modified as part of this UI change.

## 15. Corrective work — leaked prompt text and private continuity

**Date:** 28 December 2026

### Root causes found

- The dashboard floating assistant built a prompt by concatenating behavioural instructions, learner profile/catalogue context and the actual learner message, then sent that entire string as the user message. This caused Pheonix to repeat internal prompt instructions in visible replies and saved transcripts.
- That floating assistant still used the legacy `coach` feature key, so it could receive a different Learning Coach persona from the main Pheonix chat.
- The production AI page at the previous release commit still contained the old mode selector, visible conversation list and transcript reopen controls. The current main-branch page had already been simplified, but that source change had not yet been deployed.
- The current main-branch AI page also restored the latest transcript into the visible chat on reload, which contradicted the decision that past conversations remain internal.

### Corrective implementation

- The floating assistant now sends only the learner's actual message as the user message. Learner profile/catalogue context is sent separately in a bounded optional context field and is explicitly treated as untrusted reference data by the backend.
- Both learner chat surfaces now use the same `tutor` feature key. The backend maps legacy learner feature requests to the same Pheonix identity, prompt and quiz formatting rules.
- The AI chat page starts with a clean chat surface and does not restore or display any previous transcript. The learner-facing memory-management page remains separate.
- For requests such as “What did we discuss before?”, backend memory retrieval now includes a small number of recent personal-chat excerpts as well as saved summaries. This supports short older conversations that did not meet the summarisation threshold.
- Prior excerpts are owner-scoped to the individual learner, exclude organisation conversations, exclude other learners' records, remove sensitive disclosures and strip the legacy client prompt wrapper before being supplied to Pheonix.
- The assistant prompt explicitly instructs Pheonix to use supplied continuity context and not falsely claim that each chat starts fresh when prior context is present.
- The learner navigation label is now **AI chat**.

### Verification required

- Backend tests must cover broad continuity requests, prior transcript retrieval, ownership and organisation isolation, sensitive-content filtering, and legacy prompt-wrapper cleanup.
- Frontend production build must pass with the structured context field and clean chat initialisation.
- Production must not be redeployed until the complete CI and security workflows pass.
- After deployment, verify the actual production AI page has no mode cards, no “Your conversations” list and no transcript reopening, and test “What did we discuss before?” against an account with prior personal chats.

## 16. Learner-facing catalogue, Practice Lab and skills corrections

**Date:** 28 December 2026

- Public Programme payloads must contain only published Courses. Do not expose linked draft-course totals, unpublished-course totals, pending counts, or copy that implies future Courses are planned.
- Programme cards and Programme detail pages must not display course totals. They display only the published Course entries returned by the public catalogue.
- Practice Lab displays only published challenges available to the learner's enrolments. When there are no challenges, show a concise empty state and do not display an unusable submission workspace.
- The current production database contains zero rows in `projects`, so the Practice Lab has no challenge content to display. This is a content-publication gap, not a failure of the learner query.
- The learner Skills list must include only skills demonstrated by a published Course final examination at or above that Course-to-skill mapping's minimum score. The global skills dictionary and course-completion badges must not populate the Skills list or create a "not started" row.
- Project evidence may remain recorded and verified in the evidence records, but it does not independently create a displayed skill until the learner has demonstrated that skill through the relevant Course final examination.
- Remove learner-facing mastery disclaimers and internal/product commentary from the bottom of the Skills page.

