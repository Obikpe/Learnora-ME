# Learnora global catalogue and backend reconciliation

**Last updated:** 14 December 2026  
**Repository:** `Obikpe/Learnora-ME`, branch `main`  
**Supabase project:** `gihfupzvdpyrmynqgukg`  
**Status:** Programme-led global catalogue implemented in the repository and live database. Data Science Course content is seeded as draft. Release verification and legacy Track-consumer migration remain outstanding. No Vercel deployment has been performed.

## 1. Approved catalogue model

The global individual-learner catalogue uses:

```text
Track
  └── Programme (many-to-many with Track)
        └── Course (exactly one Programme)
              └── Module
                    └── Lesson
```

- A Track is a discovery category, not an enrolment, entitlement or credential.
- A Programme is a curated learning journey and may be associated with multiple Tracks without duplicating the Programme.
- A published global Course belongs to exactly one Programme.
- Courses remain independently enrolable and certifiable.
- Module and Lesson content remains under the existing Course access checks.
- Programme enrolment and Programme-level credentials have not been approved and are not inferred by this implementation.

## 2. Live database model and migrations

The live global catalogue uses four dedicated tables:

- `learnora_catalogue_tracks`
- `learnora_catalogue_programmes`
- `learnora_catalogue_track_programmes` — many-to-many Track–Programme links
- `learnora_catalogue_programme_courses` — one Programme per Course

The global catalogue no longer uses organisation-scoped `learnora_programmes` or cohort operational `learnora_tracks`. Those structures remain separate and must not be repurposed.

Six catalogue migrations are present in the repository and recorded in live Supabase migration history:

1. `20261214125453_global_catalogue_programme_hierarchy`
2. `20261214125813_ai_course_production_programme_target`
3. `20261214125849_restore_full_ai_course_production_programme_functions`
4. `20261214130853_append_generated_course_to_programme`
5. `20261214130958_protect_published_course_programme_membership`
6. `20261214131049_enforce_creator_approval_for_catalogue_publication`

The migration inventory was compared against live Supabase history. No repository migration was found unapplied by migration name. Seven older migrations have historical timestamp differences between their repository filenames and live ledger entries; those records were not rewritten. The live ledger also contains one migration, `imagekit_generated_video_provider`, for which no matching active repository migration file was found. These historical differences are documented and should be reconciled separately rather than replayed blindly.

### Database safeguards verified

- A global Course cannot be published without a published Programme association.
- A Programme cannot be published without an eligible global Course.
- A published Course cannot be detached from its Programme or moved to a draft Programme.
- A Programme containing published Courses cannot be unpublished or archived.
- Creator Course publication retains the approved/active Creator-account gate.
- A live transactional test exercised the publication and association guards. The temporary test Course and Programme were removed afterwards.

## 3. Backend and frontend implementation

### Staff catalogue management

`backend-python/routers/internal_tracks.py` now manages the global catalogue tables:

- Track creation, editing and publication.
- Track–Programme association and ordering.
- Programme creation and editing.
- Programme–Course association and ordering.
- Removal of an association without deleting its Programme, Course or learner history.

The organisation learning-structure router remains on its organisation-scoped schema. Cohort Track assignment and tutor-access logic remain separate.

### Public discovery

`backend-python/routers/public_directory.py` provides Programme-led catalogue discovery:

- Search matches Programme metadata and Course titles/descriptions/outcomes.
- A matching Course is returned as context within its parent Programme.
- Tracks list their visible Programmes.
- Direct Course detail pages remain available for published Courses.
- Public Course and Module previews expose Module titles/summaries and aggregate lesson counts/duration, but do not return Lesson names, Lesson content, transcripts, assessment answers or protected media URLs.
- Direct public Course lookup now rejects draft and archived Courses.

### Learner delivery

New authenticated learner routes are available in the repository:

- `/learn/course/{courseId}`
- `/learn/course/{courseId}/{lessonId}`

They use the existing authenticated Course Content APIs, which enforce course access, enrolment and lesson visibility. Lesson content is rendered through a sanitised Markdown renderer. Course enrolment now redirects to the database-backed learner route instead of the legacy filesystem-only route. The legacy `/dashboard/course/ws_01` and lesson routes also redirect to the authenticated database delivery page so this Course's source Markdown is not served through the old filesystem renderer.

### AI Course production

The internal AI Course Studio now targets a Programme rather than a legacy global Track. The generation function retains its existing lesson-package, quiz-generation and video-render logic. Generated Courses are appended to the Programme's ordering rather than colliding with an existing ordering position.

Creator-authored Course publishing and monetisation remain deferred. The catalogue schema accommodates Creator attribution without changing the one-Programme-per-Course rule.

## 4. Data Science Foundations seed

The existing draft Course has been linked into the approved catalogue hierarchy:

| Level | Record | Live status |
|---|---|---|
| Track | Data Science | Draft |
| Programme | Data Science Foundations | Draft |
| Course | Introduction to Data Science & Analytical Thinking | Draft |

The Course remains Course ID `96ea8b72-182f-4d1b-98ee-e3a90d86a5ee`. Its Programme association is in place.

The live Course now contains four draft Modules and sixteen draft Lessons:

1. Foundations of Data Science — 4 Lessons
2. Analytical Problem Solving — 2 Lessons
3. Working Responsibly and Effectively — 6 Lessons
4. Applying What You Have Learned — 4 Lessons

The lesson duration metadata totals 270 minutes (4.5 hours), matching the Course's estimated duration. All sixteen Lessons remain draft and the Course's content status is `needs_review`. No Course, Module or Lesson was published as part of this work.

The source Markdown remains in `frontend/data/lessons/ws_01-introduction-to-data-science-analytical-thinking/`. The course outline now defines learning outcomes, prerequisites, module grouping and scope boundaries. A proposed four-module quiz and capstone rubric is documented in [the assessment blueprint](course-authoring/INTRO_TO_DATA_SCIENCE_ASSESSMENT_BLUEPRINT.md); it has not been configured in Supabase. The content review corrected the Data Science/AI relationship, removed unsupported company performance and job-market claims, clarified that the pharmacy capstone is simulated, distinguished association from causation, and corrected the privacy-law explanation that consent is not the only lawful basis for processing.

The legacy Markdown import script now supports a single-course filter and the four-module grouping for `ws_01`. Its duration parser recognises the source files' bold Duration metadata.

## 5. Verification completed

The Learnora production-check workflow completed successfully on 14 December 2026:

- Backend compilation and application import.
- Backend dependency audit, static checks and full test suite.
- Backend HTTP startup smoke test.
- TTS and MP4 rendering smoke test.
- Learner website build (`frontend-v02`).
- Primary learner website build (`frontend`), including the new database-backed learner routes.
- Teams website build (`frontend-team`).
- Verified npm lockfiles were committed by the workflow.

The Supabase security advisor reported the catalogue tables with RLS enabled and no direct `anon` or `authenticated` SELECT grants; the trusted backend service role retains access. No Vercel deployment or promotion was performed.

## 6. Existing structures and learner records to preserve

- **Cohort operational Tracks:** `learnora_tracks`, cohort membership, track/course assignments, tutor assignments, scoped permissions and progress remain unchanged.
- **Organisation Programmes:** `learnora_programmes` and `learnora_programme_courses` remain organisation-scoped. Their lifecycle, capacity triggers and foreign keys are not global catalogue structures.
- **Legacy global paths:** `learnora_learning_paths` and `learnora_learning_path_courses` remain legacy structures while their consumers are migrated. Do not confuse them with the new global catalogue Track tables.
- **Course learner history:** Do not delete or rewrite course enrolments, lesson progress, quiz attempts, assignments, certificates, learning-plan snapshots or audit history when changing catalogue groupings.

## 7. Remaining work before learner release

1. Migrate or retire legacy individual Track enrolment, Track progress/completion and Track-authoritative learning-plan consumers. Preserve existing Course enrolments and progress.
2. Complete pedagogical review of all sixteen Lessons, including examples, exercises, assessment design, references and accessibility.
3. Run the complete backend test suite and both frontend production builds; resolve any failures before release.
4. Verify the published Course flow end-to-end with an individual learner account, including enrolment, authenticated lesson access and progress recording.
5. Publish the Track, Programme, Course, Modules and Lessons only after the content and learner flow have passed review.
6. Deploy to Vercel only after explicit authorisation.

**Deployment status:** No Vercel deployment or promotion has been performed.
