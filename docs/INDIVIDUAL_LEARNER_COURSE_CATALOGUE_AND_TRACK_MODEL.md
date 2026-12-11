# Individual learner course catalogue, tracks and career recommendations

**Status:** APPROVED product direction; implementation reconciliation required  
**Decision:** PD-016 in `docs/PRODUCT_DECISIONS.md`  
**Applies to:** Normal individual learners in Learnora ME and the global public course catalogue  
**Does not replace:** Cohort-specific learning tracks, tutor assignments or organisation-managed course access

## 1. Core model

The individual learner catalogue is course-first.

- **Course:** the independently discoverable, enrolable learning product. A course has its own curriculum, modules, lessons, assessments and completion outcome. A learner enrols in a course, not in a track.
- **Track:** a non-enrolable catalogue grouping that associates related courses. A track has no learner membership, enrolment, completion state, mandatory curriculum or track-level certificate.
- **Career path:** a learner-selected interest/goal used to personalise discovery and recommend relevant courses. It is not an enrolment, entitlement, track membership or access restriction.
- **Recommendation sequence:** an ordered suggestion of courses that may provide a sensible learning progression. The order is guidance only unless an individual course explicitly declares a genuine prerequisite.
- **Certificate:** a credential awarded for successful completion of an individual course, subject to that course's published completion and assessment rules.

A course may belong to one or more tracks where the catalogue model supports it. A learner may enrol in courses from any track, or in courses with no track, subject only to the course's own availability, access rules and explicit prerequisites.

## 2. Career-path onboarding and recommendations

At individual learner onboarding, the learner may select a career path, goal, experience level and interests.

The platform uses these preferences to:
1. Recommend relevant courses from the full eligible public catalogue.
2. Present a suggested order where a meaningful progression can be established.
3. Explain why a course is recommended and identify any genuine prerequisite.
4. Keep other discoverable courses available, including courses outside the selected career path or its associated tracks.

Selecting a career path must never:
- enrol the learner in a track or course;
- create a track membership;
- restrict catalogue visibility to one track;
- prevent enrolment in courses from another track;
- require completion of every course in a track; or
- create a track-wide completion/certification obligation.

The learner can change career interests later. Recommendations should respond to the current profile without rewriting course enrolments, progress, certificates or historical learning records.

## 3. Course enrolment and completion

Individual self-enrolment is always course-scoped. The backend creates or validates the learner's enrolment for the selected course and enforces the relevant individual access policy.

Course completion is evaluated independently using that course's published requirements. Completion of one course does not automatically complete, enrol or unlock every other course in its track.

Prerequisites, when used, belong to the course relationship and must be explicit, explainable and validated by the backend. A recommendation order alone is not a prerequisite.

## 4. Course certificates

Certificates are course-scoped. A learner who satisfies a course's completion requirements may receive that course's certificate. The credential identifies the completed course and its issuer/verification details.

There is no certificate for:
- selecting a career path;
- viewing or following a track;
- completing a recommended list as a whole; or
- completing all courses grouped under a track.

Existing cohort or organisation credentials and their eligibility rules must remain intact unless separately reviewed and approved.

## 5. Track catalogue behaviour

Global public tracks are catalogue groupers, not learner programmes. Their purpose is to help learners browse related courses and to support course discovery.

A global track may retain a display order for its courses. That order can inform recommendations, but it must not be treated as a mandatory curriculum or an implicit enrolment bundle.

A track detail page should:
- describe the subject/category;
- list its associated published courses;
- show each course's own level, estimated effort, outcomes and enrolment state;
- allow the learner to open and enrol in each course independently; and
- offer relevant career-path recommendations without requiring track registration.

## 6. Important separation: cohort tracks

The word "track" is also used in the cohort operating model. Cohort tracks are operational learning/teaching structures used for cohort membership, tutor assignment, learner visibility and scoped course/lesson assignments.

PD-004 and PD-005 remain in force. This decision does not remove, rename, flatten or weaken cohort tracks, cohort teams, tutor assignments, assigned learning or historical cohort records.

The implementation must distinguish:
- **Global catalogue track:** a grouping of public courses for individual discovery; no learner enrolment.
- **Cohort track:** a cohort-scoped operational assignment structure with its existing management and access rules.

Do not apply individual catalogue rules to cohort tracks.

## 7. Repository and backend reconciliation findings

The current repository contains parts of the desired course-first model:
- `learner_onboarding_profiles` stores a preferred track alongside goal, experience level and interests.
- `GET /api/learner/recommendations` ranks published courses and returns recommended and other courses; it does not require the learner to enrol in a global track.
- Course enrolment and course certificate APIs are course-scoped.

However, there are conflicting legacy/global-track assumptions:
- `backend-python/routers/learning_plans.py` describes the global track as the authoritative curriculum and builds a personal plan from its ordered course links.
- `backend-python/routers/internal_tracks.py` manages global tracks as learning paths and contains track-enrolment-specific curriculum locking.
- The onboarding profile's `preferred_track` is a free-text field, and the recommendation implementation uses text matching rather than a governed career-path-to-course recommendation model.

These are implementation observations, not approval to change cohort tracks or to delete existing data. Treat the global-track-as-enrollable-programme behaviour as legacy and reconcile it to PD-016 before extending it.

## 8. Required implementation reconciliation

Before code or schema changes:
1. Inspect the current live schema and all active frontend/API callers for global tracks, learning paths, path-course links, track enrolment source types, learner plans, course enrolments, certificates and cohort tracks.
2. Confirm which global-track records and track-derived enrolments exist. Preserve learner progress, course enrolments, certificates, audit history and cohort data.
3. Design a backward-compatible transition so global tracks become catalogue groupings and course enrolments remain authoritative. Do not mass-delete or silently convert existing enrolments.
4. Replace free-text career-path matching with a validated career-path taxonomy and/or explicit recommendation mappings, while retaining full-catalogue discovery.
5. Make recommendation ordering advisory. Model genuine prerequisites separately at course level.
6. Verify that learners can enrol directly in any eligible course without track registration.
7. Verify that course certificates issue independently and no track certificate or track-completion gate is introduced.
8. Add regression tests proving cohort track assignments, tutor scope, cohort course/lesson access and historical records are unchanged.
9. Update API contracts, frontend flows, schema/migration plans and this documentation together.

## 9. Release and migration safeguards

This document authorises the product direction and documentation reconciliation only. It does not authorise a live database mutation, migration application, deployment, destructive conversion or deletion.

Do not implement the global-track transition until live schema access is available and the compatibility plan, migration, rollback and regression tests have been reviewed. Preserve the existing production state until that work is separately approved.

## 10. Acceptance criteria

- A learner can enrol in a published eligible course without selecting or joining a track.
- A learner can enrol in courses from multiple tracks.
- Selecting a career path changes recommendations, not permissions or enrolments.
- The catalogue continues to show eligible courses outside the selected career path.
- Tracks group courses and do not have learner enrolment/completion state.
- Recommendation order does not act as an implicit prerequisite.
- Each course independently controls its completion and certificate eligibility.
- No track-wide certificate or mandatory track completion exists.
- Existing cohort tracks and their access/tutor rules continue to work unchanged.
