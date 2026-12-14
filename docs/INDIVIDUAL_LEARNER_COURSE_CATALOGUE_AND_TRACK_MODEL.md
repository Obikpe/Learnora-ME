# Learnora catalogue hierarchy: tracks, programmes, courses, modules and lessons

**Status:** APPROVED hierarchy and Track–Programme relationship; implementation in progress  
**Authority:** PD-016 and PD-017 in `docs/PRODUCT_DECISIONS.md`  
**Applies to:** Global Learnora catalogue and normal individual learner discovery  
**Does not replace:** Cohort operational tracks, organisation-managed access or Learnora Teams course production

## 1. Canonical hierarchy

Learnora's global catalogue uses five conceptual levels:

```text
TRACK
  └── PROGRAMME (a track may contain many programmes;
                  a programme may belong to many tracks)
        └── COURSE
              └── MODULE
                    └── LESSON
```

- **Track:** A broad subject/category used to organise and help learners discover programmes. It is not itself a credential or a learning product.
- **Programme:** A curated learning journey with a defined broader learning outcome. It groups related courses into an intentional sequence. Example: **Data Science Foundations**.
- **Course:** An independently meaningful learning product within a programme. It has its own modules, lessons, assessments, completion rules and course-level certificate.
- **Module:** A major section within a course.
- **Lesson:** A learning unit within a module.

The Track–Programme relationship is many-to-many. A programme is created once and may appear under multiple tracks without duplication. Removing a programme from one track must not delete the programme, its courses, learner records or its association with another track.

A programme contains courses. Courses contain modules. Modules contain lessons. Do not flatten these levels or call courses modules.

## 2. Example: Data Science

```text
DATA SCIENCE TRACK ───────────────┐
                                 │
DATA ANALYTICS TRACK ─────────────┤
                                 ▼
                     DATA SCIENCE FOUNDATIONS
                                 │
               ┌─────────────────┼──────────────────┐
               ▼                 ▼                  ▼
       Introduction to     Mathematics for    Statistics for
       Data Science        Data Science       Data Science
               │                 │                  │
          Modules           Modules              Modules
               │                 │                  │
           Lessons            Lessons              Lessons

       Additional courses can be added to the programme as its
       curriculum is developed and approved.
```

**Data Science Foundations** is the programme. **Introduction to Data Science** is a course within it, not the programme itself.

This example is a structural illustration, not a final approved course list or course sequence. The course catalogue, prerequisites and programme completion requirements must be curated separately.

## 3. Track rules

1. A track can contain multiple programmes.
2. A programme can belong to multiple tracks.
3. Track–programme associations must use a join relationship, not duplicate programme records.
4. A track is a discovery/category layer; it does not own programme content.
5. Removing an association must not delete or mutate the programme or any learner record.
6. Cohort tracks are a separate operational model and must not be changed by global catalogue work.

Whether global tracks may also contain standalone courses outside programmes is **not yet decided**. Do not implement direct Track–Course links as a new product capability without confirmation.

## 4. Programme and course learning rules

- A programme groups courses to achieve a broader learning outcome.
- A course remains independently meaningful and independently enrolable.
- A learner must be able to enrol in an eligible course without enrolling in its programme or track.
- A programme's recommended order is guidance. It does not create course prerequisites or access gates.
- Genuine prerequisites must be explicitly modelled at course level and enforced by the backend.
- A course can appear in more than one programme only if that relationship is explicitly supported and curated; course-to-programme cardinality remains to be confirmed before schema design.
- Programme enrolment, programme-wide access grants, programme completion and programme certificates remain **unresolved product decisions**. Do not implement them by assumption.
- Course enrolment, completion and course certificates remain course-scoped and independent.

## 5. Career paths and recommendations

Career paths are learner preferences used to personalise discovery. They are not tracks, programmes, enrolments or access permissions.

- Selecting a career path does not enrol a learner in a programme or course.
- Recommendations may surface programmes and courses in a useful order.
- Learners can discover and enrol in eligible courses outside recommended programmes.
- Recommendation order is advisory unless a genuine course prerequisite is explicitly declared.
- Changing preferences must not rewrite enrolments, progress, certificates or historical records.

A governed career-path taxonomy and curated recommendation mappings are still required. Do not invent taxonomy values during implementation.

## 6. Certification

Course certificates remain approved and independent: a learner who meets a course's completion requirements may receive that course certificate.

A programme-level credential has not yet been approved. Track-level certification is not part of this model. Do not issue programme or track certificates until the product owner confirms programme completion and credential rules.

## 7. Cohort track separation

Cohort tracks remain operational structures for:
- cohort membership and learner assignment;
- tutor assignment and tutor visibility;
- scoped course and lesson access; and
- cohort-specific progress and administration.

Keep the existing cohort tables, policies, triggers, APIs and frontend workflows separate from global catalogue tracks. Do not rename, merge, repurpose or weaken cohort track structures.

## 8. Existing global track data and migration principles

The existing global catalogue uses:
- `learnora_learning_paths` for global/personal/organisation learning-path records;
- `learnora_learning_path_courses` for global path-to-course associations.

The existing global records may be reusable as Track records, but their current course links cannot automatically be interpreted as programme definitions. Do not invent programmes by mechanically converting every current track or ordered course list.

The target model needs:
- a global Programme entity with its own metadata and publication lifecycle;
- a many-to-many Track–Programme association;
- an ordered Programme–Course association;
- independent course enrolments and certificates; and
- no global learner-to-track membership.

Existing global track records and course links must be preserved during migration until their intended disposition is reviewed. Existing track-originated course enrolments are real course enrolments and must not be deleted, duplicated or bulk-converted.

Historical `source_track_id` learning-plan metadata and `source_type=track_enrolment:<id>` enrolment provenance may be retained as historical data, but must not grant new track-wide entitlements.

## 9. Implementation sequence

1. Verify live schema, constraints, indexes, triggers and row counts in Supabase.
2. Audit all API and frontend callers of global tracks, learning paths, course links, track enrolment and learner plans.
3. Finalise unresolved programme rules: programme enrolment/access, programme completion/certificate, course-to-programme cardinality and whether standalone courses can be directly associated with tracks.
4. Design a backward-compatible schema migration for programmes, Track–Programme many-to-many associations and ordered Programme–Course links.
5. Add permission-checked backend CRUD and catalogue read APIs for tracks and programmes; keep cohort-track APIs separate.
6. Retire global-track enrolment/completion semantics only after caller and data migration review. Preserve every existing course enrolment and progress record.
7. Update Learnora Teams authoring/management UI to manage Tracks, Programmes and Programme Courses at their correct levels.
8. Update Learnora ME discovery to browse Tracks → Programmes → Courses, while preserving direct course discovery/enrolment.
9. Add regression tests for cross-track programme discovery, independent course enrolment, course certificates, recommendation-only career paths and unchanged cohort access.
10. Run backend/frontend tests and review migrations before any live database change or deployment.

## 10. Acceptance criteria

- One programme can appear under multiple tracks without duplicated programme records.
- Each track can list multiple programmes.
- Programme details and course content are identical wherever that programme is discovered.
- Programme–Course ordering is distinct from Module–Lesson ordering.
- Introduction to Data Science is represented as a course inside Data Science Foundations.
- Courses retain their own modules, lessons, assessments, completion rules and course certificates.
- Learners can independently enrol in eligible courses.
- A track or programme discovery route does not silently enrol learners.
- No programme enrolment, completion or certificate behaviour is introduced until its rules are approved.
- Existing learner records and all cohort-track functionality remain intact.
