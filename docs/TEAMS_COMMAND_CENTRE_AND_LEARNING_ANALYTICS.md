# Learnora Teams — Command Centre and Learning Analytics Specification

**Status:** Product-owner-confirmed direction; implementation and data-source verification in progress  
**Confirmed:** 2 December 2026  
**Repository:** `Obikpe/Learnora-ME`  
**Application:** `frontend-team/`  
**Boundary:** Internal Learnora Teams workspace only. This is not the customer organisation portal.

## 1. Product intent

Learnora Teams is the internal command centre for operating the Learnora learning platform and its content, customer-engagement and AI-assisted production workflows. The interface must feel like a polished, high-quality SaaS operations product: information-dense without clutter, responsive, accessible, fast, and consistent across the workspace.

The dashboard is the central overview, not a decorative landing page. It should provide platform-wide operational visibility, meaningful KPIs, trends, charts, alerts and drill-down paths. Staff permissions determine which data and actions are visible; backend authorisation remains authoritative.

Do not display invented, sampled or hard-coded business metrics as though they are live. If a metric has no verified API/data source, show a clear unavailable/not-yet-instrumented state and link to the relevant workspace where possible.

## 2. Dashboard information architecture

The dashboard should support a selectable reporting period (default: last 30 days), comparison with the preceding equivalent period, and clear timezone/date boundaries. Filters should include date range and, where supported by actual data and permissions, course, track, organisation, cohort, learner segment and publication status.

### Platform overview KPIs

Show only metrics returned by verified backend aggregates:
- Total registered learners and active learners for the selected period.
- New registrations and verified accounts.
- Enrolments and active learning participation.
- Published courses, courses in draft/review and available learning tracks.
- Lessons started, lessons completed and completion rate.
- Assessment attempts, pass rate and average score where assessment data supports it.
- Learners at risk of disengagement based on a documented inactivity rule.
- Support/organisation enquiries, AI-handled conversations, human handoffs and open cases once the engagement workflow is implemented.

Each KPI must define its numerator, denominator, time window, exclusions and data freshness. Distinguish lifetime totals from period activity.

### Dashboard visualisations

Provide a purposeful set of charts, not chart decoration:
- Learner registrations and active learners over time.
- Enrolment and course-completion trends.
- Learning funnel: enrolled → course started → lesson started → course completed.
- Lesson completion distribution and progression by course/module.
- Drop-off hotspots: lessons with the largest eligible learner exits or non-progression.
- Assessment performance and difficult questions, where question-level evidence exists.
- Course/track comparison with sample size and reporting period.
- Recent operational activity and alerts.

Charts must expose accessible labels/tooltips and link to the underlying filtered records. Do not infer a learner has dropped out merely because their last event is old; label inactivity thresholds and distinguish confirmed exits from inactivity-based risk.

## 3. Course and lesson drill-down

Navigation hierarchy is Track → Course → Module → Lesson. A staff member should be able to click a course from the dashboard or course library and see:
- Course summary: enrolled learners, learners who started, currently active, completed, completion rate, median/average time to completion only where measured reliably.
- Module-by-module progression and lesson completion.
- Learner list with status, last meaningful activity and completion evidence, subject to role permissions.
- Course timeline and enrolment trends.
- Assessment outcomes and attempts.

Clicking a module reveals its ordered lessons and per-lesson funnel. Clicking a lesson reveals:
- Number of eligible learners assigned/enrolled.
- Number who opened/started the lesson.
- Number who met the explicit lesson-completion rule.
- Number who passed or completed associated practice/assessment, where applicable.
- Completion percentage with a clearly stated denominator.
- Video playback evidence (started, milestones, completed) only when event telemetry supports it; opening a lesson must not be represented as watching its video.
- Time-to-completion distribution only if timestamps and session semantics support it.
- Learners who started but did not complete, and their last meaningful event, subject to permissions.
- Assessment question analysis where available.

A course or lesson detail must preserve filters and provide a clear route back to the dashboard.

## 4. Learning friction and drop-off analysis

The platform should identify where learners most often stop progressing. Use event-based evidence with a documented definition:
- Lesson abandonment: learner started a lesson but did not meet its completion condition within the configured observation window.
- Progression stall: learner completed a lesson but did not begin the next required lesson within the configured period.
- Course inactivity: learner has no qualifying learning activity for the configured number of days while still enrolled and eligible.
- Assessment friction: question or assessment with unusually high incorrect/failed attempts, only when sample size is sufficient.

For every hotspot show affected learners, eligible population, percentage, sample size, observation window and comparison baseline. Apply a minimum sample threshold to avoid misleading conclusions on small cohorts. Surface likely friction points (for example lesson length, confusing assessment, media playback failures) as hypotheses, not established causes, unless direct evidence exists.

## 5. Telemetry and metric integrity

Before presenting the analytics as live, audit current learner progress and assessment event writes and identify the authoritative records, completion rules and timestamp semantics. Prefer append-only or otherwise auditable event records for starts, progress milestones, completion and assessment attempts; derive aggregates from verified events and existing canonical progress records without double counting.

Required event dimensions where legally and technically appropriate:
- learner and enrolment identity;
- course, module and lesson identifiers;
- event type and server-recorded timestamp;
- progress position/milestone for media where available;
- source/client and event idempotency key;
- completion evidence and assessment attempt reference.

Do not store unnecessary personal data in analytics events. Enforce tenant/organisation boundaries and staff permissions in the backend. Analytics must not expose learner records to staff who lack the relevant scope. Use UTC for storage and an explicitly selected display timezone for reporting.

Metrics must handle repeat attempts, re-enrolments, archived content, deleted/deactivated accounts, duplicate events, offline retries and changes to course structure. Preserve historical references if a lesson is renamed or reordered.

## 6. AI and organisation engagement workspace

The broader Teams navigation will include:
- AI-first enquiry inbox: the Teams AI is the first contact for inbound organisation enquiries, captures needs and answers within approved knowledge.
- Human handoff: when the organisation is ready or the AI needs human judgement, transfer the full conversation, collected requirements, summary and suggested next action to an appropriate staff/team queue. The handoff must be visible, acknowledged and auditable.
- Organisation onboarding / AI Builder: gather organisation details and generate a structured onboarding/requirements document or proposal for staff review and correction. AI output remains a draft until a human approves it.
- AI reports: conversation summaries, needs analysis, generated-document status, outstanding questions, risks, decisions and next actions. Reports must distinguish source facts from AI inference.
- Staff operations: assignments, queues, review states, notifications, activity history and access controls.

These are internal Teams capabilities. They do not make Teams the public organisation portal and do not grant customer organisations internal staff access.

## 7. Visual and interaction direction

- Premium, calm, professional SaaS visual language with a strong typographic hierarchy.
- A persistent, well-organised navigation system with clear active states and role-aware sections.
- Dashboard cards with clear labels, values, trend context, and definitions; avoid meaningless decorative gradients.
- Charts with consistent scales, legends, accessible tooltips and empty/loading/error states.
- Global search and contextual filters where backed by real data.
- Responsive layouts for desktop, tablet and mobile; tables become usable stacked rows on narrow screens.
- Clear notification, task, review and handoff states.
- Skeleton loading, retryable service errors and meaningful empty states.
- Keyboard access, visible focus, semantic headings, sufficient contrast and reduced-motion support.
- Avoid showing controls that are not wired to a real action.

## 8. Delivery and acceptance gates

1. Audit the existing backend endpoints, schema and learner event writes; produce a metric-to-source map.
2. Document approved metric definitions and any required additive telemetry/schema changes.
3. Build the dashboard shell and chart components with honest unavailable states until live endpoints exist.
4. Implement backend analytics aggregates with strict staff permissions and tenant scoping.
5. Build course → module → lesson drill-downs using real data.
6. Add friction/drop-off analysis only after event coverage and minimum-sample rules are verified.
7. Add AI engagement inbox, handoff, organisation AI Builder and AI reports as separately permissioned workflows.
8. Test calculations against fixture scenarios including duplicate events, repeat attempts, archived courses, re-enrolments, missing telemetry and restricted staff roles.

No production migration, deployment, public release, destructive data operation or secret change is authorised by this specification.

## 9. Implementation snapshot — 2 December 2026

Committed to `main` in source:
- The Analytics navigation item is labelled **Dashboard** and is a primary platform section.
- The dashboard presents eight existing live KPIs, catalogue comparisons, current active/completed enrolment status and daily 30-day trends for learner registrations, active learners and lesson completions.
- The dashboard exposes metric definitions and warnings when trend source samples reach their 10,000-record caps.
- A new platform-wide learning-friction endpoint ranks published lessons by the share of started learners who do not have a completed progress record. It requires at least five started learners per lesson and returns counts only, not learner identities.
- Dashboard hotspot rows link directly to lesson analytics.
- Course library cards link to course analytics. Course performance returns published lesson progress counts even when a course has no enrolled learners.
- The lesson view shows eligible learners, started, completed, not-started and started-but-not-completed counts, plus a staff-only review list with saved progress percentage and last-accessed timestamp.

Important implementation boundaries:
- Course-level counts use the latest active/completed enrolment per learner. The lesson denominator is learners with an active or completed enrolment in that course.
- A start is inferred from the existence of a saved `learnora_lesson_progress` record. Completion is an explicit `completed=true` state. Neither proves video watch-time.
- Started-but-not-completed is a progression-friction signal, not a confirmed dropout. The platform hotspot ranking uses a minimum of five started learners but does not yet classify time-based stalls. Historical inactivity windows and event-level video/lesson telemetry remain outstanding.
- Trend charts are sampled from existing source records and may cap at 10,000 rows. The friction endpoint scans up to 500 published courses and 10,000 progress rows. Both endpoints report cap warnings. These are suitable as an initial operational view, not an exact high-scale reporting warehouse.
- Dashboard overview and friction endpoints require `platform.analytics`. Course drill-down retains `courses.view`. Lesson-level learner identities are only returned by the course-performance endpoint to authorised staff.
- Daily trend labels are UTC. The dashboard currently uses a fixed 30-day period; selectable date ranges and comparison periods remain outstanding.

**Verification status:** The latest changes have been pushed to `main`. Production checks and security workflows must complete successfully on the final commit before these changes are considered verified. No deployment or production migration was performed.

## 10. Workspace-wide Pheonix copilot — implementation alignment

PD-014 establishes Pheonix as a persistent AI copilot across authenticated Teams pages. The command centre and analytics page provide only non-personal summary context to the copilot in the current implementation. The copilot may explain supplied metrics and prepare a draft briefing, but it must disclose the data window, sampling caps and source limitations already returned by the page.

The copilot must not turn a client-supplied summary into a claim of independently verified live data. Future server-side context providers must reuse the underlying analytics endpoints and their permission checks; they must not broaden the assistant's data access. Proactive alerts, event-driven refresh and durable reports remain separate implementation work.
