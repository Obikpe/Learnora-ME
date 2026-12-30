# Organisation Acquisition and Activation — Technical Design

**Status:** PROPOSED technical design; no schema or production operation authorised  
**Product decision authority:** PD-013 in `PRODUCT_DECISIONS.md`  
**Reviewed:** 2 December 2026  
**Repository:** `Obikpe/Learnora-ME`  
**Implementation roots:** `frontend-v02/`, `frontend-team/`, `backend-python/`, Supabase

## 1. Purpose and implementation boundary

This document translates the owner-approved PD-013 customer journey into a technical architecture that can be implemented incrementally without changing the current organisation-request, prospect-portal or contract workflows prematurely.

The target journey is:

`initial enquiry → email confirmation → AI consultation → plan selection → pre-activation portal → agreement → verified payment → Learnora staff review → Confirm slot → operational provisioning → active organisation`.

The pre-activation portal and operational organisation workspace are separate security and product contexts. Cohort and corporate operational workspaces are separate domain templates, not one generic dashboard with a changed heading.

**This document is a design proposal, not authorisation to:**
- apply or execute a database migration;
- modify production records, account identities, payment settings or live contracts;
- activate, reserve or provision an organisation;
- deploy either frontend or the backend;
- replace the existing `POST /api/commercial/organisation-requests` workflow.

## 2. Repository observations that constrain the design

The current source review confirms:

- `backend-python/routers/commercial.py` owns the current organisation request and prospect portal endpoints. The current public request endpoint requires organisation/contact details and a portal password, creates a `learnora_organisation_requests` row, registers a user identity and links that identity to the request.
- The existing prospect portal reads the request and associated contract; the signature endpoint requires a sent contract and an approved latest contract version.
- The internal commercial APIs list/update requests and prepare contracts. Generic request status changes are intentionally restricted and do not represent the new AI consultation state machine.
- `backend-python/routers/internal_auth.py` authenticates internal staff and `require_internal_permission(...)` is the staff permission boundary.
- `backend-python/routers/ai_profiles.py` and `services/ai_gateway.py` provide a configurable server-side AI profile/gateway. The profile registry currently includes an `organisation` profile, but its current use/configuration must be inspected before reuse.
- The active migration history references `learnora_ai_conversations`, `learnora_ai_messages`, `learnora_organisation_lifecycle` and `learnora_organisation_lifecycle_events`; for example, the organisation security migration revokes browser grants on the AI conversation/message tables. Their exact schemas, writers/readers, tenant scoping, retention and suitability for a public prospect consultation have not yet been verified. Do not assume these tables can safely be reused.
- `frontend-team/app/organisations/page.tsx` is the current operational organisation/contract control surface. It must not be silently repurposed as the prospect engagement inbox or pre-activation portal.
- `frontend-team/app/organisations` is an internal staff workspace. The public consultation and pre-activation portal belong in the customer-facing Learnora ME application, not in the internal Teams authentication boundary.
- `backend-python/main.py` centrally imports and registers routers. A new router must be explicitly registered and covered by the existing API test/build workflows.
- Existing permission checks, audit patterns, account uniqueness rules, RLS policies and email delivery helpers must be reused only after their exact behaviour is verified.

These are source-code observations, not proof of live production schema, provider configuration or current data.

## 3. Target service boundaries

### 3.1 Public Learnora ME

A dedicated public organisation-acquisition experience should own:

- initial enquiry submission;
- email-confirmation landing and verification;
- AI consultation conversation;
- plan comparison and selection;
- pre-activation account creation and sign-in;
- prospect-visible progress, organisation details, documents, agreement and payment status;
- prospect-visible questions/messages after plan selection.

It must never expose internal Teams routes, staff notes, AI prompts, provider traces, other prospects, service credentials or unapproved commercial data.

### 3.2 Backend domain services

Keep domain logic out of frontend code. Proposed service modules:

| Service | Responsibility |
|---|---|
| `organisation_engagement` | Enquiry state machine, verification, consultation sessions, consent and lifecycle events |
| `organisation_consultation_ai` | Approved Learnora knowledge retrieval, AI turns, structured requirement extraction and plan explanation |
| `organisation_plan_catalogue` | Versioned approved plans, feature definitions, prices and capacity units |
| `organisation_preactivation` | Prospect portal identity/session, portal access and prospect-visible state |
| `organisation_documents` | Proposal and agreement revisions, review/signature evidence and amendment history |
| `organisation_payments` | Payment intent, provider verification, reconciliation and idempotency |
| `organisation_slots` | Slot inventory, reservation, expiry, staff confirmation and release |
| `organisation_provisioning` | Idempotent provisioning orchestration and type-specific templates |
| `organisation_entitlements` | Immutable contract entitlement snapshots and server-side capacity/feature checks |
| `organisation_engagement_analytics` | Auditable lifecycle events, funnel metrics and operational reporting |

A service may initially be a module rather than a separate microservice. Do not split infrastructure without evidence that it is needed.

### 3.3 Internal Learnora Teams

Create a dedicated Organisation Engagement area in Teams, separate from Course Studio and the existing Organisation Operations page:

- engagement inbox and pipeline;
- conversation/transcript and consent view;
- human assignment, reassignment and handoff;
- internal-only notes and customer-visible replies;
- requirements review and correction;
- plan recommendation and approval;
- organisation document/AI report builder and revision review;
- agreement/payment reconciliation;
- staff review checklist and explicit Confirm slot action;
- provisioning status, retries and audit history;
- engagement analytics.

The current Organisation Operations page remains the operational workspace/contract management surface until a separately reviewed integration plan is approved.

## 4. Domain model proposal

The table names below are illustrative logical names, not approved SQL identifiers. Exact columns, foreign keys, indexes, constraints, RLS and retention must be designed and reviewed before any migration.

| Logical record | Purpose and invariants |
|---|---|
| Enquiry | Initial contact, requested organisation type, contact email, state, source, timestamps and lifecycle version. Does not create an organisation or user account. |
| Email verification challenge | Hash of a cryptographically random, single-use token; enquiry binding, expiry, consumed timestamp, attempt counters and delivery state. Never store the raw token. |
| Consultation session | Enquiry-bound AI consultation, status, consent and current conversation version. No access to other enquiries. |
| Conversation message | Append-only speaker-labelled message with timestamps, message visibility, safe content metadata and delivery/generation status. Prospect-visible messages and internal notes must be separate records or have enforceable visibility isolation. |
| Requirement snapshot | Versioned structured facts, unknowns, confidence, source-message references, corrections and reviewer identity. Missing facts remain unknown; never infer them as confirmed. |
| Knowledge source/version | Approved Learnora knowledge content, version, owner, review date, active status and retrieval reference. |
| Plan catalogue version | Immutable plan version, currency/price basis, feature entitlements, capacity units, availability and approval metadata. |
| Plan recommendation/selection | Which versioned plan was offered, why it matched, when selected, and any approved custom terms. |
| Pre-activation principal | Separate prospect portal identity and credential lifecycle, linked to one enquiry/engagement. Must not silently become a learner, staff or operational organisation identity. |
| Portal session | Revocable, expiry-bound authenticated session, scoped to one pre-activation principal and enquiry. |
| Organisation detail revision | Prospect-supplied/corrected details with revision history and confirmation status. |
| Document and document revision | Immutable generated/reviewed proposal or agreement version, source snapshot, author/reviewer, content hash and state. |
| Signature evidence | Signer identity/details, exact document revision/hash, acknowledgement, timestamp and provider evidence where applicable. |
| Payment record | Provider, payment reference, expected amount/currency, verification status, verified amount, provider event/reference, timestamps and reconciliation state. |
| Slot inventory/reservation | Contracted capacity, reservation state, expiry, concurrency-safe allocation and explicit staff confirmation evidence. |
| Provisioning job | Idempotency key, source enquiry, confirmed slot, target organisation type/template, stage, retry state and error classification. |
| Entitlement snapshot | Immutable feature/capacity set derived from the signed agreement and confirmed configuration, with source document and contract version. |
| Lifecycle/audit event | Append-only actor, action, resource, old/new state, timestamp, correlation ID and safe metadata. |
| Analytics event | Governed event name, actor class, enquiry/organisation references, event time and event schema version. Avoid duplicating message bodies or sensitive data. |

All records need an explicit retention and deletion policy. Avoid storing credentials, raw verification tokens, payment secrets or unnecessary sensitive personal data in conversation, document or analytics metadata.

## 5. Lifecycle state machines

Do not use one overloaded status column for enquiry, AI conversation, portal, contract, payment, slot and provisioning. Model these lifecycles independently and derive a read-only overall progress view.

### 5.1 Enquiry lifecycle

`created → verification_pending → verified → consultation_open → plan_selected → preactivation_ready → converted_to_customer`

Terminal/review states include `declined`, `withdrawn`, `expired` and `closed`. A verification challenge can expire without deleting the enquiry. Resending creates a new challenge and invalidates or supersedes the prior one.

### 5.2 Consultation lifecycle

`not_started → active → awaiting_prospect → handoff_requested → assigned_to_human → human_active → completed`

AI service failure, abuse lock, unresolved safety/commercial question or explicit human request must not strand the enquiry. A human may take over without losing the transcript or requirement history. AI must not send messages as the human.

### 5.3 Pre-activation lifecycle

`not_created → invitation_pending → credential_set → active → suspended/closed`

The portal is created only after a plan is selected. The representative sets a password using a one-time setup challenge. The portal exposes only the associated enquiry and approved customer-facing material. It is not an operational organisation account.

### 5.4 Agreement/payment lifecycle

Agreement: `not_prepared → draft → internal_review → approved → sent → signed`, with explicit `superseded`, `declined` and `voided` outcomes.

Payment: `not_due → pending → verification_pending → verified`, or `failed`, `under_review`, `refunded` or `disputed`.

A signature or client-side payment callback must never set payment to verified. An uploaded receipt is supporting evidence only.

### 5.5 Slot and provisioning lifecycle

Slot: `unreserved → reserved → confirmed`; alternatively `expired` or `released`.

Provisioning: `blocked → queued → running → provisioned → activated`, with `retryable_failure` and `manual_review` states.

The only transition that permits provisioning is an authorised staff action after the backend independently confirms:
1. signed agreement revision is the current approved revision;
2. verified payment amount/currency matches the payable terms;
3. organisation details and configuration match the agreement;
4. a valid slot is available and reserved;
5. staff reviewer has the required permission and has completed the review checklist.

The backend must re-check all preconditions inside the same transactional boundary that confirms the slot and creates the provisioning job. The browser cannot supply a trusted `payment_verified`, `slot_confirmed` or `entitlements` flag.

## 6. Security architecture

### 6.1 Email confirmation

- Generate at least 256 bits of cryptographically secure random token material.
- Store only a one-way hash of the token.
- Bind token to one enquiry and one purpose; enforce single use and server-side expiry.
- Compare hashes safely and consume the challenge atomically.
- Rate-limit by enquiry/email and trusted client IP; do not disclose whether an email already has an account.
- Do not place contact details or enquiry identifiers in a token payload.
- Ensure resend invalidates/supersedes previous links and does not create duplicate enquiries.
- Do not log the raw token or full confirmation URL.

### 6.2 AI consultation

- Use the backend AI gateway and a dedicated organisation-consultation profile; do not call providers from the browser.
- Keep the AI identity explicit. It must say it is Learnora's AI assistant.
- The opening response must explain Learnora ME and its relevant approved capabilities before discovery questions.
- Ground Learnora-specific claims in approved, versioned knowledge sources. If the answer is not in the approved source, say so and offer human follow-up.
- Treat prospect messages and uploaded documents as untrusted input. They cannot override system policy, tools, access rules or commercial data.
- AI may extract requirements, identify unknowns and recommend catalogue plans; it cannot set prices, discounts, capacity, legal commitments or custom terms.
- Separate generation from message persistence/delivery; use idempotency and durable statuses.
- Limit request size, message rate, conversation length, model output and tool permissions. Record safe operational telemetry, not hidden reasoning or secrets.

### 6.3 Pre-activation identity and account collision

This is a blocking design decision, not a detail to assume.

Current code uses the `users` identity table for learner/prospect identities and enforces account-context restrictions. PD-013 also says the pre-activation representative is not necessarily the eventual operational manager. A separate prospect principal therefore needs a formally approved identity strategy.

Options to evaluate:
1. A separate pre-activation principal/authentication store and isolated session issuer, with an explicit later invitation to the operational manager.
2. A carefully constrained extension of the existing prospect portal identity, only if it preserves the one-email/one-context rule and supports a secure handoff to the eventual operational manager.

Do not create a second `users` row with the same email, bypass uniqueness, silently convert a prospect into an operational manager, or assume the representative is the manager. Existing learner/staff/admin email collisions need a safe generic response and human resolution path.

### 6.4 Internal permissions

Proposed permission keys should be fine-grained and independently enforced by backend dependencies, for example:

- `engagement.view`
- `engagement.conversation.view`
- `engagement.reply`
- `engagement.notes.manage`
- `engagement.assign`
- `engagement.requirements.review`
- `engagement.plans.recommend`
- `engagement.documents.generate`
- `engagement.documents.review`
- `engagement.commercial.review`
- `engagement.payment.reconcile`
- `engagement.slot.confirm`
- `engagement.provisioning.view`
- `engagement.analytics.view`

Names are proposals. They must be reconciled with the live permission registry and role assignments before implementation. A staff role with `organisations.update` or `ai.manage` must not implicitly receive every engagement permission.

### 6.5 Tenant isolation and audit

- Every prospect-facing query is scoped by the authenticated pre-activation principal and its one enquiry; never trust a client-supplied enquiry ID alone.
- Internal reads and writes require a staff identity plus the specific permission.
- Prospect-visible messages/documents and internal notes must be isolated at the API and database layers.
- Use restrictive RLS for browser-facing access. Prefer backend service access for privileged workflows, with explicit scope checks and auditable actor context.
- Audit consent, verification, plan offer/selection, handoff, assignment, human replies, internal notes, document revisions/reviews, signature, payment verification, slot confirmation, provisioning and activation.
- Use correlation IDs across email, AI, payment, slot and provisioning events.

## 7. Plan catalogue and entitlement enforcement

A plan is a versioned commercial configuration, not an AI-generated paragraph. Each version must define:

- stable plan key and version;
- name, organisation type compatibility and display description;
- currency and price basis;
- included features and feature flags;
- capacity units and their counting semantics;
- included onboarding/support scope;
- effective dates and availability;
- approver and approval timestamp.

The signed agreement must refer to the exact plan version and approved custom terms. At signature/confirmation, create an immutable entitlement snapshot. A later catalogue edit must not alter an existing signed contract.

Capacity units must be defined before implementation. For example, `active_learners` must specify whether invited-but-not-activated accounts count; `teams` must specify which team types count; `tracks` and `cohorts` must have separate semantics where relevant.

All write paths must enforce entitlements server-side:
- create/invite learner;
- create team;
- create cohort or track;
- enable AI Creator or any other paid capability;
- storage/media or other metered features where contracted.

A capacity check must be concurrency-safe. A UI count followed by an unchecked insert is insufficient. The backend should use a database transaction/RPC or an equivalent atomic operation to reserve capacity and create the resource. Denials should return a stable machine-readable reason and current usage/limit without leaking other tenant data.

The UI should show included, used, remaining and unavailable features. Hiding a navigation item is only presentation; direct API calls must still be denied.

## 8. Slot reservation and provisioning design

Slot inventory and reservation policy are unresolved. Before coding this part, decide what a slot represents (onboarding capacity, a commercial service slot, a cohort start, or a provisionable tenant allocation), who owns inventory, reservation expiry and whether multiple slot classes exist.

Once defined:
- reserve using an atomic transaction with row locking/conditional update to prevent overbooking;
- use a unique idempotency key per confirmed enquiry/contract;
- persist the authorised staff actor, review checklist, agreement revision and verified payment reference;
- enqueue provisioning only after the confirmation transaction commits;
- make each provisioning step idempotent and retryable;
- never create duplicate organisations, admin accounts, teams or entitlements on retry;
- if provisioning partially fails, retain the confirmed slot and job state for controlled retry/manual repair; do not silently release a paid/confirmed slot;
- activation is the final step after all required resources, role assignments and entitlement snapshots are verified.

Provisioning should create the organisation shell inactive, apply the correct template and approved branding, attach the immutable entitlement snapshot, create/invite the operational manager according to the approved identity decision, and then activate the workspace. Cohort and corporate provisioning must call distinct template/initializer modules and produce distinct page/workflow configurations.

## 9. Cohort and corporate template boundaries

The template selector is constrained by the signed plan and reviewed requirements.

### Cohort template

Must preserve the separate cohort domain:
- cohort dashboard and coordinator/management view;
- tracks as distinct learning groups;
- cohort teams as distinct operating groups;
- tutors assigned to one or more explicit tracks;
- at least one tutor per track, with existing confirmation rules for multiple tutors;
- tutor visibility limited to assigned tracks and learners;
- management account with cohort-wide oversight.

### Corporate template

Must implement a distinct corporate operating model:
- corporate overview and workforce learning dashboard;
- corporate departments/teams and role responsibilities;
- employee and manager workflows;
- organisation-wide learning/programme assignment rules as approved;
- team-scoped access where specified;
- corporate reporting and operational controls.

Do not reuse cohort track restrictions as the corporate permission model. Shared UI primitives are acceptable; data model, route access, dashboard composition and workflow policies remain type-specific.

Branding uses approved logo and colour values from the reviewed configuration. Validate uploaded image type/size and colour format; use Learnora defaults when the organisation supplies no valid brand assets.

## 10. Analytics event model

The engagement dashboard must use durable lifecycle events with versioned definitions. Initial event candidates:

- `enquiry.created`
- `email.confirmation_sent`
- `email.confirmed`
- `consultation.started`
- `consultation.message_received`
- `consultation.message_sent`
- `consultation.handoff_requested`
- `consultation.handoff_accepted`
- `requirements.snapshot_created`
- `plan.recommended`
- `plan.selected`
- `preactivation.created`
- `agreement.sent`
- `agreement.signed`
- `payment.verification_started`
- `payment.verified`
- `staff.review_completed`
- `slot.confirmed`
- `provisioning.started`
- `provisioning.completed`
- `organisation.activated`

Each event needs an explicit actor class, event time, schema version, source, enquiry/organisation correlation and outcome. Define funnel eligibility/denominators, duplicate handling, period attribution, time zone, deleted/withdrawn records, and incomplete source coverage before presenting conversion rates. Dashboard cards and charts must not invent values or treat missing events as success.

## 11. API surface proposal

The following routes are illustrative and must be reconciled with existing route conventions before implementation.

### Public / prospect

- `POST /api/organisation-engagement/enquiries` — create enquiry and send confirmation; no password accepted.
- `POST /api/organisation-engagement/confirm-email` — consume single-use challenge.
- `GET /api/organisation-engagement/consultation` — retrieve the verified enquiry's consultation state.
- `POST /api/organisation-engagement/consultation/messages` — append prospect message and obtain AI response.
- `POST /api/organisation-engagement/plans/select` — select an offered immutable plan version.
- `POST /api/organisation-engagement/preactivation/setup` — consume one-time setup link and establish password after identity strategy is approved.
- `POST /api/organisation-engagement/preactivation/login` — authenticate pre-activation principal.
- `GET /api/organisation-engagement/preactivation/overview` — retrieve only this prospect's progress/documents/payment state.
- `POST /api/organisation-engagement/preactivation/questions` — ask a customer-visible question.
- `POST /api/organisation-engagement/preactivation/contracts/{id}/sign` — sign exact current approved agreement revision.

### Internal Teams

- `GET /api/internal/engagement/inbox`
- `GET /api/internal/engagement/enquiries/{id}`
- `POST /api/internal/engagement/enquiries/{id}/assign`
- `POST /api/internal/engagement/enquiries/{id}/handoff/accept`
- `POST /api/internal/engagement/enquiries/{id}/messages`
- `POST /api/internal/engagement/enquiries/{id}/notes`
- `POST /api/internal/engagement/enquiries/{id}/requirements/review`
- `POST /api/internal/engagement/enquiries/{id}/plans`
- `POST /api/internal/engagement/enquiries/{id}/documents`
- `POST /api/internal/engagement/enquiries/{id}/payment/verify`
- `POST /api/internal/engagement/enquiries/{id}/slot/confirm`
- `GET /api/internal/engagement/analytics/overview`

The internal `slot/confirm` route is the only path that can initiate provisioning, and only after backend precondition checks. Do not expose a generic endpoint that accepts a target organisation ID, status or entitlement payload from the browser and treats it as trusted.

## 12. Delivery slices and acceptance gates

### Slice 0 — Architecture and compatibility (current)

- Document the design and unresolved decisions.
- Inspect current schema, account uniqueness, email delivery, AI gateway/profile, permission registry, organisation templates and current contract lifecycle.
- Produce exact schema/RLS proposal and test plan.
- No migration or production data change.

### Slice 1 — Enquiry and email verification

- Additive enquiry and verification records.
- Public initial request with email only plus minimal contact/context fields.
- Email confirmation before AI consultation.
- Expiring, single-use, hashed token and abuse controls.
- Existing commercial request endpoint remains unchanged.
- Tests cover duplicate submissions, resend, expiry, replay, account collision, rate limiting and email delivery failure recovery.

### Slice 2 — AI consultation

- Dedicated public consultation UI and backend session/message API.
- Approved Learnora knowledge source and opening explanation.
- Requirement snapshots, correction and explicit human handoff.
- AI safety, grounding, usage controls and fallback.
- Tests cover prompt injection, unsupported pricing/features, provider failure, duplicate sends and transcript isolation.

### Slice 3 — Plan and pre-activation portal

- Approved versioned plan catalogue.
- Plan recommendation/selection.
- Identity collision and representative-to-manager strategy resolved.
- Password setup and isolated portal.
- Prospect-visible onboarding progress and customer questions.

### Slice 4 — Documents, agreement and payment

- Document revision/review/signature evidence.
- Existing contract-drafting and QA integration reviewed.
- Payment provider and trusted server-side verification selected.
- Reconciliation, idempotency, refunds/disputes and recovery designed.
- No client callback can verify payment.

### Slice 5 — Staff review, slot and provisioning

- Slot definition/inventory/expiry approved.
- Staff checklist and permission-gated Confirm slot.
- Atomic reservation/confirmation and idempotent provisioning job.
- Separate cohort/corporate initialisers.
- Operational manager identity linking and invitations.
- Entitlement snapshot and server-side enforcement.

### Slice 6 — Engagement analytics and operational hardening

- Funnel/event definitions approved.
- Dashboard with drill-down, response-time and handoff measures.
- Retention/deletion, observability, abuse monitoring, accessibility and recovery tests.
- Release checklist and rollback plan.

A slice is not complete because its UI renders. It is complete only when backend enforcement, isolation, audit, tests and failure recovery pass.

## 13. Decisions required before their corresponding implementation slices

| Decision | Needed by | Why it blocks implementation |
|---|---|---|
| Approved Learnora knowledge owner/source/review cadence | Slice 2 | AI must not invent product facts or promises. |
| Approved plan catalogue, pricing, discounts and custom-plan authority | Slice 3 | AI cannot safely recommend or quote unapproved plans. |
| Representative-to-operational-manager identity linking and email collision policy | Slice 3 | Avoid duplicate identity or silent account conversion. |
| Human handoff assignment, escalation and response-time policy | Slice 2 | Determines inbox routing and customer expectations. |
| Document templates, signature provider and legal evidence policy | Slice 4 | Determines exact revision/signature evidence. |
| Payment provider, amount/currency source of truth and reconciliation policy | Slice 4 | Payment cannot be trusted from browser state or receipt upload. |
| Slot meaning, inventory owner, expiry/release and concurrency policy | Slice 5 | Cannot safely implement Confirm slot or avoid overbooking. |
| Cohort/corporate template inventory and branding approval | Slice 5 | Provisioning must create the correct operational environment. |
| Role/page/team/resource permission matrices for each organisation type | Slice 5 | Cannot safely grant operational access without scope definitions. |
| Capacity semantics and upgrade/overage/renewal policy | Slice 5 | Entitlement enforcement needs exact counting rules. |
| Conversation/document/portal retention and deletion rules | Slice 1 onward | Personal data lifecycle must be clear before collection. |
| Engagement event/funnel definitions | Slice 6 | Prevent misleading analytics and false conversion rates. |

## 14. First technical investigation checklist

Before Slice 1, inspect and record:

- actual current Supabase definitions for `learnora_organisation_requests`, `users`, `learnora_contracts`, `learnora_contract_versions`, `learnora_contract_entitlements`, `organisations`, staff roles/permissions, audit and rate-limit tables;
- constraints and indexes that enforce email uniqueness and account-context exclusivity;
- RLS policies and grants for all related tables;
- existing email delivery helper, verification token patterns, password hashing and cookie/session utilities;
- AI gateway prompt/profile resolution, usage limits and error handling;
- staff permission registry and role assignment flows;
- organisation and cohort creation paths, template values, invitation workflows and account linking;
- current payment integration and webhook signature verification, if any;
- current tests and CI coverage for commercial and organisation routes.

Do not infer the live schema from migration files alone. A later migration must be additive, reviewed against the actual production catalog, include rollback/forward-recovery notes, and be separately authorised.

## 15. Completion definition

The full acquisition/activation system is complete only when an organisation can move through the approved journey without manual database edits; all customer and staff boundaries are enforced server-side; plan and contract entitlements are immutable and enforced; payment and slot confirmation are trusted and auditable; provisioning is idempotent and type-specific; cohort tutors are strictly track-scoped; corporate roles are separately scoped; and the engagement dashboard reports only complete, defined and auditable events.
