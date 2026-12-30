# AI Course Production and Curriculum Architecture Audit

**Status:** Current-state architecture and implementation record  
**Reviewed:** 30 November 2026  
**Repository:** `Obikpe/Learnora-ME`, branch `main`  
**Applications:** Learnora ME (`frontend-v02/`), Learnora Teams (`frontend-team/`), FastAPI (`backend-python/`), Supabase (`supabase/`)


## Current implementation update — 30 November 2026

The AI Course Studio interface has now been implemented in source in the approved Learnora Teams application at `frontend-team/app/course-studio/page.tsx`. It is linked from the Teams workspace and course library, with server-side `content.generate` access checks. The learner-facing Learnora ME application remains a delivery and discovery surface; it does not own AI course generation.

The Teams workflow now covers:
- Course brief, target audience, level, prerequisites, outcomes, optional global track and a structured module/lesson outline.
- AI curriculum generation through the shared `content_generation` profile, saved as a private proposal.
- Staff editing of the curriculum and individual lesson production packages, including scripts, concise notes, practice activities, knowledge checks, scene plans and fact-check notes.
- Explicit staff acceptance when creating the private course draft.
- Render-job status, signed private video previews and a per-lesson media readiness checklist.
- Publication controls restricted to staff with `content.manage`; publication is blocked until required lesson videos have private playable URLs.

The backend also exposes a safe readiness check for the AI profile and R2 configuration. It returns only readiness booleans and provider/model identifiers; it never returns provider credentials.

**This is source-code implementation, not production readiness.** The live Pheonix database does not yet contain the Course Studio generation-job and lesson-package tables. Migrations `20261121012000` and `20261121170000` remain pending. The live `content_generation` profile is enabled for `openrouter/free`, but no project-level `OPENROUTER_API_KEY` entry was found in the active backend Vercel project's environment-variable list. The backend R2 configuration and the GitHub Actions renderer secrets are also not configured in the active project/workflow. The scheduled renderer workflow therefore skips processing. Do not generate production courses or invite staff to use the workflow until these prerequisites are resolved and verified.

The Teams UI and backend changes are committed to `main`; they have not been deployed. Verification on commit `7c50cbfe21f50a730de3b89bfb468ab2ed456869` passed: 415 backend tests, backend HTTP startup, actual Kokoro TTS/FFmpeg MP4 smoke test, additive migration/rollback rehearsal, learner website build, Teams website build, source-security checks and secret scanning. No live migration, storage bucket, secret, or production record has been changed.


## 1. Why this document exists

This document records the current-state code, media and production-pipeline audit, including the history of the first Course Studio prototype. The cross-product ownership decision is governed by [PRODUCT_DECISIONS.md](PRODUCT_DECISIONS.md): AI course/lesson production, production review, acceptance and publishing belong in Learnora Teams; normal Learnora ME is the learner-facing delivery website. Earlier wording that made Learnora ME the intended home of AI production is superseded. This document remains useful for technical implementation evidence, but its transitional Course Studio placement must not be read as the target product architecture.

The implementation must be based on the active application roots. The legacy `frontend/`, `backend-node/`, and `backend-python-v0/` are historical/legacy surfaces and must not be used as the implementation target without a separately documented migration decision.

## 2. System map confirmed in the repository

| System | Active location | Responsibility |
|---|---|---|
| Learnora ME | `frontend-v02/` | Public discovery, individual learner experience, creator workflows, customer organisation and cohort experience |
| Learnora Teams | `frontend-team/` | Separate internal workforce website for Learnora staff, platform administration and internal content operations |
| Shared API | `backend-python/` | FastAPI authentication, authorisation, business logic, course content, AI, media, progress and internal operations |
| Data and storage | `supabase/` plus active Pheonix project | PostgreSQL, migrations, RLS, database functions, private storage buckets and application records |
| Engineering documentation | `docs/` | Product specification, roadmap, engineering decisions, security, migration and learner journey records |

Learnora Teams is not the customer organisation portal. Customer organisation owners, managers, tutors and learners use the customer-facing Learnora ME product when those workflows are in scope. Learnora Teams is a distinct website and trust boundary. Its ownership of internal AI/content production is the approved target. The earlier decision to host the first Course Studio prototype inside Learnora ME was transitional and is not authority to keep production workflows in the learner-facing website.

## 3. Curriculum model — preserve the four levels

The canonical hierarchy is:

`Track → Course → Module → Lesson`

- **Track:** an ordered learning pathway that groups courses. The global public catalogue uses `learnora_learning_paths` and `learnora_learning_path_courses`. Cohort-specific tracks remain separately represented by `learnora_tracks` and `cohort_track_courses`.
- **Course:** a standalone learning product that can be discovered and enrolled in independently when its publication and access rules permit. A course may also be included in one or more tracks. For example, an Excel course can stand alone, while a broader Data Analytics course can also teach Excel in one of its own modules.
- **Module:** an ordered section inside one course.
- **Lesson:** the smallest learner-facing instructional unit inside a module. A lesson can combine a video, concise written reinforcement, resources, practice and assessment links.

A track is not a course, and a course is not a module. Do not flatten these levels, create a second global track model, or make course existence dependent on track membership. A course can exist outside a track.

Example catalogue direction (illustrative, not a seed instruction):
- Track: Data Analytics
  - Course: Data Analytics (with an Excel module as part of its own course curriculum, alongside SQL, analysis and visualisation modules)
  - Course: Excel Fundamentals (a separate standalone Excel course, which can also be included in this track)
  - Course: SQL Fundamentals
  - Course: Data Visualisation
- Track: Front-end Web Development
  - Course: Front-end Web Development (with HTML, CSS, JavaScript and responsive-interface modules)

The same course may be reusable in a track where curriculum and access rules allow it. Track order and required-course settings remain authoritative for track progression.

## 4. Existing course and lesson capabilities found

### 4.1 Curriculum management already exists

The active Teams content operations UI is in `frontend-team/components/ContentManager.tsx` and its content APIs are in `frontend-team/lib/content.ts`. It manages courses, ordered modules, ordered lessons, lesson type, duration, lesson content, media and resources. The AI-assisted authoring and review workflow is in `frontend-team/app/course-studio/page.tsx` and uses the dedicated internal Course Studio API. Backend routes are in `backend-python/routers/internal_content.py`, with course/module/lesson logic in `backend-python/routers/course_content.py`.

The existing Teams content workspace is therefore the foundation to extend, not a reason to invent a parallel course-management subsystem.

### 4.2 Lesson media and learner playback already exist

The current learner player is `frontend-v02/components/course/CourseWorkspace.tsx`. It loads the lesson workspace from `/progress/lessons/{lesson_id}/workspace`, receives lesson text, video metadata and resources, renders a native HTML video element for signed media, and supports YouTube and Vimeo embeds. It also renders lesson text through `RichContent`, provides learner-owned notes, and supports lesson progress, quizzes, assignments and projects.

The current player is not text-only and is already structurally capable of displaying video plus written lesson content. However, it has material limitations to address before treating it as ready for AI-produced courses:
- It selects only the first video (`media.videos?.[0]`) for display. Multiple videos attached to one lesson are not presented as a sequence or playlist.
- Playback is currently based on a signed URL or YouTube/Vimeo embed. A new video-rendering provider must integrate through stable media metadata and a secure playback resolver rather than hardcoded public file URLs.
- The learner's personal notes are separate from the authored lesson's short teaching notes. Keep those concepts separate.
- The existing learner progress tracker records lesson/video interaction in the player, but overall session-time accounting is not the same as verified video watch-time. Do not claim a learner watched the full video merely because the lesson is open.
- The current UI should be refined to make the intended lesson flow clear: video (when pedagogically appropriate), short authored note, practical activity/resources, then knowledge check.

### 4.3 Existing media storage is Supabase Storage today

The backend creates signed upload URLs for the private `learnora-course-media` and `learnora-resources` Supabase buckets used by existing manual media. New Course Studio courses store both AI-rendered and human-produced MP4s in a separate private Cloudflare R2 bucket, using temporary signed PUT uploads and signed playback URLs. The R2 bucket and credentials are not configured in production.

**Historical note from the initial audit:** R2 was initially only a candidate. The subsequent architecture decision uses private R2 for both AI-rendered and human-produced MP4s created through the new Course Studio workflow. Existing manual media remains in Supabase Storage. This is a source-code integration only; no live R2 bucket or credentials have been configured.

## 5. Existing AI architecture — extend, do not replace

The active shared gateway is `backend-python/services/ai_gateway.py`; profile resolution and operations are supported by `backend-python/services/ai_profiles.py`, `backend-python/routers/ai_profiles.py`, and AI routes. The gateway resolves a named profile to provider/model settings and has a fallback attempt structure. The current provider request implementation explicitly supports OpenRouter; other provider keys are not yet implemented in `_attempt`.

Course production must use this gateway for LLM tasks. Do not hardcode an LLM model inside course-generation features, and do not rebuild the gateway. The new course-production engine should be a feature/service layer above the gateway, with a dedicated profile key and independently configurable prompt/schema/version controls. The provider used for script/content generation must be independent of the video rendering and speech-generation components.

The gateway's current fallback mechanism is a single configured fallback model, not a general multi-provider orchestration engine. Documentation and UI must describe the actual supported provider behaviour, not overstate provider interchangeability.

## 6. Target AI Course Production workflow

The intended capability is for authorised Learnora Teams internal team members only. It is not automatically available to independent creators, tutors, customer organisations or organisation staff. The backend must enforce this boundary using the internal staff authentication and permission model. The Course Studio UI now lives in Learnora Teams at `frontend-team/app/course-studio/page.tsx`; the learner-facing Learnora ME application does not expose AI course generation. Hiding a button in the frontend is not authorisation.

Proposed workflow:
1. An authorised Learnora Teams staff member enters a course brief, target audience, prerequisites, level, learning outcomes and a structured outline.
2. AI reviews the outline, identifies missing prerequisites or sequencing problems, and proposes a course/module/lesson structure for staff confirmation.
3. AI generates each lesson package: teaching script, concise written reinforcement, examples, practice activity, knowledge check, references/source notes where required, and a media plan.
4. A video-production worker renders suitable lessons into a video using a chosen renderer, voice/narration engine and deterministic visual templates. Software lessons should use real screen capture or reproducible demonstrations; technical diagrams and equations should use deterministic rendering. Do not rely on generative video for exact code, equations, labels or instructional text.
5. Generated assets are attached to lesson media records using provider-neutral metadata and stable asset identifiers.
6. Course remains a draft while content and media are generated.
7. Staff review and approve curriculum, lesson content, video, resources and assessments.
8. Only an authorised publication action makes the course and its learner-visible content available in the catalogue/track.

The initial implementation now includes structured curriculum and lesson-package generation plus a separate asynchronous video-render pipeline. Video rendering remains independent of the LLM gateway, and text/practice lessons remain supported when video adds little value. The pipeline must not auto-publish output; staff review and explicit publication are mandatory.

## 7. Lesson pedagogy and content contract

Videos are the primary teaching medium where they improve learning, but not every lesson requires a video. Use concise lessons:
- Simple concept: typically 1–2 minutes.
- Concept with worked example: typically 2–3 minutes.
- More involved explanation or demonstration: typically 3–5 minutes.
- Five minutes is a ceiling guideline, not a target. Split a longer topic into multiple lessons.

AI must produce a full teaching script with clear explanations, examples and demonstrations. The script is not the short written note. The authored note is a brief reinforcement item: definition, key terms, short comparison, formula, checklist or takeaways. Avoid long essay-style lesson notes when a video is the main teaching medium.

A lesson package should support:
- instructional objective and prerequisites;
- lesson format (narrated visual, practical demonstration, text/practice-first, or mixed);
- teaching script and estimated duration;
- video asset(s), captions/transcript and thumbnail where applicable;
- concise written reinforcement;
- examples and practical activity/instructions;
- knowledge-check items or links to existing quiz/assignment mechanisms;
- resources and source/reference metadata;
- review status, version and generation provenance.

Use the existing `learnora_lessons` and `course_modules` relationships and existing quiz/assignment structures where possible. Do not introduce duplicate quiz, assessment or lesson tables without a schema-level reason.

## 8. Video-production architecture

Keep three concerns separate:
1. **LLM content generation:** outline interpretation, curriculum sequencing, scripts, notes, activities, assessment drafts, storyboards and structured production instructions. This calls the existing AI gateway.
2. **Media production:** deterministic visual composition, screen recordings, narration/TTS, captions, audio mixing, rendering and encoding. This is an asynchronous worker pipeline and must not be coupled to the LLM provider.
3. **Media delivery:** storage, access checks, signed playback URLs, CDN/cache policy and browser playback. This is separate from generation and must reuse the existing course access boundary.

The initial renderer now uses Kokoro ONNX for narration, Pillow-based deterministic scenes, and FFmpeg for MP4 assembly/captions. HTML/CSS/SVG templates, real screen recordings and Manim Community remain options for richer specialised lessons. Rendering still consumes compute; open source does not mean zero operating cost.

The initial implementation must not assume the current Vercel request process can run long renders. Use a job/worker model and persist state such as queued, generating, rendering, validating, ready and failed. Record retry count, timestamps, output metadata and safe error details. Never store expiring signed URLs as durable asset identity.

## 9. Media identity and storage decision

The existing lesson media tables are the current integration point. Before adding a new `media_assets` table, inspect the actual live schema and current table constraints to determine whether `lesson_videos` can safely represent generated renditions and asset versions. Prefer additive extension/reuse over parallel media registries.

A durable media reference should identify the provider, bucket/container, object key, MIME type, byte size, duration, checksum, visibility, status and version/rendition. Lesson-to-media relationship must be stable and unique. Signed URLs are generated at playback time after backend course-access validation and must not be persisted as the canonical media location.

For new Course Studio courses, both AI-rendered and human-produced MP4s use private Cloudflare R2. Existing older human-uploaded lesson videos and resources remain in Supabase Storage; no legacy media objects are migrated. R2 credentials and bucket setup remain release prerequisites.

## 10. Course catalogue and initial content direction

The first three pilot course briefs and their outline structures are maintained in `docs/INITIAL_PILOT_COURSE_PRODUCTION_BRIEFS.md`. They are planning documents, not live course records. The Data Analytics course is the first production priority; Excel Fundamentals is a separate course and may also be linked to the Data Analytics track; Front-end Web Development belongs to its own track.

The platform must support both standalone courses and courses grouped into tracks. Examples of future catalogue breadth include a standalone Excel course, a broader Data Analytics course that includes Excel in its own curriculum, and a Front-end Web Development course/track. Avoid making the whole catalogue a single monolithic Data Analytics course.

The existing published "Introduction to Data Analytics" test course was seeded as a mock/test introduction. It must be replaced by the real AI-produced course once the generation workflow can create, review and publish its replacement. Do not delete it prematurely: first confirm its current production record, track links, enrolments, learner progress and references. If it has no learner history, archive/delete only through an approved, verified data operation; if learners have progress, preserve history and replace it without destructive deletion. Remove mock/test labelling and test content only after the replacement is ready and the access/track links are reconciled.

## 11. Security, quality and release requirements

- Course authoring/generation endpoints are internal-staff-only and require an explicit permission such as a dedicated course-production capability; existing generic course-view permissions are insufficient.
- Individual creators and customer organisations must be denied server-side, including direct API requests.
- Generated content is untrusted draft output. Validate structure, length, lesson count, quiz payloads, URLs and media metadata before persistence.
- Do not auto-publish AI output. Human review and explicit publication are mandatory.
- Keep provider secrets server-side; never expose service-role or video-provider credentials in either frontend.
- Keep AI usage accounting/quota and generation job accounting separate enough to prevent retries from duplicating charges or content.
- Add audit events for who initiated, edited, approved and published each generated course.
- Protect media playback using the same course/lesson access checks as text content. A signed URL must not become a public bypass.
- Test cross-role denial (internal staff allowed only with permission; creator/org/learner denied generation), course access, draft invisibility, publication readiness, video playback, missing media, failed generation and retry/idempotency.
- Do not apply production migrations, alter live records, change storage provider or deploy without the appropriate separate approval and release verification.

## 12. Initial audit findings and known gaps

| Area | Confirmed current state | Gap / next action |
|---|---|---|
| Product separation | Two active websites: ME and Teams; AI Course Studio UI is now in Teams | Complete production prerequisites and release verification before staff use |
| Curriculum | Global track → ordered courses → modules → lessons exists | Preserve semantics; make standalone course creation first-class in authoring flow |
| AI gateway | The existing `services/ai_gateway.py` and `content_generation` profile are used by Course Studio | Keep the existing provider/model abstraction; do not replace the gateway or hardcode a model in course production |
| Teams content operations | Manual content management and a dedicated AI Course Studio workflow exist in Teams | Complete end-to-end verification after production schema and provider/storage configuration are ready |
| Lesson player | The individual learner workspace supports signed native video, YouTube/Vimeo embeds, concise lesson content, resources and private learner notes. The cohort lesson endpoint and page now also return and play authorised ready videos. | The current product uses one primary video per lesson. Multiple-asset galleries and per-video progress are not required for the first course pilot. |
| Video storage | Private Supabase buckets and signed upload/playback flows exist; new Course Studio AI and human MP4s target private R2 | Configure and verify R2 for all newly produced course videos; retain legacy Supabase media |
| Video production | An asynchronous render queue, service-role claim/complete/recovery RPCs, Kokoro ONNX/FFmpeg worker and scheduled GitHub Actions workflow exist in source. The scheduled workflow skips processing because required secrets are not configured. | Configure backend R2 and worker secrets, pass the latest full CI run, then perform an approved end-to-end test. |
| Course review | Staff can edit curriculum and lesson packages, accept packages into a private draft, review signed videos and publish with the separate content.manage permission | Complete live schema/configuration setup and verify the full review-to-publication flow |
| Mock course | A published Introduction to Data Analytics seed is documented | Verify current live state and learner history before archive/replace |
| Brand | The current landing page passes `hideBrand={false}` and `PublicNav` renders the Learnora ME `Logo`; the signed-in dashboard navigation also renders the Learnora ME wordmark. | The reported missing brand is not present in current `main` source; no unnecessary logo rewrite is required. |

## 13. Audit boundaries and outstanding verification

This audit inspected the root system map, the active product and roadmap documentation, canonical learner journey and account/organisation architecture, current learner player, Teams content management components, active course/media/AI routes and gateway, and migration/storage evidence. It is a targeted architecture audit of the relevant active paths, not a claim that every file among the repository's 4,700+ tracked paths has been line-by-line reviewed.

Still required before schema or production-media implementation:
- Read the current live `lesson_videos`, `lesson_resources`, `learnora_lessons`, `course_modules`, `learnora_courses`, track/link and permission table definitions from the active Pheonix project.
- Reconcile the exact production migration ledger before adding a migration; the repository documents timestamp/version mismatches and a pending migration. Do not run `supabase db push` until reconciled.
- Verify current Vercel project/environment routing and whether the active deployment uses the current main commit; repository code alone does not prove deployment state.
- Verify current test-course enrolments and progress before changing seeded data.
- Verify current video file-size limits, storage quota and actual bucket policies before choosing a rendering/upload format.



## 14. Historical transitional Course Studio placement and internal staff authentication boundary

The two active websites proxy API requests to the same FastAPI backend, but they do not use the same browser session identity:
- Learnora ME's normal learner/admin application session uses the public authentication cookie/session flow.
- Internal staff authentication uses the domain-separated staff JWT and the separate `learnora_team_token` HttpOnly cookie through `/api/internal/auth/login`, `/api/internal/auth/me` and `/api/internal/auth/logout`.

The ME admin dashboard's `account_type === "admin"` check is not a substitute for internal staff authorisation. A normal learner, creator, organisation owner, or public-site administrator must not gain course-production access merely by reaching a hidden route or possessing an ME session.

**Historical implementation decision — superseded by PD-003:** the first Course Studio prototype was placed inside Learnora ME while the separate Teams website build was deferred. The steps below explain that transitional code and its authentication boundary; they are not the target product placement. The eventual Teams workspace must reuse the secured backend production APIs rather than create a second generation engine.
1. Add a dedicated Learnora ME route for internal staff sign-in and Course Studio.
2. Authenticate that route against the existing internal staff endpoints and the separate staff cookie.
3. Require the existing internal `content.manage` permission on every course-generation endpoint (and consider a narrower `content.generate` permission when the permission catalogue/migration ledger is safely reconciled).
4. Do not accept the learner cookie or client-supplied role as proof of staff authority.
5. Keep all generation logic in the shared backend. The later Learnora Teams website should reuse these APIs rather than create a second generation engine.

The current `frontend-team/` remains a separate internal application with its own login and content operations. The transitional ME Course Studio must not be mistaken for the final location of production workflows. Any future transition into Teams requires a documented dependency, permission, media and data-ownership plan before code is moved.


## 15. Live Pheonix database verification — 21 November 2026

**Historical audit snapshot:** the migration filename mismatch described in this section was resolved in section 17. The current repository has the 56 applied migration sources aligned, plus the single pending Course Studio migration described in section 18.

The active Supabase project was checked read-only:
- Project: **Pheonix**, reference `gihfupzvdpyrmynqgukz`, status `ACTIVE_HEALTHY`, PostgreSQL 17.11, region `eu-west-3`.
- The live migration ledger contains **56** versions.
- The repository contains **57** SQL files under `supabase/migrations/`.
- There are **12 live migration versions without a same-version repository source file**, including the live `20261118214152_public_course_catalogue_rpc` while the repository has `20261118141100_public_course_catalogue_rpc.sql`.
- There are **13 repository-only migration filenames**: 12 are stale timestamp versions corresponding to live migrations, and `20261026153000_revoke_browser_privileges_and_defaults.sql` remains an unapplied candidate. The repository and live ledger are not version-aligned.
- **Do not run `supabase db push` or apply a new production migration until this discrepancy is reconciled.** The live migration ledger is the authority for applied versions; a semantically similar SQL file with a different timestamp is not a matching migration source.

### Live curriculum and media schema

The live schema confirms:
- `learnora_courses` has global/organisation/creator ownership, publication status, descriptions, `settings jsonb` and estimated hours.
- `learnora_learning_paths` and `learnora_learning_path_courses` are the global track and ordered course-link tables.
- `course_modules` and `learnora_lessons` already represent ordered modules and lessons. `learnora_lessons.content` is plain text/Markdown; there are no dedicated columns for a private production script, storyboard or AI-generation provenance.
- `lesson_videos` supports multiple rows per lesson, provider values including Supabase, Cloudflare, Mux, Bunny, Vimeo and YouTube, storage path/external ID, duration, size, MIME type, privacy, processing status and transcript text.
- `lesson_resources` stores resource metadata and storage/external references.
- The current database has no lesson-video records for the test Introduction to Data Analytics lesson.

At the time of the initial audit, the live schema supported learner-facing lesson text, video metadata, resources and playback but did not provide a durable AI production workspace. The pending Course Studio migration now adds private generation jobs, versioned lesson production packages and video-render jobs. This migration remains unapplied to live Pheonix; the earlier statement describes the pre-migration live schema, not the current repository source.

### Live AI profile and permission findings

- The live `content_generation` AI profile exists, is enabled, and is configured as `openrouter/free` with a stored default maximum of 2,000 output tokens.
- The active gateway can override output tokens per call, but the model/provider's actual response limits and output validity still need runtime verification.
- The internal permission `content.manage` exists. In the live staff-role permission mapping it is currently assigned only to `super_admin`.
- The pending Course Studio migration adds the dedicated `content.generate` permission for the `learning_curriculum` staff role. Generation endpoints require `content.generate`; final course and track publication still requires `content.manage`, which remains restricted to super-admin staff. Do not bypass the permission system with a hardcoded role check.
- The current generation endpoints use the existing `content_generation` profile and require internal staff permissions. The persistent Course Studio flow now creates private job/package records and an unpublished course draft after explicit staff approval; it does not publish course records.

### Test course — preserve history when replacing

A read-only live query confirmed that the test course is not an empty disposable record:
- Course: **Introduction to Data Analytics**, published and Learnora-owned (`introduction-to-data-analytics`, record ID `e89cdf59-f4ad-4453-ab14-73e372fbce7e`).
- It is linked to the published **Data Analytics** track.
- It currently has one published module and one published article lesson, **What Is Data Analytics?**
- The lesson is marked as 35 minutes and contains 10,655 characters of written content.
- It has **2 enrolments and 2 lesson-progress records**, and no attached videos.

Do not hard-delete this course or its lesson. When the real AI-produced course is ready, retire the test version from new discovery while preserving those enrolments and progress records. The existing track curriculum may be frozen by its enrolment history, so the replacement may require a successor track/version and a reviewed transition plan rather than editing the current track in place. Verify the current learner access and track-lock behaviour before any retirement operation.



## 16. First implementation slice — 21 November 2026

The following initial code has now been added to `main`:
- `backend-python/routers/internal_course_studio.py` provides backend-protected access, curriculum proposal generation and lesson-package generation. It uses the existing `content_generation` profile through `services/ai_gateway.py`, validates the returned JSON against Pydantic contracts, constrains lesson durations to 1–5 minutes, and records staff generation events in `audit_logs`.
- `backend-python/main.py` registers the new router.
- `frontend-v02/app/team-studio/login/page.tsx` and `frontend-v02/app/team-studio/page.tsx` add a staff-only Course Studio route inside the Learnora ME website. It uses the existing separate internal staff authentication cookie and checks permission with the backend. It does not trust the ordinary learner/admin session.
- The initial UI supports a course brief and a structured plain-text module/lesson outline, curriculum preview, and per-lesson generation of a full teaching script, concise learner note, practice activity, knowledge checks and deterministic video storyboard.
- `frontend-v02/components/course/CourseWorkspace.tsx` has been updated to label authored lesson text as “Lesson notes and key ideas”, while learner-owned “My lesson notes” remain a separate feature. The player continues to use one primary video per lesson; this matches the planned AI lesson package, which produces one main teaching video per lesson. Multiple video renditions/assets remain a future player enhancement because the current progress schema tracks lesson-level rather than per-video watch state.

**Historical implementation note:** the original first slice produced reviewable proposals only. That limitation was superseded by the persistent draft workflow and atomic draft/publication RPCs documented in sections 18–19. The migration and application code remain source-only until an explicitly approved release; no production deployment has occurred.

The pending Course Studio migration grants `content.generate` to the `learning_curriculum` role while retaining `content.manage` for `super_admin`. Generation and publication remain separate backend permission checks. This mapping is source-only until the migration is explicitly approved and applied; do not broaden access by hardcoding role names in the endpoint.

### Corrected test-course retirement evidence

A further read-only query found that the existing Data Analytics track has **zero track-level enrolments** (the track curriculum is not locked by the current track-enrolment lock), one course link, and two linked course enrolments. Both course enrolments are completed self-enrolments, and the single lesson has two progress records. The mock course has no videos.

This corrects the earlier tentative statement that the track might be locked: it is not locked by track-level enrolments. The existing Course Studio publication RPC appends the new course to the selected track; it does not remove the old course link. The safe replacement sequence is therefore: publish and verify the real Data Analytics course; temporarily unpublish the existing Data Analytics track; remove the old test-course link through the internal track-management route (which rejects edits while the track is published); archive the old test course through the existing archive endpoint; then republish the track with the real course as its active course. The public track catalogue only includes published courses, so the archived test course will no longer appear to new learners. Do not hard-delete it. Preserve its two completed enrolments, lesson progress and two certificate records, and verify archived-course review and certificate verification before retiring it from new discovery.


The Learnora ME public footer includes a **Staff access** entry pointing to `/team-studio/login`. The Course Studio remains a staff-only route inside the Learnora ME website; every generation endpoint still requires the separate internal staff session and backend permission.


A further read-only dependency check found **2 issued certificates** for the test course, alongside its 2 completed self-enrolments and 2 lesson-progress records. It has no course purchases, quizzes, assignments or projects. This makes hard deletion especially inappropriate: both certificates and the completion history must remain verifiable. The planned retirement operation must preserve certificate rows and their course reference; archive the old course only after confirming the certificate verification/download path still works for archived courses.


## 17. Migration gate update — 21 November 2026

The active migration filename mismatch has been resolved in the repository: all 56 live Pheonix migration versions now have exactly matching source filenames in `supabase/migrations/`, with no extra active migration. The previously pending browser-privilege/default-ACL migration is preserved outside the active chain at `supabase/pending_migrations/`. A new production-draft schema migration can now be prepared and CI-rehearsed without inheriting the old timestamp mismatch. This repository reconciliation did not apply any migration to the live database.


## 18. Persistent draft workflow — implementation source added, release pending, 21 November 2026

The first proposal-only prototype has been extended into a persistent draft workflow in source code:

- New migration source: `supabase/migrations/20261121012000_ai_course_production_drafts.sql` (not applied to live Pheonix).
- `learnora_course_generation_jobs` stores the brief, generated curriculum, creator, provider/model metadata, approval state, optional target track and resulting course ID.
- `learnora_lesson_production_packages` stores versioned private teaching scripts, concise notes, practice activities, knowledge checks, visual storyboards and fact-check notes. Regeneration creates a new version; course creation requires the latest version for every lesson to be approved.
- New internal permission `content.generate` is assigned by the migration to `learning_curriculum` and `super_admin` for curriculum and lesson generation. Final course/track publication and global track creation still require the stronger existing `content.manage` permission.
- `create_course_from_generation_job(uuid)` is a service-role-only, security-definer RPC with an empty search path. It creates the course, modules and lessons in **draft** state in one transaction. It stores the optional target track on the job/course metadata but does not link the course yet. It copies only the concise note and practice activity into learner-facing lesson content; the full teaching script and storyboard remain private in the production package. It also creates generated knowledge checks as unpublished quizzes and questions.
- The Course Studio lists global Learnora ME tracks, allows `content.manage` staff to create a draft track when needed, saves an optional target-track choice, restores saved jobs after refresh, supports sequential lesson-package generation, and requires an explicit staff action before creating the unpublished course draft. The selected track is linked only by the final publication RPC, after it rechecks that the track is not locked by active/completed track enrolments. A blank track selection creates a standalone course.
- A database assertion script tests the private grants/RLS, draft hierarchy, private-script separation, quiz creation and idempotent course creation. The migration rehearsal also tests rollback.

**Release gate:** the full CI checkpoint on commit `e776c2613f` passed the real-render smoke test, migration/rollback rehearsal, backend suite and both frontend builds. Subsequent prompt/schema-alignment, learner media, worker retry/idempotency and unique-index changes are being rechecked in the current full run. The migration has not been applied to live Pheonix, and nothing has been deployed. Until the migration is applied through an approved release, the new persistence endpoints cannot work against production. The render-queue schema, Kokoro/FFmpeg worker source, scheduled GitHub Actions workflow, and private R2 signed-playback code have now been added. They are not live until CI passes, the migration is applied, R2 is configured, required secrets are added, and the backend/frontend are deployed. The Course Studio can create structured drafts in source; finished videos are not yet available in production.


### Follow-on migration state after Course Studio schema was added

The exact 56-to-56 filename reconciliation above was completed before the Course Studio migration was authored. The repository now intentionally contains **57 files** in `supabase/migrations/`: the 56 applied live versions with matching filenames, plus the new, unapplied `20261121012000_ai_course_production_drafts.sql`. The live Pheonix ledger remains at 56 applied versions. This single repository-only version is the expected pending Course Studio migration, not a filename mismatch. The separate unapproved browser-privilege migration remains in `supabase/pending_migrations/`.


## 19. Video rendering and private playback — source added, configuration pending

- The Course Studio migration also creates `learnora_video_render_jobs`, a private asynchronous queue linked to each approved production package, generation job and lesson. Course-draft creation queues a render job only for AI-source video lessons with a scene plan. Human-source video lessons are uploaded directly to private R2 through a short-lived signed PUT URL; text/practice lessons do not receive render jobs.
- Service-role-only RPCs claim jobs with `FOR UPDATE SKIP LOCKED`, complete uploads, recover stale worker leases, and publish a reviewed course atomically. The publication RPC checks lesson packages, completed video jobs, ready video assets and valid knowledge checks before changing quiz, lesson, module and course status to published. Failed or unfinished video jobs block publication.
- The existing `lesson_videos` table already accepts the `cloudflare` provider and stores the object key and media metadata. The bucket name is read from the backend environment (`R2_BUCKET_NAME`) once that environment is configured; the current table does not contain a `storage_bucket` column. No duplicate media table is required.
- The backend now generates one-hour R2 GET presigned URLs after normal learner course-access checks. The lesson workspace filters to ready videos and uses cross-origin playback. Signed URLs are never persisted in Supabase. Human-produced MP4s are uploaded to the same private R2 bucket as AI-rendered videos and use the same learner playback/access checks. Course Studio also has a staff-only preview endpoint so reviewers can watch completed videos before publication; final publication verifies the private R2 objects and confirms that every required R2 video can be signed for playback.
- A GitHub Actions worker now polls every five minutes. It uses the quantized Kokoro ONNX model for English narration, deterministic Pillow slide/diagram/table/code/guided-step scenes, FFmpeg for MP4 encoding and captions, and the S3-compatible R2 API for private upload. It does not call a paid video-generation API.
- The Learnora ME repository is public, so standard GitHub-hosted runners are currently a practical no-extra-runner-cost pilot option. The workflow safely skips until its required Supabase and R2 secrets are configured.
- The worker reuses an existing `lesson_videos` record for the same lesson and R2 object key on retry. The pending migration adds a partial unique index on `(lesson_id, storage_path)` for Cloudflare assets so an interrupted upload cannot create duplicate media metadata.
- This first renderer produces narrated visual lessons, not cinematic footage or actual recordings of Excel/desktop software. Accurate software-specific demonstrations will need dedicated renderers or verified screen recordings.

**External setup still required:** create a private R2 bucket, apply the CORS policy in `docs/R2_VIDEO_BUCKET_SETUP.md`, add the R2 variables to Vercel, and add the Supabase/R2 secrets to GitHub Actions. The migration and code are not deployed, and no live R2 bucket or production secrets have been created by this work.

### Verified implementation corrections — 21 November 2026

- The learner player already supports a native video player, YouTube/Vimeo embeds, authored lesson content and learner-owned notes. The AI workflow places the short authored note below the primary video. The current AI renderer produces one primary video per video lesson; the player currently selects the first ready video if more than one is attached.
- The publication RPC links a course to the selected global track using `learnora_learning_path_courses`, assigning the next `order_index`. Track linking is deferred until publication so an unpublished draft cannot mutate a learner's active track curriculum. The RPC rechecks track enrolment locks before inserting the link. Without a selected track, the course remains standalone.
- The renderer worker uses the dedicated GitHub Actions R2 worker credentials (`R2_WORKER_ACCESS_KEY_ID`, `R2_WORKER_SECRET_ACCESS_KEY`). The Learnora ME backend uses its separate bucket-scoped R2 read/write credentials (`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`) to sign learner GET playback, staff PUT uploads and verify stored objects.
- The `lesson_videos` row stores `provider='cloudflare'` and `storage_path`; the bucket name is read from backend configuration because the active table has no `storage_bucket` column.
- Course Studio now supports sequential generation of all missing lesson packages, stopping on the first failed generation so the staff member can correct/retry without triggering repeated failed requests. A separate final Publish action is restricted to staff with the existing `content.manage` permission; generation-only staff cannot publish. A draft track can be published after the course is published and the existing track validation confirms all linked courses and assessments are ready.

**Still unverified:** no live R2 bucket or credentials have been configured, no production migration has been applied, no deployment has occurred, and the complete rendering/playback workflow has not yet passed an end-to-end run. A prior CI checkpoint passed the self-contained Kokoro/FFmpeg smoke test, proving that the model downloads, narration synthesis, caption generation and MP4 rendering work without production credentials. The latest renderer changes are awaiting a repeat run. R2 upload and learner playback remain unverified until the private bucket and credentials are configured.

### Additional permission and publication safeguards — 21 November 2026

- Curriculum proposal generation and lesson-package generation both require the dedicated `content.generate` permission. This permission is assigned to `learning_curriculum` and `super_admin` by the pending migration. The broader `content.manage` permission is still required to create/publish global tracks and to perform final course publication.
- The generic content-management course PATCH route refuses to publish a course marked `ai_generated` unless its generation job has already been marked `published` by the Course Studio publication RPC. This prevents the older Teams content editor from bypassing video, assessment and track-lock checks.
- Course Studio hides archived tracks from selection. Track linking is deferred to publication and the publication RPC checks both the selected track and any other linked track for active/completed track enrolments before changing its curriculum.
- Every generated lesson package now requires 2–4 multiple-choice knowledge-check questions. This ensures that earlier modules can meet the existing course/track unlock-assessment requirement without leaving a generated course permanently unpublishable.


- Staff can preview rendered lesson videos in Course Studio after the render jobs complete. The preview endpoint uses the same private-media signer but requires the internal `content.generate` permission; learners still use the normal course-access-checked lesson endpoint.
- The final publish endpoint checks that the backend has R2 read credentials and performs a `HEAD` request for every rendered video object before invoking the atomic publication RPC. This prevents a course from being published with ready media records that the learner website cannot read.

### Human-produced video support

- The Course Studio lesson card lets authorised staff choose `AI-produced video` or `Human-produced video` for every video lesson. Text/practice lessons do not show a video-source selector.
- A human-source package still generates the presenter-ready teaching script, concise note, practice activity and knowledge checks, but it does not create a storyboard or AI render job. The lesson remains unpublished until a private human-produced video is uploaded.
- After the draft course exists, Course Studio exposes a per-lesson upload control for staff with `content.video`. It uses a short-lived R2 signed PUT URL, verifies the uploaded object, and then creates the `lesson_videos` metadata row.
- The separate Learnora Teams content workspace now exposes the same R2 upload and verification flow for AI-generated course lessons. Its backend bridge resolves the lesson’s owning generation job from the course settings and delegates to the existing Course Studio upload/finalisation handlers, which enforce the `human` video source and draft-course state. The Teams UI limits these uploads to MP4 files of up to five minutes and shows upload progress. Older non-AI courses continue using the existing private Supabase `learnora-course-media` upload path; no legacy media is migrated.
- The learner workspace uses signed R2 playback for both AI-rendered and human-produced videos. Existing older Supabase-hosted videos continue to use the legacy signed Supabase playback path.
- The publication RPC requires a ready private R2 video for human-source lessons; AI-source lessons require a completed render job and a ready private Cloudflare R2 video. A missing human video blocks publication.
- Human video upload tickets and finalisation now require a measured browser MP4 duration from 1–300 seconds; the learner publication RPC also rejects a ready video without a duration in that range. The staff UI reads the local MP4 metadata before uploading, so lessons remain within the five-minute limit.

## 20. Cohort learner video playback — 21 November 2026

The standard individual learner workspace already played signed private videos, but the separate cohort lesson page previously rendered only lesson text. This mattered for learners accessing a global course through an assigned cohort.

The cohort lesson API now:
- Performs the existing active cohort membership, course assignment, lesson assignment, published lesson and course/module ownership checks before retrieving media.
- Returns only ready lesson-video records and attaches short-lived signed playback URLs through the shared media signer. It supports private Supabase and Cloudflare R2 media, plus external video records already supported by the player.
- Does not expose render jobs, private teaching scripts, staff-only production packages or unpublished media.

The cohort lesson page now:
- Displays the primary lesson video before the concise lesson notes.
- Supports signed MP4 playback and existing YouTube/Vimeo embed types.
- Saves video position and percentage to the existing cohort lesson-progress record periodically, on pause and at completion, and resumes from the saved position when available.
- Keeps the lesson's course content and learner progress controls separate.

The standard individual learner player now also resumes native MP4 playback from the existing `last_position_seconds` value when the video metadata loads. No new progress table or column was added.

A regression test covers the authorised cohort lesson response and signed video URL. Both the Cohort Learning Access Tests workflow and the full Learnora production checks passed on commit `e776c2613f` (21 November 2026). The production checks included backend compilation and tests, the Kokoro/FFmpeg MP4 smoke test, Course Studio migration/rollback rehearsal, and both Learnora ME and Teams frontend builds. Later prompt, player and worker idempotency corrections are in `main` and are awaiting the next full CI result. A read-only inspection of the active Pheonix storage catalogue confirmed that the current legacy video signer defaults to the private `learnora-course-media` bucket and the resource signer uses private `learnora-resources`; the separate private `learnora-videos` bucket also exists but is empty. All three buckets currently contain zero objects, `lesson_videos` has zero rows and no `storage_bucket` column, and the test course has no attached video. The shared signer now chooses the correct default bucket for videos versus resources while Cloudflare assets use the configured R2 bucket. A focused unit test covers both Supabase bucket selections. No storage buckets or records were changed. No deployment or live migration was performed.

## 21. Editable curriculum proposals — source added, migration pending, 21 November 2026

The Course Studio curriculum proposal is now editable before lesson-package generation:

- Staff can revise the course title, catalogue and full descriptions, learning outcomes, prerequisites, module titles/descriptions, and individual lesson titles, descriptions, learning objectives, formats and estimated durations.
- The PUT endpoint at /api/internal/course-studio/jobs/{job_id}/curriculum uses the existing internal staff session and content.generate permission. The backend validates the full proposal against the same Pydantic curriculum contract used by AI output and enforces the 60-lesson production ceiling.
- The revision is persisted through the service-role-only update_learnora_course_generation_curriculum(uuid,jsonb) RPC. It locks the job, rejects already materialised courses, validates module/lesson bounds, updates the course title/slug and saved curriculum, and resets the job to an unapproved draft.
- Existing lesson-production package versions are retained for audit but marked archived in the same database transaction. This prevents an edited lesson position from accidentally reusing teaching scripts, storyboards or assessments generated for an earlier curriculum.
- Course Studio excludes archived packages when restoring a saved job, clears its in-memory package state after a successful save, and blocks lesson generation or course creation while curriculum edits remain unsaved. The revised brief and outline are restored from the saved curriculum after refresh.
- The new additive migration is supabase/migrations/20261121170000_course_studio_curriculum_revision.sql, with a matching rollback. CI migration rehearsal applies it after the original Course Studio schema migration and checks that the revision RPC exists and rolls back cleanly.

**Release boundary:** both Course Studio migrations remain unapplied to live Pheonix. The source change is not deployed. The full CI run for the current revision is pending; do not treat the feature as verified until the backend tests, migration/rollback rehearsal and both frontend builds pass.
