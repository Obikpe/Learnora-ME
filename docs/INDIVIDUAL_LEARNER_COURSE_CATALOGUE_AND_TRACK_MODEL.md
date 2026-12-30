# Learnora catalogue hierarchy: tracks, programmes, courses, modules and lessons

**Status:** APPROVED product model; implementation in progress  
**Authority:** PD-016, PD-017 and PD-018 in `docs/PRODUCT_DECISIONS.md`  
**Applies to:** Global Learnora catalogue and normal individual learner discovery  
**Does not replace:** Cohort operational tracks, organisation-managed programme operations or Learnora Teams course production

## 1. Canonical hierarchy

The global catalogue uses five conceptual levels:

```text
TRACK
  └── PROGRAMME (many-to-many with Track)
        └── COURSE (exactly one Programme per Course)
              └── MODULE
                    └── LESSON
```

- **Track:** A broad subject/category used to organise and help learners discover Programmes. It is not an enrolment product or credential.
- **Programme:** A curated learning journey with a defined broader learning outcome. It groups an ordered set of Courses into a coherent curriculum. Example: **Data Science Foundations**.
- **Course:** An independently meaningful learning product belonging to exactly one Programme. It has its own modules, lessons, assessments, completion rules and course-level certificate.
- **Module:** A major section within a Course.
- **Lesson:** A learning unit within a Module.

A Track can contain multiple Programmes. A Programme can belong to multiple Tracks. The Track–Programme relationship is many-to-many: create one Programme record and associate it with every relevant Track. Do not duplicate Programme content to make it appear under another Track.

A Course belongs to exactly one Programme. Do not attach one Course record to multiple Programmes. If two Programmes cover the same subject but need different depth, tools, examples, assessments or sequencing, create distinct Course records and curricula for each Programme. For example, SQL in a Data Science Programme may emphasise Python workflows and database connectivity, while SQL in a Data Analytics Programme may focus more deeply on relational database management systems. Similar subject matter does not make them the same Course.

A draft Course may exist while it is being authored, but a Course must be assigned to exactly one Programme before it is published into the global catalogue. Do not create public standalone-course results outside a Programme.

## 2. Example: Data Science

```text
DATA SCIENCE TRACK ───────────────┐
                                 │
DATA ANALYTICS TRACK ─────────────┤
                                 ▼
                     DATA SCIENCE FOUNDATIONS
                                 │
                   ┌─────────────┴─────────────┐
                   ▼                           ▼
          Introduction to              Python for Data
            Data Science                    Science
                   │                           │
                Modules                     Modules
                   │                           │
                Lessons                     Lessons
```

**Data Science Foundations** is the Programme. **Introduction to Data Science** is its first Course. The Programme may be discoverable from both Data Science and Data Analytics Tracks if the product team deliberately associates it with both. Its Programme and Course records remain singular.

This is a structural illustration, not a final approved course list or sequence. The remaining curriculum, prerequisites and Programme completion rules must be curated separately.

## 3. Catalogue discovery and search

The catalogue is Programme-led, with Tracks acting as discovery groupers.

1. Track discovery pages list associated Programmes.
2. Programme search matches should return the Programme.
3. When a search query matches a Course title, description or searchable Course metadata, the primary catalogue result must be its parent Programme, not an isolated Course result.
4. The result should make clear which Course matched the query (for example, a “Includes: SQL for Data Science” label or matched-course snippet), while keeping the Programme as the clickable catalogue result.
5. Since each Course belongs to exactly one Programme, a Course match resolves to one parent Programme. If a query matches multiple Courses in the same Programme, return that Programme once and show the relevant matching Course names as match context.
6. Search must not expose a Course as a separate top-level catalogue product merely because the query exactly matches its title.
7. Direct Course URLs may continue to exist for enrolment, learning and sharing, but catalogue search and browse should route discovery through the parent Programme.

Search results must respect publication state and the learner's existing eligibility rules. Do not expose drafts, private organisation content or unpublished curriculum through public catalogue search. The approved future Creator course-creation flow must publish Creator-authored Courses into this same Learnora catalogue and hierarchy; it must not create a separate Creator-owned catalogue product type.

## 4. Programme preview

Selecting a Programme opens its public preview page. The preview should present the information needed for a learner to decide whether the learning journey is suitable.

The Programme page may include:
- Programme title and provider/instructor attribution where available;
- concise Programme overview and intended audience;
- learning outcomes;
- skills and tools covered;
- recommended experience/level;
- estimated duration and expected weekly effort, when curated;
- language and other factual delivery details, when available;
- ordered Courses in the Programme;
- Course descriptions and high-level outcomes;
- programme-level learner feedback or enrolment figures only when real, correctly scoped data exists.

Do not fabricate ratings, enrolment counts, duration, instructor identities, reviews, employment outcomes or partner endorsements. Omit unavailable data rather than filling it with invented values.

The Programme preview is a discovery and information surface. It does not itself enrol the learner or grant access to all constituent Courses. Programme enrolment, Programme-level access grants, completion and credentials remain separate unresolved decisions unless explicitly approved later.

## 5. Course preview and curriculum visibility

Selecting a Course from a Programme preview opens a Course preview.

The pre-enrolment Course preview may show:
- Course title, overview and learning outcomes;
- skills and tools covered;
- recommended experience/level;
- estimated duration, when curated;
- number of Modules;
- ordered Module titles and concise Module summaries.

The preview must not expose actual Lesson titles, lesson content, video URLs, assessment answers, downloadable protected assets or other learner-only content before the learner has the required access.

A Course remains independently enrolable through the existing eligible Course enrolment flow. Programme or Track membership is not required for Course enrolment.

## 6. Module preview and lesson-summary visibility

Selecting a Module from the Course preview opens a Module preview that explains what the Module teaches.

It may show:
- Module title;
- a concise summary of the topics and capabilities covered across its Lessons;
- the number of Lessons or learning activities, if useful and accurate;
- aggregate duration only when reliably available.

It must not show:
- actual Lesson names/titles;
- Lesson body text, transcripts, video or audio;
- assessment questions or answers;
- lesson-specific protected assets or direct media URLs.

The Module summary is a curated or safely generated aggregate description of the Lessons in that Module. It must not be implemented by returning the Lesson records and merely hiding their names in the browser. The backend response for a public preview should omit Lesson titles and content entirely. Learner-authorised course delivery can continue to return the full Lesson structure under existing access checks.

## 7. Course, module and lesson authoring

- Programme order controls the sequence of Courses within a Programme.
- Course order does not alter the Module order inside a Course.
- Module order controls the sequence of Modules inside a Course.
- Lesson order controls the sequence of Lessons inside a Module.
- Each Programme-specific Course has its own content tree. Similar subject matter across Programmes is not a reason to share one Course record.
- Learnora Teams remains the authorised internal authoring and publishing surface under the existing product permissions.
- In the future Creator phase, a Creator-authored Course is still a Learnora Course in the same Track → Programme → Course hierarchy. The Creator is attributed/listed as the tutor or instructor; Creator authorship does not create a separate catalogue hierarchy or permit a Course to belong to multiple Programmes.
- Creator-taught Courses will follow the same Programme assignment, search, preview-redaction, Course enrolment, progress and certification principles. Their learner-facing price/access configuration may be paid, unlike free Learnora-authored Courses.
- The Creator course-authoring and monetisation phase has not started. Do not build or activate that workflow as part of the current catalogue work. Design the catalogue model so a future Course can carry Creator/tutor attribution without changing its Programme relationship.
- A Course must be associated with one Programme before public publication. Programme association changes after publication require normal content governance and must not rewrite learner history or certificates.

## 8. Individual learner enrolment, progress and certification

- Individual enrolment remains Course-scoped.
- Learners can enrol in an eligible Course without enrolling in its Track or Programme.
- Track selection is discovery only; it does not enrol, grant access, impose progression gates or issue a credential.
- A Programme preview does not grant access to constituent Courses.
- Programme order is advisory unless a genuine prerequisite is explicitly defined at Course level and enforced by the backend.
- Course progress, completion, assessments and certificates remain scoped to the individual Course.
- No Track certificate is issued.
- Programme enrolment, Programme-wide access, Programme completion and Programme credentials remain unresolved and must not be inferred from the Coursera-style preview experience.

## 9. Career paths and recommendations

Career paths are learner preferences used to personalise discovery. They are not Tracks, Programmes, enrolments or access permissions.

- Selecting a career path does not enrol a learner in a Programme or Course.
- Recommendations may surface Programmes and Courses in a useful order.
- Learners can discover and enrol in eligible Courses outside recommended paths.
- Recommendation order is advisory unless a genuine Course prerequisite is explicitly declared.
- Changing preferences must not rewrite enrolments, progress, certificates or historical records.

A governed career-path taxonomy and curated recommendation mappings are still required. Do not invent taxonomy values during implementation.

## 10. Cohort-track separation

Cohort tracks remain operational structures for:
- cohort membership and learner assignment;
- tutor assignment and tutor visibility;
- scoped course and lesson access; and
- cohort-specific progress and administration.

Keep the existing cohort tables, policies, triggers, APIs and frontend workflows separate from global catalogue Tracks. Do not rename, merge, repurpose or change cohort-track structures as part of this work.

The existing organisation-scoped `learnora_programmes` operational table is also distinct from the new global catalogue Programme concept. Do not make its organisation ownership nullable or repurpose its lifecycle/capacity logic. The live inspection found no rows in it, but its organisation-specific schema and trigger behaviour are active design constraints. A separate global catalogue Programme entity is the safer target unless a later full migration review proves otherwise.

## 11. Existing global catalogue data and migration principles

The existing global catalogue uses:
- `learnora_learning_paths` for global/personal/organisation learning-path records;
- `learnora_learning_path_courses` for existing path-to-course associations.

The existing global records may be reusable as Track records only after their ownership and current meaning are reviewed. Existing path-course links cannot automatically be interpreted as Programme curricula. In particular, the current Data Analytics Track → Introduction to Data Analytics link must be preserved until explicitly mapped to a Programme.

Do not delete or mutate existing Tracks, path-course links, Courses, enrolments, progress, assessments, certificates or audit records as part of initial Programme introduction. Existing track-originated enrolments are real Course enrolments and must remain intact.

Historical `source_track_id` learning-plan metadata and `source_type=track_enrolment:<id>` enrolment provenance may be retained as historical data, but must not grant new Track-wide entitlements.

## 12. Implementation sequence

1. Verify live schema, constraints, indexes, triggers, RLS/grants and row counts in Supabase.
2. Audit all API routes and frontend callers for global Tracks, learning paths, course links, track enrolment, search, learner plans and preview content.
3. Keep the existing organisation-scoped `learnora_programmes` and cohort-track model untouched.
4. Design a separate global catalogue Programme entity and a many-to-many Track–Programme association.
5. Design an ordered Programme–Course association with a database-enforced unique Course assignment: one Course can be linked to only one Programme. Draft Courses may be temporarily unassigned; published catalogue Courses may not.
6. Add public search that resolves Course matches to parent Programmes and deduplicates Programme results.
7. Add separate public preview response models for Programme, Course and Module. Ensure public Module preview never returns Lesson names or Lesson content.
8. Keep authenticated learner Course delivery and Course enrolment separate from public preview APIs.
9. Update Learnora Teams authoring/management UI to manage Tracks, Programmes and Programme Courses at their correct levels.
10. Update Learnora ME discovery to browse Tracks → Programmes → Courses → Module summaries, while preserving direct Course enrolment and learning routes.
11. Add regression tests for search parent resolution, Course uniqueness, distinct Programme-specific Courses, preview payload redaction, independent Course enrolment, certificates and unchanged cohort access.
12. Review migrations and tests before any live schema change. Do not apply migrations or deploy without separate explicit approval.

## 13. Acceptance criteria

- One Programme can appear under multiple Tracks without duplicated Programme records.
- Each Track can list multiple Programmes.
- Each Course belongs to no more than one Programme; each published catalogue Course belongs to exactly one.
- Two Programmes can have different Course records covering similar subjects and different learning structures.
- Programme order, Course Module order and Module Lesson order remain separate.
- A Course-title search returns its parent Programme as the catalogue result, not an isolated Course.
- A Programme search result identifies the matching Course when the match came from a Course.
- Selecting a Programme shows its Courses and their high-level descriptions.
- Selecting a Course shows Module titles and summaries, not Lesson titles or content.
- Selecting a Module shows a summary of its Lessons without returning actual Lesson names or content.
- Public preview endpoints omit protected Lesson fields server-side.
- Learners can independently enrol in eligible Courses.
- Programme and Track browsing does not silently enrol learners or grant Course access.
- Course progress, completion and certificates remain Course-scoped.
- Existing global Track/path data, enrolments, progress and certificates are preserved.
- Existing organisation Programme operations and all cohort-track functionality remain unchanged.


## Implementation note — 14 December 2026

The approved global catalogue model is implemented additively in Supabase and the public learner discovery surfaces.

- Global catalogue Tracks: `learnora_catalogue_tracks`
- Global catalogue Programmes: `learnora_catalogue_programmes`
- Track–Programme many-to-many: `learnora_catalogue_track_programmes`
- Programme–Course ordered association: `learnora_catalogue_programme_courses`, with a unique `course_id` constraint enforcing exactly one Programme per Course.
- Organisation operational Programmes and cohort operational Tracks remain separate and unchanged.
- Course publication requires association with a published global Programme. Programme publication requires at least one eligible global Course.
- Public catalogue search resolves matching Course metadata to the parent Programme. Direct Course URLs and independent Course enrolment remain available.
- Public Module previews expose only Module titles/summaries and aggregate lesson counts/duration. Lesson identities and content are excluded server-side.
- AI Course Studio targets a global Programme; generated Courses are linked to that Programme before the draft is created.

The initial **Data Science** Track and **Data Science Foundations** Programme are seeded as drafts and associated with the existing draft **Introduction to Data Science & Analytical Thinking** Course. They are not public and do not grant learner access.

The Creator authoring/monetisation phase remains deferred. The schema can represent Creator-owned Courses under the same hierarchy, but this implementation does not launch Creator workflows.

See `docs/PD-016_BACKEND_DATABASE_RECONCILIATION.md` for migration, verification and remaining-work status. No Vercel deployment was performed.
