# Learnora Teams — Product Experience Rebuild

**Status:** Approved implementation direction; detailed UX and implementation plan
**Reviewed:** 1 December 2026
**Repository:** `Obikpe/Learnora-ME`
**Application:** `frontend-team/`
**Authority:** `docs/PRODUCT_DECISIONS.md`, especially PD-002, PD-003, PD-006 and PD-008

## 1. Product purpose

Learnora Teams is the private internal workspace used by authorised Learnora staff to operate the platform and, as its primary production responsibility, create, develop, review, render, accept and publish learning content. It is not the learner website, a customer organisation portal, or an independent tutor workspace.

The existing Teams application is a functional starting point, not an accepted final product experience. Its current generic operations dashboard, broad navigation, basic sign-in screen and separately surfaced AI pages do not yet communicate or support the intended AI-assisted course-production workflow as one coherent product.

The rebuild must make the course-production lifecycle the centre of the experience while preserving role-based access to legitimate platform operations.

## 2. Product boundaries and invariants

- AI-assisted course and lesson production, production review, acceptance and publication belong to authorised Learnora Teams staff.
- Learnora ME remains the customer-facing learner discovery and learning-delivery application. It consumes accepted/published content; it does not expose internal production tools.
- Customer organisation staff, cohort tutors, independent tutors and learners do not receive internal AI-production access by virtue of their customer role.
- Backend permission checks remain authoritative. Hiding a link or route is not access control.
- Preserve the canonical hierarchy: Track → Course → Module → Lesson. Courses may be standalone or linked to tracks.
- AI output remains a private proposal/draft until an authorised staff member reviews and explicitly accepts it. Publishing remains a separate permission-gated action.
- Keep existing AI gateway/profile configuration, Course Studio APIs, renderer and media architecture. Do not hardcode model IDs or expose provider credentials in the browser.
- Do not create fabricated activity counts, job status, course records, provider health, staff identities or testimonials. Clearly distinguish unavailable data from zero.
- No deployment, live migration, destructive content change, or production record mutation is authorised by this UX rebuild.
- Continue using the current Next.js, React, Tailwind and Lucide stack unless a documented technical reason requires otherwise.

## 3. Primary staff journeys

### 3.1 Sign-in and session
1. Staff opens the private Teams URL and sees a clearly branded internal sign-in experience.
2. Staff signs in using the existing internal staff authentication endpoint and HttpOnly cookie.
3. The server returns the staff identity, active status, roles, teams and permissions.
4. The application routes the staff member to the first workspace they are authorised to use, not a hard-coded universal dashboard.
5. Session restoration, expiry, sign-out, access-denied, unavailable-service and retry states are clear and safe.
6. No learner/public login fallback is permitted. Staff identity remains a separate trust boundary.
7. Password reset or account recovery UI may only be exposed when a matching secure backend workflow is confirmed. Never show a decorative/inert "Forgot password" link.

### 3.2 AI course production
1. Start a production project by entering a course brief or selecting a saved draft.
2. Define audience, level, prerequisites, learning outcomes, constraints and optional track relationship.
3. Generate a structured curriculum proposal through the existing AI profile/gateway.
4. Inspect, edit, reorder and regenerate modules/lessons without losing approved edits.
5. Generate lesson production packages containing the teaching script, concise learner notes, practical activity, knowledge checks, scene plan and fact-check notes.
6. Review and edit packages, with clear version/revision state and generation errors.
7. Accept lesson packages into a private course draft only after human review.
8. Render videos asynchronously; show queue, progress, per-lesson state, retryable failures, preview and media readiness.
9. Upload permitted human-produced lesson media through the same supported media-management experience.
10. Run a pre-publication checklist covering curriculum completeness, lesson content, assessments, video playback, storage and permissions.
11. Publish only after all backend validations pass and the staff member has `content.manage`.
12. Show the resulting published course and its relationship to the learner-facing catalogue.

The UI must not imply that a prompt submission has completed generation, that a queued job is a completed render, or that a private draft is published.

### 3.3 AI operations
Authorised platform administrators need a distinct operational workspace for:
- AI profile/provider readiness and live connection tests;
- provider/model configuration through the existing profile service;
- usage, failures, latency and quota information where the backend actually provides it;
- renderer/storage readiness and actionable configuration guidance;
- generation/render job observability and recovery controls where supported.

AI operations is not the course authoring surface. Course creators should not have to understand provider configuration to produce a course.

### 3.4 Other internal operations
Retain legitimate staff operations (people/access, learning content, tracks, learners, analytics, security and notifications) but group them by task and permission. Do not expose unrelated or unimplemented destinations as if they were ready. Each destination needs a coherent page title, breadcrumb, empty/loading/error/permission state and mobile layout.

## 4. Information architecture

Primary navigation should be grouped rather than presented as one undifferentiated list:

- **Production:** Overview, Course Studio, Production queue, Course library, Tracks, Lesson/content library.
- **Platform operations:** People and access, Learners, Analytics, Notifications.
- **Administration:** AI operations, Security, Settings, and any commerce/creator/organisation tools only when the corresponding product scope and permission are active.

The Course Studio should be the most prominent workflow entry. The default landing page should be role-aware:
- Staff with course-production permission land on a production-oriented overview.
- Staff without course-production permission land on their first permitted operational workspace.
- Platform administrators may see production plus platform health and administration summaries.

Do not infer permissions from role labels alone when a backend permission endpoint or explicit permission data is available. Keep server-side checks on every protected operation.

## 5. Visual and interaction direction

- Preserve Learnora's dark graphite surfaces and restrained warm-gold accent, but make the interface feel like a focused professional production application rather than a collection of generic admin cards.
- Use a clear persistent workspace frame, compact but readable navigation, strong page hierarchy, useful contextual actions and consistent breadcrumbs.
- Make AI production status visible as a workflow: Brief → Curriculum → Lesson packages → Review → Rendering → Publication.
- Use tables, timelines, queues, structured editors and review panels where they fit the task; do not force every page into identical card grids.
- Support desktop-first production work while keeping all critical tasks usable on mobile and tablet.
- Provide accessible labels, keyboard navigation, visible focus, meaningful status text and reduced-motion support.
- Confirm destructive or irreversible actions; explain the consequence before the final action.
- Every asynchronous operation needs pending, success, recoverable failure and retry states. Preserve form/editor state when a network call fails.
- Avoid dead buttons, decorative links, placeholder counts, generic success messages and unexplained technical jargon.

## 6. Authentication and access acceptance

- Login calls only `/api/internal/auth/login`; current staff session is restored only through `/api/internal/auth/me`.
- Logout calls the internal logout endpoint and clears client caches/session state even when the network request fails.
- Session checks must not redirect while a valid session restoration is still pending.
- Expired or revoked sessions return to sign-in with a useful, non-sensitive explanation.
- A staff account that is inactive, deactivated, or missing the required permission is denied by the backend.
- No access token, cookie value, provider key, service-role key or internal prompt is rendered into page content, logs or browser storage.
- Test direct URL access and direct API access for every restricted workflow, including a non-production staff role, a staff member with generation permission only, and a staff member with publication permission.

## 7. Delivery plan and exit criteria

### Phase A — Product frame and access
- Rework the login experience around the actual internal staff session contract.
- Rework the application shell, grouped navigation, breadcrumbs, account/session affordances and responsive mobile navigation.
- Add a role/permission-aware landing experience with real data and useful failure states.
- Verify route access and session restoration without changing the authentication model unnecessarily.

### Phase B — Production workspace
- Make Course Studio the primary workflow and connect it coherently to the course library, lesson packages, review and publication.
- Provide a clear production queue and per-job/per-lesson state using existing backend capabilities.
- Remove duplicate or confusing entry points and ensure that staff can resume a production project.
- Improve editing, validation, save feedback, error recovery and responsive usability.

### Phase C — AI and media operations
- Integrate provider/profile readiness, live tests, usage/health data and renderer/storage readiness into a clear administrator-only operational area.
- Surface exact missing prerequisites without displaying secrets.
- Verify end-to-end AI generation and rendering only after approved live schema and infrastructure prerequisites are configured.

### Phase D — Whole-workspace acceptance
- Audit every Teams route and nav item for purpose, permission, data source, empty/loading/error state and responsive behaviour.
- Test login/logout/session expiry, staff role combinations, direct route/API denial, curriculum generation, lesson-package generation, revisions, acceptance, rendering, media preview and publication.
- Run the existing full CI checks and browser-based acceptance where available.
- Keep production deployment separate and wait for explicit release authorisation.

## 8. Known current-state gaps to address

The 1 December 2026 source review found:
- The login page is a minimal email/password form and does not communicate the internal production workspace or provide a complete set of recovery/session states.
- The home page is a generic operations dashboard with staff/departments/teams counts, rather than an AI-production-oriented staff landing experience.
- The sidebar presents a long flat list of destinations and its non-platform role filter hides some useful production/AI destinations without explaining the access model.
- The shell has a fixed desktop sidebar and a basic mobile menu; page context, account identity and production status are not consistently surfaced.
- Course Studio and AI operations exist as separate pages, but the broader production lifecycle is not yet presented as one coherent journey.
- Some pages independently perform their own `teamMe` check, while a global session guard also restores the session. This creates duplicated loading/auth logic and inconsistent failure handling.
- Current staff login is backed by the separate internal auth API and HttpOnly cookie; do not replace it with a public auth provider or browser-stored bearer token as part of the UI rebuild.
- The current idle timeout is a product/security behaviour and must not be silently changed while redesigning the shell.

These are source-level observations, not a live production/browser audit. The next implementation must verify the actual route/API contracts before changing authentication or adding workflows.


## 9. Implementation update — 1 December 2026

The first Phase A implementation pass has been committed to `main`:

- Added the approved Teams product-experience rebuild specification before changing the application.
- Reworked the sign-in page with clear internal-staff positioning, accessible password visibility control, busy/error states and safe guidance for account recovery. No inactive password-reset link was added because the internal auth router currently exposes login, logout and session-me endpoints, not a password-reset flow.
- Reorganised the sidebar into Course production, People and Platform groups. AI Course Studio is now included for the `learning_curriculum` role as well as platform administrators; AI Operations remains restricted to platform administrators in the navigation.
- Reworked the overview around the production lifecycle and the AI Course Studio entry point. Any displayed counts come from live API responses; unavailable data is labelled unavailable rather than shown as zero.
- Normalised the `/api/internal/auth/me` response in the Teams API client. The backend returns the staff context under `staff`; several Teams pages expected role and identity fields at the top level. That response-shape mismatch meant the frontend could treat a signed-in staff member as having no roles, which could hide Course Studio and produce inconsistent access presentation.
- Isolated the in-memory/session API cache when a new staff session is established.
- Improved session restoration so a transient network/server failure does not automatically clear the staff session and send the user back to login. A retryable workspace notice is shown instead; a confirmed 401 still returns the user to sign-in.
- Added an explicit production-stage indicator to Course Studio and removed an unsupported hard-coded assertion that the renderer secrets are definitely missing. The UI now explains that GitHub Actions secret values cannot be verified from the browser.

The implementation is still in progress. GitHub Actions runs for the latest commits are queued/in progress at the time of this update; no successful final CI result is claimed yet. No Vercel deployment, Supabase migration, live content change or production configuration change was performed as part of this rebuild.
