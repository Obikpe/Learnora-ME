# PD-016 backend and database reconciliation report

**Date:** 14 December 2026  
**Repository:** `Obikpe/Learnora-ME`, branch `main`  
**Scope:** Individual learner global catalogue tracks, career-path recommendations, course enrolment, learner plans and certificates.  
**Status:** Repository inspection and read-only live database reconciliation completed on 14 December 2026. Product decisions PD-017 and PD-018 are documented. No application code or live database was changed.

## Executive result

The current backend is not yet fully compliant with PD-016. The database model already has a useful separation between global catalogue paths and cohort tracks, and independent course enrolment/certification already exist. However, individual global-track enrolment, track-wide progress/completion, track-authoritative learning plans, and curriculum-locking logic still implement the old programme model.

Do not run a destructive migration or change cohort-track tables. The safe target is to retire global-track enrolment and completion semantics while preserving the underlying course enrolments and all cohort track structures.

## 1. Verified repository data model

### Global catalogue tracks

The repository's global track APIs use:

- `learnora_learning_paths` for global, personal and organisation learning paths.
- A global catalogue track is selected by `owner_user_id IS NULL AND organisation_id IS NULL`.
- `learnora_learning_path_courses` links a path to courses through `path_id` and `course_id`, with `order_index` and the legacy `required` flag.
- `backend-python/routers/internal_tracks.py` is the platform staff API for these global records.

This structure can continue to represent catalogue groupers. The path-course relation remains useful for grouping and display order. The `required` flag must no longer imply mandatory completion, enrolment, access or certification for an individual learner. It should be retired from the global catalogue UI/API after frontend compatibility is addressed.

### Cohort operational tracks

Cohort tracks use a different set of tables:

- `learnora_tracks`
- `cohort_track_options`
- `cohort_track_courses`
- `cohort_members.track_id`
- `cohort_track_tutor_assignments`

Repository migrations establish cohort-scoped membership, track/course availability and tutor assignment rules. These structures are operational access and assignment boundaries. They are not the global public catalogue grouping model.

**Preserve these cohort tables, foreign keys, triggers, assignments and permission checks.** PD-016 must not rename, merge, flatten or repurpose them.

### Course enrolments and certificates

- `learnora_enrolments` stores course enrolments by `user_id` and `course_id`, with nullable `organisation_id` and `cohort_id` distinguishing personal from managed enrolments.
- `courses.py` already exposes independent course self-enrolment at `POST /api/courses/{course_id}/enrol` (router prefix applies).
- `credentials.py` issues certificates against `user_id` + `course_id`, after course completion is verified.
- Course progress and lesson access are checked against a course enrolment, not a track membership.

These are aligned with PD-016 and should remain the source of truth.

## 2. Confirmed conflicting backend behaviour

| Component | Current source behaviour | Required reconciliation |
|---|---|---|
| `courses.py` | `POST /tracks/{track_id}/enrol` bulk-enrols the learner into every eligible course in a published global track, using `source_type = track_enrolment:<id>`. | Deprecate/disable this individual track-enrolment endpoint. Keep the resulting course enrolment rows and their progress. |
| `progress.py` | `GET /tracks/{track_id}` calculates enrolled/completed/progress state from required linked courses and track-enrolment source tags. | Remove track enrolment/completion as a learner state. Replace with a public catalogue grouping response that lists courses and each course's independent enrolment/progress state, or retire this learner endpoint after checking callers. |
| `internal_tracks.py` | Track payload exposes `curriculum_locked`; editing is blocked if active/completed course enrolments carry a matching track-enrolment source tag. Publishing requires a required course. | Remove learner-enrolment-driven curriculum locking. Course grouping changes must not rewrite course enrolments or progress. Keep publication validation limited to catalogue integrity (for example, valid global published-course links). |
| `learning_plans.py` | Treats a global track as the authoritative ordered curriculum; track-linked courses become the plan sequence and required courses are scheduled as obligations. | Build optional plans from eligible published courses and career-path recommendations. A selected global track may be used only as a browse/filter context, never as a required sequence or access gate. |
| `learner_onboarding.py` | Requires and persists free-text `preferred_track`; recommendation scoring matches that text against course descriptions. | Expose a career-path preference in the API and recommendation contract. The stored legacy column can be retained temporarily for backward compatibility, but it must not be interpreted as track membership or access scope. A governed career-path taxonomy/mapping still needs to be agreed and implemented. |
| `frontend-team/app/tracks/page.tsx` | Staff UI describes tracks as global learner journeys, shows a required toggle and curriculum-lock state. | Reframe the UI as catalogue grouping management. Remove mandatory-course and curriculum-lock concepts for global tracks. Keep the separate cohort track workspace intact. |
| `frontend/app/dashboard/course/track/page.tsx` | Uses a legacy local `course.track` filter and presents a track overview. | Verify actual production callers and data source before adapting it. It must not imply registration, track completion or track certification. |

## 3. Existing learner data that must be preserved

The current track-enrolment route creates ordinary course enrolment rows with a special `source_type`. These rows are not merely track-membership rows: they are the records used by course progress and lesson access.

Therefore:

1. Do not delete rows with `source_type LIKE 'track_enrolment:%'`.
2. Do not bulk-convert their status, timestamps, organisation/cohort scope or course IDs.
3. Do not create a second enrolment for the same learner/course pair.
4. Keep course progress, quiz attempts, lesson progress, assignments and course certificates attached to the existing course records.
5. The legacy `source_type` may remain as historical provenance. It must not confer a track-wide entitlement or be required to access the course.
6. A withdrawn track-originated course enrolment must be reactivated only through the normal course-level re-enrolment rules, not by rejoining a track.

The `learner_learning_plans.source_track_id` foreign key is optional plan metadata. Preserve historical plan rows and their JSON snapshots. New plans should not treat that reference as a mandatory curriculum source.

## 4. Database relationship target

No new global learner-to-track membership relationship is required.

Target relationships:

- Global grouping: `learnora_learning_paths.id → learnora_learning_path_courses.path_id → learnora_courses.id`.
- Personal course enrolment: `learnora_enrolments.user_id → users.id` and `learnora_enrolments.course_id → learnora_courses.id`, with `organisation_id IS NULL AND cohort_id IS NULL`.
- Course completion/progress: existing lesson, assessment and progress records remain scoped to the course enrolment.
- Course credential: `certificates.user_id → users.id` and `certificates.course_id → learnora_courses.id`.
- Cohort operational track: existing `learnora_tracks` and cohort assignment relationships remain unchanged.

Career-path recommendation mapping is a separate concern. It should eventually use a validated career-path key and explicit course recommendation mappings (or a governed taxonomy plus curated course tags). It must not be encoded as a global-track membership.

## 5. Live Supabase inspection status

Read-only access was attempted against project `gihfupzvdpyrmynqgukg` using both the table/relationship inventory and a minimal `SELECT current_database(), current_user`. Both requests returned the Supabase connector error:

`MCP error -32600: You do not have permission to perform this action`.

Accordingly, this report does **not** claim that the current live schema, foreign keys, indexes, triggers, or production row counts were verified on 14 December 2026.

Repository migration history is not a substitute for live verification. In particular:
- The repository records historical migration-history drift.
- `20261011051442_learner_onboarding_profiles.sql` explicitly describes itself as a catalog-reconstructed equivalent, not byte-for-byte historical recovery.
- The live database may contain additional constraints or data not represented by current repository migrations.

A read-only diagnostic script has been added at `supabase/diagnostics/20261214_course_first_catalogue_reconciliation.sql`. It is not a migration and has not been executed.

## 6. Required sequence once live read access is restored

1. Run the read-only diagnostic and inspect exact live columns, constraints, indexes, triggers and row counts.
2. Confirm the live definitions of `learnora_learning_paths`, `learnora_learning_path_courses`, `learnora_enrolments`, `learner_onboarding_profiles`, `learner_learning_plans`, `certificates` and all cohort-track tables.
3. Count existing track-originated enrolments, duplicate personal course enrolments, orphaned path-course links and plans with a source track.
4. Check every frontend caller and route consumer before changing or removing API contracts.
5. Prepare a backward-compatible backend/API change and migration only if the verified live schema requires one. Prefer no schema change where legacy columns can be retained safely.
6. Add tests proving independent course enrolment, cross-track course access, course-only certificates, recommendation-only career paths and unchanged cohort-track permissions.
7. Deploy only after review and explicit approval. No live migration or deployment is authorised by this report.

## 7. Acceptance tests for the reconciliation

- A learner can enrol directly in any eligible published course without a track ID.
- There is no active individual learner API that enrols a person into all courses in a global track.
- A learner can enrol in courses associated with multiple global tracks.
- Editing a global track's course grouping does not alter course enrolments or progress.
- No global track endpoint reports a learner's track completion or issues a track certificate.
- Learning plans schedule suggested courses but do not make track links mandatory.
- Career-path preferences change recommendations only.
- Individual certificates remain one-per-course completion.
- Cohort membership, cohort track assignment, tutor scope and cohort course/lesson access tests continue to pass.


## 8. Programme hierarchy decision — 14 December 2026

The product owner has now approved the five-level global catalogue hierarchy:

**Track → Programme → Course → Module → Lesson**

A Programme may belong to multiple Tracks, and a Track may contain multiple Programmes. The Track–Programme relationship must therefore be many-to-many. The approved example is **Data Science Foundations** as a Programme, with **Introduction to Data Science** as a Course inside it.

The earlier PD-016 course-first model remains valid at the course enrolment and certification level, but the catalogue discovery structure is now extended by a Programme layer. Tracks are no longer direct course-curriculum containers by default. Existing `learnora_learning_paths` and `learnora_learning_path_courses` must not be mechanically repurposed as programme records or programme-course relationships without a reviewed data mapping.

### Revised target data model

- Track: global catalogue grouping entity.
- Programme: reusable curated learning journey.
- Track–Programme: many-to-many association.
- Programme–Course: ordered association; course-to-programme cardinality still needs product confirmation.
- Course–Module–Lesson: existing learning content hierarchy.
- Learner enrolment and certificate: remain course-scoped unless programme enrolment and programme credential rules are separately approved.
- Cohort tracks: unchanged and separate.

### Product details still unresolved

Do not assume any of the following:
1. Whether a learner can enrol in a Programme.
2. Whether programme enrolment grants access to all constituent courses.
3. Whether a Programme has completion requirements or a programme certificate.
4. Whether one Course can belong to multiple Programmes.
5. Whether Tracks can directly contain standalone Courses outside Programmes.

### Implementation status

Documentation has been updated in PD-017 and the catalogue hierarchy specification. The backend and frontend have **not yet been changed**.

The Supabase read-only inventory was retried on 14 December 2026 and still returns:

`MCP error -32600: You do not have permission to perform this action`.

Without live schema access, it is unsafe to create programme tables, foreign keys, indexes, RLS/grants, or migrations against assumptions. The current migration directory also does not provide a complete, authoritative reconstruction of the live global catalogue schema. No migration has been applied and no live data has been changed.

The next implementation step is to restore Supabase project read access, inspect the live schema and row counts, and audit all API/frontend callers. Then implement the programme data model and APIs with regression coverage. Keep all work on `main`, preserve historical global path/course data and all existing course enrolments, and do not touch cohort-track structures.


## 9. Read-only live Supabase reconciliation — 14 December 2026

Supabase access was subsequently restored for project `gihfupzvdpyrmynqgukz`. The earlier access-denied statements in Sections 5–8 record the state at the time and are superseded by this section. The earlier project identifier ending in `...gukg` was incorrect; use `gihfupzvdpyrmynqgukz`.

Read-only inspection confirmed:

- `learnora_learning_paths` currently contains one global Track record: **Data Analytics**.
- `learnora_learning_path_courses` contains one global Track–Course association, linking that Track to **Introduction to Data Analytics**.
- The linked Course is published and has two completed enrolments. Those enrolments are ordinary Course enrolments, not track-enrolment-originated records.
- `learnora_programmes` currently has zero rows, but it is organisation-scoped: `organisation_id` is NOT NULL, its lifecycle includes organisation operational states, it has a unique organisation/slug constraint, and an organisation capacity trigger branch counts active organisation Programmes against contract entitlements. It references organisations with cascade deletion.
- Do not make `learnora_programmes.organisation_id` nullable or repurpose this table for the global catalogue. The preferred target is a separate global catalogue Programme table.
- `learnora_tracks` is the separate cohort operational Track model. Its associated cohort tables and workflows must remain untouched.
- Existing global Track–Course associations must not be silently reinterpreted as Programme–Course associations. In particular, preserve the existing Data Analytics → Introduction to Data Analytics link until an explicit mapping is reviewed.
- The current global Course and Track data must be inspected by ownership/publication scope before any migration mapping is written. The repository has 202 Course rows in total; that aggregate is not a count of published global catalogue Courses.

The earlier live inspection also found no Programme rows in the organisation-scoped table. This does not make its schema safe to repurpose: its foreign keys, capacity trigger and organisation lifecycle are active design constraints.

### 9.1 Approved target model after PD-018

The approved public catalogue relationships are now:

- Global Track ↔ Global Programme: many-to-many.
- Global Programme → Course: one-to-many; each published global catalogue Course belongs to exactly one Programme.
- Course → Module → Lesson: retain the existing content hierarchy.
- Individual enrolment, progress, completion and credentials remain Course-scoped.

A draft Course may temporarily have no Programme while being authored. It must have exactly one Programme before public publication. If two Programmes need different versions of SQL or another subject, create two distinct Course records with Programme-specific curricula rather than linking one Course record twice.

### 9.2 Search and preview security contract

The public catalogue search must resolve a matching Course to its parent Programme. It must not return the Course as a standalone top-level catalogue result. The Programme result should identify the matching Course as context and should be deduplicated if multiple Courses in the same Programme match.

Public preview APIs must be separate from authenticated learner content delivery:

- Programme preview: overview, outcomes, skills/tools, ordered Courses and curated metadata.
- Course preview: Course overview, outcomes, ordered Module titles and summaries.
- Module preview: a summary of the topics/capabilities covered by its Lessons, without returning Lesson titles or Lesson content.
- The backend must omit Lesson titles, bodies, transcripts, media URLs, assessment answers and protected assets from public Module preview responses. Frontend-only hiding is not an acceptable access control.

Authenticated learner Course delivery continues to return actual Lesson structure/content only under existing enrolment and access checks. Browsing previews does not enrol a learner or grant Course access.

### 9.3 Remaining implementation work and safeguards

1. Inspect complete live definitions, RLS state, grants, triggers, indexes and ownership/publication distributions for all relevant global and cohort tables before drafting DDL.
2. Finish the route and caller audit for global Track APIs, course search, learner plans, Teams authoring and learner previews.
3. Design a separate global Programme table, Track–Programme join table and ordered Programme–Course relationship with a database-enforced one-Programme-per-Course constraint for published catalogue Courses.
4. Decide how draft Course assignment is represented without weakening published catalogue integrity.
5. Add public search and preview endpoints with server-side response redaction.
6. Preserve the existing global Track and path-course data until an explicit mapping is approved.
7. Preserve all existing Course enrolments, progress, assessments, certificates and historical metadata.
8. Keep organisation Programme operations and cohort Tracks unchanged.
9. Add backend/frontend regression tests for search parent resolution, Course uniqueness, distinct Programme-specific curricula, preview redaction, direct Course enrolment and cohort access.
10. Review the migration and implementation before any live database change. No migration has been applied and no deployment has occurred.

**Current change boundary:** PD-018 and the catalogue specification document product requirements only. No schema, data, backend routes, frontend screens or production deployment have been changed by this reconciliation.


### 9.4 Creator-authored Course clarification — PD-019

The product owner clarified that future Creator-authored Courses are still Learnora Courses published into the same global catalogue. The Creator is the listed tutor/instructor; Creator authorship is attribution, not a separate catalogue hierarchy or Course ownership model. Such Courses must follow the same Track → Programme → Course → Module → Lesson structure, the one-Programme-per-Course constraint, Programme-led search and preview redaction rules. They may be paid through Course-level pricing/access configuration.

The Creator authoring and monetisation phase has not started. Do not implement that workflow or change current Creator account approval, public-directory visibility, payment or catalogue RPC behaviour as part of the present catalogue work. The current public catalogue RPC has a distinct `ownership = 'creator'` visibility branch. That existing implementation must be audited and reconciled deliberately when the Creator phase is scheduled; it must not be mistaken for approval to preserve a separate Creator-owned product model in the future catalogue design, nor silently rewritten now.

The global catalogue schema should support future Creator/tutor attribution (for example, a nullable creator/tutor reference on the Course) without changing Course–Programme cardinality. This is a forward-compatibility requirement only; no Creator workflow or schema migration has been implemented.


## 10. Global catalogue implementation — 14 December 2026

The approved global catalogue model is now represented by separate database tables; this supersedes the earlier "not yet implemented" statements above.

### Applied migrations

- `20261214125453_global_catalogue_programme_hierarchy` — creates global catalogue Tracks, Programmes, Track–Programme many-to-many associations and Programme–Course associations. The unique Course association enforces one Programme per global Course. It keeps the organisation-scoped `learnora_programmes` and cohort `learnora_tracks` separate.
- `20261214125453` also applies server-only RLS/grants and database guards that prevent publishing a global Course without a published Programme and prevent publishing a Programme without at least one eligible global Course.
- `20261214125813_ai_course_production_programme_target` — adds `target_programme_id` to AI course-generation jobs and moves generation/publication checks to the global Programme model.
- `20261214125849_restore_full_ai_course_production_programme_functions` — restores the complete original generation and publication routines, retaining all quiz, lesson-package and video-render logic while targeting Programmes.
- `20261214130853_append_generated_course_to_programme` — appends AI-generated Courses after existing Programme Courses rather than colliding with the unique ordering constraint.
- `20261214130958_protect_published_course_programme_membership` — prevents a published Course from being unlinked or moved to a draft Programme, and prevents unpublishing a Programme while it still has published Courses.
- `20261214131049_enforce_creator_approval_for_catalogue_publication` — preserves the existing approved/active Creator-account visibility gate for future Creator Courses.

All six catalogue-related migrations are recorded in live Supabase history. The AI generation routine was checked after the corrective migration: its quiz-generation logic and Programme target logic are both present. A live transactional guard test confirmed that Courses cannot publish under draft Programmes, published Courses cannot be unlinked, and Programmes with published Courses cannot be unpublished; temporary test records were removed.

### Backend and frontend changes committed to main

- Public catalogue discovery now returns Programmes as the primary results; matching Course names are nested as context.
- Public Track discovery now lists associated Programmes, not directly linked Courses.
- Direct Course pages remain available and show their parent Programme.
- Course and Module previews return Module summaries and aggregate lesson counts/duration only. Lesson names, slugs, descriptions, content and media references are not included in the public preview query/response.
- AI Course Studio now selects a global Programme as its target.
- A permission-protected Course-to-Programme assignment endpoint is available to staff.
- Public Programme preview pages and Programme-led catalogue cards have been added.
- The public preview regression test now asserts that Lesson names and content are not returned.

### Initial catalogue records

The following draft records were created and linked:

- Track: **Data Science**
- Programme: **Data Science Foundations**
- Course: existing draft **Introduction to Data Science & Analytical Thinking**

All three remain draft/unpublished. No learner access or public listing was granted. The Course has not yet been written into Modules/Lessons, and no course enrolments or certificates were changed.

### Live verification

The live database currently reports one global Track, one global Programme, one Track–Programme association and one Programme–Course association. There are zero published global Courses and zero AI course-generation jobs. The existing global Course remains a draft.

The Supabase project advisor returned existing project-wide findings, including a duplicate index on `learnora_platform_admins`, RLS-enabled tables without policies, and unindexed foreign keys. These are not attributed to the catalogue migration; the new catalogue tables intentionally revoke browser-role access and are accessed through the trusted backend.

### Explicitly not done

- No Vercel deployment or promotion was performed.
- No legacy global Track/course rows, organisation Programme rows, cohort Track rows, enrolments, progress, quizzes, certificates or learner history were deleted or rewritten as part of these catalogue migrations.
- Legacy global Track enrolment/progress and learning-plan consumers have not all been migrated or retired. They must be reconciled before presenting any legacy Track page as the new public catalogue.
- Staff management screens now manage global Tracks → Programmes and Programmes → Courses. Legacy individual-track enrolment/progress/learning-plan consumers still need a separate migration and retirement plan.
- Automated backend/frontend test suites and a full build have not yet been run in this environment.
