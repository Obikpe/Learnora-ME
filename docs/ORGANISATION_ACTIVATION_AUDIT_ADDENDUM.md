# Organisation Activation Audit — Second-Pass Addendum

**Status:** Second audit pass complete; no remediation or production changes made  
**Audit date:** 2 December 2026  
**Scope:** Cohort tutor isolation, corporate team isolation, email-token abuse/concurrency, payment integration and contract/provisioning integrity  
**Method:** Read-only source review, read-only live Supabase catalogue/permission inspection, and review of existing test coverage

## 1. Executive summary

This pass confirms that the current team workspace boundary is comparatively strong, but the tutor model does not meet the required track-scoped access model.

The most important new finding is that the organisation role `instructor` receives broad organisation-level course and content permissions. Course APIs scope instructors to their organisation, but not to assigned tracks or learners. In addition, the existing tutor assignment is stored per learner/course, not per track, and both the API and database trigger accept any active organisation member as a tutor rather than requiring an active instructor role.

The email-verification system has useful secure primitives (high-entropy tokens, SHA-256 token hashes, unique token-hash index, expiry and service-role-only database access). However, the shared persistent rate limiter is only called from login paths. Registration and resend-verification do not use it, creating an email-abuse and account-creation throttling gap. Verification also updates the user before marking the token used, with token-consumption errors swallowed; the account-state compare-and-set reduces duplicate successful activation, but this is not a reusable atomic single-use challenge design for the new enquiry flow.

No payment provider integration, payment webhook route, payment ledger table or slot-inventory table was found in the reviewed repository/live public schema.

The legacy activation path is a sequence of independent database REST calls. It marks the contract active before enabling the organisation, linking the prospect as owner, updating the request and lifecycle, and writing audit evidence. A failure midway can leave a partially activated organisation and make a normal retry fail. The signature record also does not bind the signer's acknowledgement to a specific immutable contract-version ID or content hash.

## 2. Cohort tutor and track isolation

### F-12 — Instructor role is organisation-wide for course and content operations

**Priority: High — Access-control mismatch**

**Evidence**

- The live `learnora_organisation_role_permissions` mapping grants `instructor`:
  - `courses.view`
  - `courses.create`
  - `courses.update`
  - `content.manage`
  - `assessment.manage`
  - `certificates.manage`
  - `analytics.learners`
  - `analytics.courses`
  - `progress.view`
- `backend-python/routers/courses.py:519` lists courses using the caller's organisation context. For non-platform users it filters by `organisation_id`, not by track or tutor assignment.
- `backend-python/routers/courses.py:963` allows `courses.create`; `backend-python/routers/courses.py:1133` allows `courses.update`.
- `backend-python/routers/courses.py:455` checks only that the course belongs to the caller's organisation.
- `backend-python/routers/course_content.py:853`, `:915`, `:1169` and `:1245` protect module/lesson creation and editing with `content.manage`. The helper at `:203` checks organisation ownership, not a tutor's track assignment.

**Impact**

An instructor can view and, subject to route-level content rules, create or edit courses and course content across their organisation, even when the instructor is only supposed to tutor one assigned track. This is broader than the requested cohort tutor workspace. It is not an identified cross-organisation leak, but it violates least privilege inside the tenant and could expose unrelated cohort/course information.

**Required remediation**

- Introduce a track-scoped tutor authority model. Resolve the tutor's active track/cohort assignments on every tutor request.
- Remove broad `courses.create`, `courses.update` and `content.manage` from the standard tutor role unless a separate, explicitly approved content-authoring role is intended.
- Separate content authoring from tutoring, grading, and learner-progress visibility.
- Require explicit track/cohort/learner scopes for analytics, assessment, progress and certificate operations.
- Add negative tests for a tutor attempting to read or edit another track's course, learners, progress, assessments and certificates in the same organisation.

### F-12A — Organisation instructors can create Learnora-owned global courses

**Priority: High — Platform content boundary**

**Evidence**

- The live permission map grants `instructor` the `courses.create` permission.
- `backend-python/routers/courses.py:963` protects course creation with `courses.create`.
- The `CreateCourse` model defaults `ownership="learnora"` and `status="draft"`.
- The creation route allows `ownership="learnora"` when `organisation_id` is null, but does not require a platform-admin role for that branch. It then inserts the course.
- The database has no additional `learnora_courses` trigger restricting global Learnora-owned course creation to platform actors.

**Impact**

An organisation instructor can submit a Learnora-owned course with no organisation ID. This crosses the boundary between organisation content and the global Learnora catalogue.

**Required remediation**

Require a platform-admin role for all Learnora-owned course creation and ensure organisation roles can create only organisation-owned courses within their own tenant. Enforce the same ownership rule in a database constraint/trigger or a narrowly scoped database function, not only in the route.

### F-12B — Course create/update can bypass the separate publish permission

**Priority: High — Permission bypass**

**Evidence**

- The live permission map grants instructors `courses.create` and `courses.update`, but not `courses.publish`.
- `backend-python/routers/courses.py:963` accepts `status` in the create payload and validates it against `draft`, `published`, and `archived`; it does not require `courses.publish` when the requested status is `published`.
- `backend-python/routers/courses.py:1133` allows updates using `courses.update`. The update handler at approximately `:1220` accepts `payload.status` and writes the new status directly.
- A separate `POST /{course_id}/publish` route exists at approximately `:1287` and requires `courses.publish`, but the create/update paths can bypass it.

**Impact**

An instructor without the publish permission can publish an organisation course by setting `status="published"` during creation or update. This bypasses the intended separation between editing and publishing.

**Required remediation**

- Do not accept `published` as a status transition in generic create/update routes unless the caller separately holds `courses.publish`.
- Route publication through one shared publish service that performs readiness checks, permission checks, audit logging and notifications.
- Add tests proving an instructor can draft/edit within their permitted scope but cannot publish without `courses.publish`.

### F-13 — Tutor assignment is per learner/course, not per track

**Priority: High — Product/authorisation model gap**

**Evidence**

- The live table inventory contains `cohort_member_course_assignments.tutor_user_id`; no dedicated cohort-track tutor assignment table was identified.
- `backend-python/routers/cohort_learning.py:328` assigns a tutor to one learner/course assignment.
- `backend-python/routers/cohort_learning.py:783` exposes `/api/instructor/me/assignments`, which returns active course assignments where `tutor_user_id` equals the current user.
- The instructor endpoint filters those assignments to organisations where the user has an active `instructor` membership. It does not create a track-wide tutor assignment or list all learners in an assigned track independently of course assignments.
- `backend-python/tests/test_cohort_learning_access.py` tests learner access to assigned courses/lessons and progress writes; it does not test instructor isolation across tracks.

**Impact**

The current data model cannot express the intended relationship cleanly: a tutor is responsible for a specific track in a cohort and can access only the learners assigned to that track. Instead, the tutor receives only individual course/learner assignment rows. This may omit learners who belong to the tutor's track but do not yet have a course assignment.

**Required remediation**

Create an explicit, auditable cohort-track tutor assignment with organisation, cohort, track, tutor user, status, assigning actor and effective dates. Decide whether multiple tutors per track are permitted and how reassignment/history works. Every tutor-facing list and detail endpoint must derive learners through the assigned cohort and track, not from organisation membership alone.

### F-14 — Tutor assignment accepts any active organisation member

**Priority: Medium — Data integrity**

**Evidence**

- `backend-python/routers/cohort_learning.py:353` checks only that the proposed tutor has an active membership in the same organisation.
- The live database trigger `validate_cohort_member_course_assignment()` repeats the same check: active `organisation_members` row in the same organisation. It does not require `role = 'instructor'`.
- The assignment trigger correctly validates learner membership, fixed track, cohort, published course and course-to-track assignment. Its tutor-role check is the missing condition.

**Impact**

A learner, owner or other non-instructor can be saved as the tutor on a course/learner assignment. The instructor dashboard subsequently filters to users with an instructor role, so these assignments may become invisible to the intended tutor workflow. A later role change could also make historical assignments appear without a deliberate tutor assignment action.

**Required remediation**

Require an active instructor membership in the same organisation in both the API and database validation path. When a member loses instructor status, define whether their assignments are automatically suspended or must be reassigned. Keep the track-level assignment as the source of tutor authority.

## 3. Corporate team workspace isolation

### Positive finding — Team workspace access is resource-scoped

**Evidence**

- `backend-python/routers/organisations.py:1039` requires an active organisation membership before exposing a team workspace.
- A non-owner/non-admin must also have an active membership in the specific team.
- The workspace's `can_manage_team` flag is granted to team leads/managers, the explicitly assigned team manager, or organisation owners/admins.
- `backend-python/routers/organisations.py:963` restricts team leads/managers to adding ordinary members; only organisation owners/admins can grant lead/manager roles through that workspace path.
- `backend-python/routers/organisation_teams.py:124` validates active team, organisation scope and active organisation membership before adding a member.
- The live `learnora_validate_org_relationships()` trigger checks that active team members and team managers belong to the same organisation.
- `backend-python/tests/test_organisation_team_membership.py` covers cross-organisation membership rejection, invalid roles, inactive organisations and valid membership.

**Assessment**

No direct cross-organisation team-membership bypass was identified in the inspected paths. The team workspace is a useful foundation for corporate workspaces.

**Remaining design concerns**

- Two team-management paths exist: the team-workspace routes in `organisations.py` and the organisation-team API in `organisation_teams.py`. Their authorisation models differ (team-role authority versus organisation-level permission). Keep both aligned or consolidate them before introducing new corporate templates.
- Revalidate team membership and team status on every data endpoint, not only when loading the workspace shell.
- Team membership must never grant access to organisation-wide learner, HR or analytics data unless a separate permission explicitly allows it.
- Add negative tests for a team member reading another team's resources, a former member using an old session, and a team lead attempting to promote another member.

## 4. Email verification and abuse controls

### F-15 — Registration and resend-verification are not using persistent rate limits

**Priority: High — Abuse prevention**

**Evidence**

- `backend-python/routers/auth.py:555` defines the shared database-backed rate-limit helpers.
- The helper calls are used by the login path around `:2370` and failed login recording.
- No `_limited` or `_record_failure` call is present in the `register` route (`:2899`), `verify_email` route (`:3133`) or `resend_verification` route (`:3492`).
- Registration creates a pending user, inserts a verification token and attempts email delivery.
- Resend invalidates outstanding tokens, creates a new token and sends another email.
- The live token table has a unique index on `token_hash`, an expiry index and a user index. The rate-limit table is backend-only, and the existing rate-limit RPC functions are executable by `service_role`, not `anon` or `authenticated`.

**Impact**

An unauthenticated caller can repeatedly trigger registration/resend flows without the persistent limiter used for login. This can generate unwanted emails, create pending account records and consume provider quotas. It is especially important not to copy this omission into the public organisation enquiry/confirmation flow.

**Required remediation**

- Apply server-side limits to registration, verification resend and enquiry confirmation, using separate purpose-specific hashed buckets.
- Rate-limit sends by normalised email/enquiry and IP, with resend cooldowns and daily ceilings.
- Keep response messages generic to avoid account enumeration.
- Make rate-limit checks and increments atomic and fail closed for the new high-risk confirmation flow.
- Add tests for concurrent requests, cooldowns, expiry, resend supersession and provider failure.

### F-16 — Existing verification token consumption is not an atomic single-use operation

**Priority: Medium — Token lifecycle robustness**

**Evidence**

- `verify_email` reads the token where the hash matches and checks `used_at` in application code.
- It changes the user from `sub_status='pending'` using a conditional update, then updates the token's `used_at` by token ID.
- The token-consumption update and invalidation of other tokens swallow exceptions.
- The account-state conditional update reduces the chance of two requests both activating the same pending user, but the token itself is not consumed atomically with the state transition.

**Impact**

This is not evidence of a demonstrated account-takeover exploit in the current user-bound flow. It is, however, weaker than the single-use guarantee required for enquiry-bound email confirmation, where no user-account state transition exists to act as a second guard.

**Required design**

Implement enquiry challenge consumption as a database transaction/RPC or equivalent atomic compare-and-set: match the token hash, purpose, enquiry, expiry and unused state; mark it consumed exactly once; and return the enquiry identity only to the winning request. Never return or log raw tokens.

## 5. Payment and onboarding-slot integration

### F-17 — No payment provider or webhook implementation was identified

**Priority: Release blocker for payment-gated activation**

**Evidence**

- Repository search found no Paystack, Flutterwave, payment-reference verification, transaction-verification or webhook implementation.
- The reviewed backend route inventory has no organisation payment-intent or payment-webhook router.
- Live public-schema inspection found no payment, invoice, webhook-event or onboarding-slot table.
- The legacy activation route relies on contract signature and staff approval; it does not independently verify payment.

**Impact**

The platform currently has no auditable technical source of truth for whether the organisation paid the agreed amount. A frontend success redirect or uploaded receipt alone would not be sufficient evidence.

**Required design**

Choose the provider and define server-side verification, amount/currency matching, merchant account, transaction uniqueness, webhook signature verification, idempotency, reconciliation, refunds, disputes, delayed settlement, duplicate callbacks and recovery. Payment status must be derived from provider verification/webhook evidence, not a client-supplied boolean.

The onboarding slot is a separate business resource. Define slot inventory, reservation, expiry/release, concurrency and the staff authority to confirm it. Do not assume the existing organisation resource-capacity reservation table is an onboarding-slot scheduler.

## 6. Contract signature evidence and provisioning

### F-18 — Contract signature is not bound to a specific immutable version

**Priority: High — Commercial evidence integrity**

**Evidence**

- `backend-python/routers/commercial.py:275` loads the latest contract version, checks that it is approved and records the signer's name/title and acknowledgement time on the contract.
- The update records `signed_by_user_id`, `signed_at`, `signature_name`, `signature_title` and `signature_acknowledged_at`, but not the exact `version_number`, version ID or content hash acknowledged.
- The live `learnora_contract_versions` schema has a version number and document URL but no signed-content hash or signature-version reference.
- No immutability trigger was found on contract versions, contracts or contract entitlements.

**Impact**

The database evidence does not independently prove which exact document revision the representative acknowledged. The latest-version lookup is not a durable cryptographic binding between the signature record and the signed content.

**Required remediation**

Before using this contract flow for PD-013, bind signature evidence to a specific approved version ID and immutable document/content hash, store signer identity and timestamp, and prevent signed versions from being overwritten. Amendments must create a new version and new signature evidence.

### F-19 — Legacy activation is multi-step, non-transactional and not safely retryable

**Priority: High — Provisioning consistency**

**Evidence**

- `backend-python/routers/internal_operations.py:398` updates the contract from `signed` to `active` first.
- It then separately sets `organisations.is_active=true`, updates the request status, creates/updates the prospect's organisation-owner membership, changes the prospect user role, upserts lifecycle state and attempts to write an audit event.
- These operations are independent Supabase REST calls; no transaction or idempotent provisioning job surrounds them.
- If a later step fails after the contract update, the contract may be active while the workspace, owner membership, request or lifecycle is incomplete. A normal retry then fails because the contract is no longer in `signed` state.
- The same route assumes the prospect portal user becomes the operational organisation owner.
- `backend-python/routers/internal_operations.py:58` creates an inactive organisation record during the legacy contract-preparation path, before contract signature/activation. That is an inactive stub, not a confirmed operational workspace.

**Impact**

Partial failures can leave inconsistent commercial and operational state that needs manual repair. The legacy flow also does not satisfy the new separate representative/operational-manager identity requirement.

**Required remediation**

- Do not reuse this route for PD-013.
- Create a dedicated slot-confirmation command and provisioning job with an idempotency key and explicit state machine.
- Atomically record slot confirmation and enqueue provisioning, then make each provisioning step resumable and idempotent.
- Keep the operational organisation inactive and inaccessible until required provisioning checks pass.
- Invite or explicitly link the operational manager; do not silently convert the pre-activation representative.
- Write audit events transactionally with each state transition and record failed/retried provisioning attempts.

## 7. Test coverage assessment

Existing tests provide useful coverage for:

- learner denial when a course or lesson is not assigned;
- cohort learner progress write restrictions;
- cross-course lesson assignment rejection;
- tenant-safe team membership and removal;
- team-assignment-based learner course access.

The inspected tests do not establish the required guarantees for:

- instructor access limited to assigned tracks and learners;
- rejection of non-instructor tutor assignments;
- course/content authorisation restricted to assigned tutor scope;
- team leads being unable to access another team's resources;
- registration/resend email rate limiting;
- atomic single-use enquiry confirmation;
- payment webhook authenticity and reconciliation;
- contract-version hash/signature binding;
- slot reservation concurrency;
- partial-failure recovery and idempotent organisation provisioning.

These should be explicit acceptance tests, not only manual QA.

## 8. Updated implementation order

1. Reconcile the migration-history drift from the first audit.
2. Fix the customer-writable contract-entitlement endpoint and legacy request-registration mismatch from the first audit.
3. Define and implement track-scoped tutor assignments; remove broad tutor content/course permissions and add negative tests.
4. Align and test the two corporate team-management APIs.
5. Add purpose-bound, enquiry-scoped email challenges with rate limits and atomic consumption.
6. Approve plan catalogue, payment provider, signature evidence model and onboarding-slot inventory.
7. Build the dedicated enquiry and AI consultation workflow.
8. Build the separate pre-activation portal, agreement and payment status.
9. Implement staff review, explicit Confirm slot and resumable idempotent provisioning.
10. Provision distinct cohort/corporate templates with versioned entitlements and server-side capacity/feature enforcement.

## 9. Audit conclusion

The corporate team workspace provides a sound starting point for team-scoped access, subject to keeping its two API paths aligned. The current instructor permission model does not meet the product requirement: it is organisation-scoped rather than track-scoped, and the tutor assignment schema is learner/course-based rather than track-based.

The existing email primitives are reusable only after adding purpose-specific throttling and an atomic enquiry challenge flow. Payment verification and slot confirmation do not yet exist. Contract signature evidence and activation orchestration need stronger version binding, idempotency and failure recovery.

No source code, database schema, production data, provider configuration or deployment was changed during this second audit pass.

---

## Remediation progress — 3 December 2026

The following source-level remediation has been committed for F-12 through F-14. This does not change the original audit evidence or mean that the live production database has been updated.

### F-12 — Instructor course/content scope

- Added a shared instructor scope resolver that reads explicit active cohort-track tutor assignments and verifies current instructor membership, cohort state, enabled track and active course links.
- Course listing is now filtered to courses on the instructor's assigned tracks.
- Course detail, metadata update, publish, archive and delete paths require the course to be within the instructor's assigned track scope.
- Course-content read and write guards now apply the same scope check.
- Generic organisation course creation is denied to instructors until a track-scoped creation workflow is available.
- The new scope is fail-closed when the assignment schema or membership cannot be verified.

### F-12A — Global Learnora course creation

- The generic course creation route now requires an explicit platform role for Learnora-owned courses.
- Organisation instructors cannot create Learnora-owned global courses through the generic route.
- The database-level global ownership constraint remains a separate hardening item; the current route-level guard is not described as database enforcement.

### F-12B — Direct publication bypass

- Generic course creation must start as a draft.
- Generic course updates reject a direct transition to published.
- The dedicated publish endpoint remains the route that requires courses.publish.

### F-13 — Track-level tutor model

- Added migration 20261203090000_cohort_track_tutor_assignments.sql and its rollback.
- Added organisation/cohort/track/tutor assignment, active/inactive state, assigning actor and timestamps.
- Added database validation for active instructor membership, cohort organisation and enabled track.
- Added list, assign and revoke endpoints. Additional-track and co-tutor assignments return explicit warnings and require confirmation before writing.
- The instructor access resolver now uses the dedicated track assignment table rather than per-learner tutor rows.
- The instructor workspace response now includes all active learners and published courses for assigned tracks, while retaining existing course-level progress details where per-learner course-assignment rows exist.

### F-14 — Tutor role validation

- The application assignment endpoint now requires an active organisation member whose role is instructor.
- The new migration adds a database trigger that applies the same requirement to new or updated per-learner tutor attribution and track-level assignments.

**Verification and release boundary:** Regression tests have been added for instructor scope, revoked membership, track/course state, tutor assignment confirmation, global course creation and publication guards. The new migration is included in the CI database rehearsal and rollback checks. The migration has not been applied to the live Supabase project, and the latest CI run must pass before these changes are treated as verified. Do not deploy the backend code until the migration is reviewed, migration-history drift is reconciled, and the migration is applied in the approved release sequence.

### F-15 — Registration and email verification rate limits

- Added purpose-specific persistent rate-limit buckets for individual registration, email-token verification and verification resend.
- Each flow checks an identifier bucket, identifier-plus-IP bucket and IP-wide bucket before account/token lookup or email delivery.
- Attempts are counted before downstream validation so repeated invalid submissions are also throttled.
- Resend keeps its generic account-existence response when throttled.
- The implementation uses the existing database-backed authentication rate-limit RPCs and fails closed if attempt recording is unavailable.
- Regression tests cover rate-key isolation, IP limits, registration/verification early rejection, generic resend behaviour and persistent-counter failure.

### F-16 — Verification token single-use claim

- Added a compare-and-swap update that claims a verification token only when its ID matches, used_at is still null and expires_at is still in the future.
- The database update is the single-use boundary, so concurrent requests cannot both claim the same token.
- A lost race or expired/used token returns a generic invalid-link response; database errors fail closed with 503.
- The previous best-effort token update after account activation was removed. The existing conditional pending-to-active user update remains.

**Still open:** Token claim and account activation are not yet wrapped in one database transaction/RPC. If account activation fails after the token is claimed, the user must request a new verification link. This is a recoverable availability issue rather than a reusable-token race.


## 10. Source revalidation — 3 December 2026

A follow-up review of current `main` found several remediation changes that post-date this audit. The original findings above are retained as historical evidence; their status must not be read as the current source state.

| Finding | Current source status | Evidence and remaining boundary |
|---|---|---|
| F-12 — Instructor organisation-wide course/content permissions | **Partially remediated in source; full closure pending** | `courses.list_courses` filters instructors to explicit active assigned course IDs; `get_course` and the generic module/lesson read/write/reorder routes call the course-scope helpers; tutor roster reads are track-assignment based. The 3 December follow-up adds explicit denial of instructor programme/path composition changes and prevents cross-organisation or organisation-owned course links in `learning_structure.py`, with regression tests. Remaining tutor-reachable assessment, project, progress, certificate and every secondary API surface still require a complete permission-path review and CI verification. |
| F-12A — Global Learnora course creation | **Source fix present; live DB guard unverified** | `courses.py` now calls `_require_learnora_ownership_authority(context)` for Learnora-owned courses. Organisation-owned courses require an organisation ID and tenant access. A database-level guard has not been confirmed in the current migration/live schema. |
| F-12B — Publish through generic create/update | **Source fix present** | Course creation now requires draft status through `_require_draft_course_creation`; generic updates reject direct publication through `_reject_direct_course_publication`. The dedicated publish endpoint remains the intended publication path. Regression-test status must be checked in CI. |
| F-13 — Track-level tutor assignment model | **Source and migration added; production application unverified** | `cohort_learning.py` now exposes track tutor list/assign/revoke routes and builds tutor rosters from active explicit assignments. Migration `20261203090000_cohort_track_tutor_assignments.sql` creates the assignment table and validation triggers. Unit tests are present in `test_cohort_track_tutors.py`. This does not prove the migration has been applied to production. |
| F-14 — Non-instructor tutor assignment | **Source and migration guard added; production application unverified** | The assignment route requires an active `organisation_members.role = instructor` membership. The migration adds database triggers requiring the same role for both track-level and legacy learner/course tutor assignments. Production enforcement depends on the migration being applied successfully. |
| F-16 — Registration/resend rate limiting | **Source fix present** | Registration and resend-verification now call the shared persistent email-flow rate limiter using identifier, identifier+IP and IP buckets. |
| F-17 — Verification token consumption | **Source fix present** | Verification now rate-limits by hashed token and uses `_claim_email_verification_token` to atomically compare-and-set an unused, unexpired token before activating the account. This is a conditional update, not a multi-table transaction; failure after token claim can require a fresh verification link. |
| F-18/F-19 — Contract version binding and legacy activation atomicity | **Open** | No corresponding remediation was established by this source revalidation. |

### Revalidation caveats

- “Source fix present” means the current repository contains the described guard or implementation. It does not prove the code is deployed or that production database policies/triggers have been updated.
- The track-tutor migration must be reconciled against the live migration history and verified in the target database before the new route/table combination is treated as operational.
- F-12 remains partially open: the main course and lesson APIs now apply explicit assignment checks, but every assessment, project, progress, certificate, export and secondary route must still be enumerated and tested before declaring complete tutor isolation.
- Re-run the relevant backend tests and CI on the exact final commit before marking any finding resolved.


## 11. F-01 remediation update — contract entitlement write authority

**Source change:** `d738db1`  
**Regression test:** `dd07d49`  
**Status:** Source guard added; CI verification pending at the time of this update; production deployment and live verification not performed.

`POST /api/commercial/contracts/{contract_id}/entitlements` now explicitly rejects non-platform administrators before loading or modifying the contract. This prevents a customer organisation owner with the general `organisations.update` permission from increasing their own contracted limits or enabling additional features through this endpoint. A regression test verifies that a customer context receives HTTP 403 and that the contract lookup is not reached.

This is a source-level remediation only. A further 3 December change now also locks entitlement writes to draft contracts; signed, active, expiring, expired and terminated contracts return HTTP 409 until a reviewed amendment/renewal workflow exists. Repository review found no other contract-entitlement write path in the commercial and internal operations routers. Regression coverage verifies customer self-escalation is denied and post-draft mutation is rejected. CI and production verification remain pending; this does not prove production has received the change.

## 12. Paid activation and signature-version controls — 3 December 2026

The current source now adds two fail-closed controls to the organisation contract lifecycle:

- Prospect signing records the exact approved `learnora_contract_versions.id`, version number and SHA-256 digest of the UTF-8 `draft_content` in the contract row and audit metadata. Migration `20261203180000_bind_contract_signatures_to_versions.sql` adds the corresponding columns and constraints.
- Contract activation now requires a signed and internally approved contract, an explicit staff-recorded payment verification, and an explicit staff-confirmed service slot. New internal operations endpoints record payment provider/reference/evidence reference/amount/currency and the verification actor; slot confirmation requires explicit capacity and entitlement review flags plus a staff note. Migration `20261203181000_paid_organisation_activation_gates.sql` adds the supporting fields.

The payment workflow is provider-neutral and manual: an authorised Learnora platform administrator must independently verify an external payment record before recording verification. No payment gateway, webhook, receipt upload trust, or provider credentials were introduced. The client cannot set payment verification or slot confirmation.

**Verification boundary:** Both migrations are repository changes only and have not been applied to production. Activation remains blocked until the migrations are reconciled and applied in the intended environment. Activation has since been made resumable: once the contract transition succeeds, a retry can safely re-run organisation activation, request status, owner membership, prospect-role conversion and lifecycle upsert. The contract transition and audit event are coupled by the database trigger. This is not yet a single atomic multi-table transaction/RPC; a partial provisioning failure remains visible until an administrator retries, and concurrency/failure-injection tests plus a true transactional provisioning function remain open. Payment provider integration, slot inventory/concurrency, signed-document rendering/e-signature evidence and the full organisation activation journey remain incomplete. Do not mark F-18/F-19 fully closed based on these source changes alone.
