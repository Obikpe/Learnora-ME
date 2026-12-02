# Organisation Acquisition and Activation — Initial Technical Audit

**Status:** Initial audit complete; remediation and implementation not yet authorised  
**Audit date:** 2 December 2026  
**Repository:** `Obikpe/Learnora-ME`, branch `main`  
**Live database:** Pheonix Supabase project  
**Method:** Read-only repository review and read-only live schema/catalogue inspection  
**Changes made:** Documentation only; no SQL, data, configuration or deployment changes

## 1. Executive summary

The existing Learnora platform provides useful foundations for the new organisation journey: a server-side Gmail delivery helper, hashed email-verification tokens, shared database-backed authentication throttling, a configurable AI gateway, staff authentication with role-derived permissions, contract versioning, organisation lifecycle records, cohort/track structures, and database triggers that enforce several organisation capacity limits under concurrency.

However, the existing organisation request and contract workflow is not the new PD-013 journey. It creates a prospect user at request submission, requires a password immediately, uses learner registration validation, and ultimately activates an organisation through a legacy contract activation route that assumes the prospect portal identity becomes the organisation owner. It has no organisation-payment verification or explicit slot-confirmation gate.

The audit also found an existing authorisation weakness in contract entitlement management: the entitlement upsert endpoint uses the general `organisations.update` permission, and the live organisation-role permission map grants that permission to `owner`. The endpoint does not separately require a Learnora platform administrator. A customer organisation owner can therefore reach a contract-entitlement write path for their own organisation. This should be corrected before relying on contract entitlements as trusted commercial limits.

A second high-priority issue is a request/registration model mismatch in the current public organisation request endpoint: it constructs `RegisterRequest` without the now-required date of birth, and the construction error is not caught by the endpoint's `HTTPException` handler. The request row is inserted first, so the failure can leave an unlinked request behind.

Finally, the live Supabase migration history and the migration files on `main` do not match. This is a release blocker for future schema work until migration provenance is reconciled.

**Recommendation:** preserve the existing flow for compatibility, but do not build PD-013 by extending the current request, AI chat or activation endpoints. Create a separate enquiry-bound workflow and address the identified contract-entitlement and legacy request defects in separately reviewed changes.

## 2. Scope and evidence limits

Reviewed:

- Public organisation request, prospect portal and signature API.
- Learner registration, verification-token and shared rate-limit implementation.
- AI chat route, AI profile service, AI profile registry and provider gateway.
- Internal staff authentication and permission checks.
- Organisation, cohort, membership, team and internal operations routes.
- Contract creation, versioning, entitlement and activation code.
- Relevant Supabase tables, columns, indexes, RLS flags, policies, grants, triggers, functions and migration history.
- Backend test-file inventory.

The live database review was read-only. No message bodies, email addresses, password hashes, token values, API keys or other secret values were retrieved for this audit. Aggregate row counts and non-sensitive configuration metadata were used where useful.

This is an initial focused audit, not a complete penetration test, legal review, payment-provider certification or exhaustive review of every organisation endpoint. Findings are labelled according to the evidence reviewed and should be revalidated before remediation is merged.

## 3. Findings

### F-01 — Customer organisation owners can write contract entitlements

<badge>High priority</badge> <badge color="danger">Authorisation</badge>

**Evidence**

- `backend-python/routers/commercial.py:566` exposes the entitlement upsert under `require_permission("organisations.update")`.
- The endpoint checks the organisation scope, then upserts `enabled`, `limit_value`, `unit` and `metadata`. It does not require `context.is_platform_admin` or a dedicated commercial-entitlement permission.
- The live `learnora_organisation_role_permissions` mapping grants `organisations.update` to the `owner` role.
- The live entitlement table has a unique key on `(contract_id, entitlement_key)`, but no immutability trigger was found on the contract or entitlement tables.

**Impact**

An organisation owner can potentially alter their own contract entitlements through this API, including enabling a feature or increasing a capacity limit. That undermines the trustworthiness of the contract as the source of paid access and capacity limits.

**Required remediation**

1. Restrict entitlement writes to a dedicated Learnora platform permission, with a platform-administrator check at the route/service boundary.
2. Separate contract preparation from signed/active contract entitlements.
3. Make signed entitlement snapshots immutable. Changes must be recorded as a new contract amendment/version with actor, reason, effective date and evidence.
4. Add negative tests proving an organisation owner and ordinary staff cannot alter contract entitlements.
5. Verify all feature and capacity enforcement reads the authoritative signed snapshot.

Do not merely hide the endpoint in the customer UI; the API must reject unauthorised writes.

### F-02 — Legacy activation does not enforce the PD-013 payment and slot gates

<badge>High priority</badge> <badge color="warning">Lifecycle mismatch</badge>

**Evidence**

- `backend-python/routers/internal_operations.py:398` implements `activate_approved_contract`.
- It checks that the contract is signed and has an `approved_at` value, then marks the contract active and sets the organisation `is_active=true`.
- The reviewed function does not verify a payment-provider transaction, reconcile the amount/currency, reserve a slot or record a separate Confirm slot action.
- It reads `portal_user_id`, creates or updates that user as an organisation `owner`, and changes the user's role from `organisation_prospect` to `normal`.
- The live schema has contract and signature records but no organisation-payment record/table was found in the reviewed public schema.

**Impact**

This activation path does not satisfy the new requirement that Learnora verifies agreement and payment, completes staff review, and explicitly confirms a slot before provisioning. It also assumes the prospect representative is the operational manager, which PD-013 explicitly leaves open.

**Required remediation**

- Keep this route as a legacy path until a compatibility decision is approved; do not call it from the new onboarding journey.
- Implement a separate, permission-gated Confirm slot command whose backend rechecks the signed agreement revision, verified payment evidence, reviewed configuration and slot reservation.
- Provision an operational manager by an explicit invitation/linking workflow; do not automatically convert the pre-activation representative.
- Add audit evidence and idempotent provisioning-job creation in the same transaction as slot confirmation.

### F-03 — Existing public organisation request has an incompatible registration-model call

<badge>High priority</badge> <badge color="danger">Runtime failure</badge>

**Evidence**

- `backend-python/routers/commercial.py:19` defines `OrganisationRequestIn`; it accepts a portal password but no date of birth or age-attestation fields.
- `backend-python/routers/commercial.py:112` inserts the organisation request, then constructs `RegisterRequest(email=..., password=..., name=...)`.
- `backend-python/routers/auth.py:2318` defines `RegisterRequest`; `date_of_birth` is required. The age confirmation fields default to false.
- The request endpoint catches `HTTPException` around this call, not Pydantic's model-construction validation error.

**Impact**

The constructor cannot satisfy the required `date_of_birth` field. The request row is inserted before the construction fails, so the endpoint can return a server error while leaving an unlinked request record. This should be treated as a current compatibility defect, not a feature to copy into the new journey.

There is also a validation mismatch: the request model allows a 10-character portal password, while the shared registration password rules require at least 12 characters and impose a 72-byte bcrypt limit.

**Required remediation**

- Add a regression test reproducing the model mismatch and checking for orphaned request rows.
- Decide whether the legacy route should be corrected or deprecated through an explicit compatibility plan.
- Do not make organisation representatives pass through the individual learner registration model merely to create a pre-activation portal.
- Align password validation at the API boundary with the actual password policy if the legacy route remains supported.

### F-04 — Existing AI chat/profile is not a safe prospect consultation service

<badge color="warning">Architecture boundary</badge>

**Evidence**

- `backend-python/routers/ai.py:27` defines the chat request model; `/api/ai/ask` requires an authenticated `CurrentUser` and organisation permission context.
- Conversations are stored in `learnora_ai_conversations` with a mandatory `user_id` foreign key to `public.users`; messages are stored in `learnora_ai_messages`.
- The feature named `organisation` is authorised for existing organisation roles and its system prompt describes help for authorised users with learning operations, cohorts, courses and progress.
- `backend-python/services/ai_profiles.py:43` contains the current organisation prompt. The shared system prompt identifies the assistant as Pheonix, the Learnora ME learning companion.
- The live AI profile registry has an enabled `organisation` profile, but it is not an AI-first, unauthenticated prospect-consultation profile.

**Impact**

Using the existing chat route would require creating or borrowing a user identity before email-confirmed consultation, mix prospect and learner/organisation contexts, and give the assistant the wrong role and knowledge boundary. It also does not provide the dedicated handoff, requirement snapshots or plan-selection workflow.

**Required remediation**

Create a dedicated `organisation_consultation` AI profile and enquiry-scoped conversation service. It must:

- identify itself clearly as Learnora's AI assistant, not as a human;
- explain Learnora ME before discovery questions;
- use only approved, versioned Learnora knowledge;
- avoid unapproved pricing, discounts, promises or contract terms;
- store prospect-visible messages separately from staff-only notes;
- support handoff and human takeover without losing the transcript;
- use a prospect/enquiry principal rather than requiring a learner account.

Do not reuse the generic learner chat endpoint as the public consultation API.

### F-05 — Existing email verification primitives are user-bound, not enquiry-bound

<badge color="warning">Design constraint</badge>

**Evidence**

- `public.email_verification_tokens` has a mandatory `user_id` foreign key to `public.users`, plus email, token hash, expiry and used timestamp.
- The current auth service generates cryptographically random tokens and stores a SHA-256 token hash.
- The shared `auth_rate_limit_buckets` table stores hashed bucket keys and is backed by server-side RPCs.
- The current verification email is an individual Learnora account-verification message and uses the learner frontend URL.
- The public organisation request currently creates a user identity before email verification.

**Impact**

The current token table cannot directly verify an initial enquiry without first creating a user row. The user-first pattern is the opposite of the new journey, where email confirmation precedes consultation and password creation.

**Required design**

Add an enquiry-bound, purpose-bound confirmation challenge. Store only a cryptographic token hash; make consumption single-use and atomic; expire and supersede prior challenges on resend; rate-limit by email/enquiry and IP; do not disclose whether a Learnora account already exists; never log raw tokens or full token URLs.

The existing Gmail sending helper and hashed rate-limit mechanism may be reusable after their contracts are isolated and tested. Do not repurpose the learner's verification token table.

### F-06 — No organisation payment-verification or onboarding-slot domain was found

<badge color="warning">Missing capability</badge>

**Evidence**

- No organisation payment table or payment verification record was found in the reviewed live public schema.
- The reviewed commercial and internal organisation lifecycle routes do not verify an organisation payment-provider transaction before activation.
- `learnora_capacity_reservations` exists with organisation, contract, resource type, quantity, used quantity, status and expiry fields, but no explicit onboarding-slot type, slot owner, confirmation actor or slot confirmation workflow was identified.
- The live capacity-reservation table currently has no rows.

**Impact**

The platform cannot yet prove that the agreed organisation amount was received and reconciled, or that a scarce onboarding/provisioning slot was reserved and explicitly confirmed.

**Required design**

Select the payment provider and authoritative verification method; define amount/currency reconciliation, idempotency, refund/dispute handling and recovery. Define what a slot represents, inventory ownership, expiry/release and concurrent reservation rules. Keep capacity reservations distinct from commercial onboarding slots unless a reviewed domain model proves they are the same concept.

### F-07 — No approved organisation plan catalogue was found

<badge color="warning">Missing capability</badge>

The live schema includes contract templates, approved clauses, contract versions and per-contract entitlements, but no versioned organisation plan catalogue was identified. The AI must not invent a plan, price, discount or capacity based on free-form contract text.

Before plan recommendations are built, define the catalogue owner, versioning, organisation-type compatibility, pricing/currency, feature list, capacity units, effective dates, discounts/custom-plan authority and approval process. The selected plan version must be traceable from the signed agreement to the immutable entitlement snapshot.

### F-08 — Contract entitlements are mutable records, not immutable signed snapshots

<badge color="warning">Commercial integrity</badge>

The live `learnora_contract_entitlements` table has a unique contract/key pair, and the current API uses an upsert. No trigger protecting signed/active contract entitlement rows was found. Contract versions exist, but the entitlement table is not itself versioned or tied to a signed document hash.

This is separate from F-01: even after endpoint permissions are fixed, signed commercial terms need a durable immutable snapshot. Amendments should create a new version and a new entitlement snapshot with an explicit effective date. Existing signed entitlements must not change when a catalogue or draft is edited.

### F-09 — Engagement-specific staff permissions are not registered

The live permission registry includes general organisation, platform and AI permissions, but no engagement-specific permissions such as conversation view/reply, assignment, requirements review, plan recommendation, payment reconciliation, slot confirmation or provisioning oversight.

The internal staff authentication layer already supports role-assignment-based permission checks through `require_internal_permission`. This is a useful foundation. Add narrowly scoped engagement permissions and assign them explicitly; do not grant every engagement action to anyone with `organisations.update` or `ai.manage`.

### F-10 — Migration history and the main-branch migration directory are out of sync

<badge>Release blocker</badge> <badge color="danger">Migration provenance</badge>

The live Supabase migration history contains 60 versions and `main` contains 60 migration files, but the version sets differ.

**Applied in the live database but absent from the current `main` migration directory:**

- `20261128205647`
- `20261130214116`
- `20261130214118`
- `20261201220251`

**Present in `main` but absent from the live database migration history:**

- `20261121012000`
- `20261121170000`
- `20261128120000`
- `20261130120000`

These may reflect renamed/replaced migration files or changes applied from another source, but the cause has not been established. Do not apply, reorder, delete, rename or regenerate migrations until each difference is reconciled against the actual schema and repository history. The new onboarding schema must not be layered on top of an uncertain migration baseline.

### F-11 — RLS advisor output needs contextual interpretation

The Supabase security advisor reports many tables with RLS enabled but no policies. For the organisation, contract, AI-service and staff-control tables inspected, the live policy query returned no policies and the table grants showed service-role access rather than `anon` or `authenticated` browser access. This matches the repository's backend-only access pattern and the migration that revokes browser grants from organisation control tables.

Do not treat the advisor's aggregate count as a list of exploitable tenant leaks. Keep these tables backend-only, retain RLS as defence in depth, and verify grants and policies for every new table. Any browser-facing table must have deliberate row-level policies, not just `TO authenticated`.

## 4. Existing foundations worth preserving

### Authentication and email

- Canonical email normalisation exists.
- Existing identity checks protect against collisions across learner, administrator and cohort identities.
- Verification tokens are cryptographically random, hashed, expiring and user-bound.
- Gmail API delivery is server-side; credentials are not sent to the browser.
- Shared database-backed rate limiting stores hashed bucket keys and fails closed if its production RPC is unavailable.

Reuse the safe primitives, not the learner registration endpoint or user-bound token table.

### Staff access

- Internal staff have a separate authentication context and staff membership.
- Staff role assignments are resolved from the database.
- `require_internal_permission` checks an explicit permission key against assigned roles.
- Platform role checks are used for high-authority contract actions.

This supports a dedicated engagement permission set without inventing a second staff authentication system.

### Contracts and audit

- Contracts link to organisations and optionally to existing requests.
- Contract versions are numbered and uniquely constrained per contract.
- Contract drafting uses structured terms and an approved clause library, followed by a QA step.
- Signature acknowledgement records signer name/title, user ID and timestamp.
- Lifecycle events and audit-event tables exist.

These are useful foundations, but the current signature evidence and contract lifecycle must be reviewed before being used as the legal/commercial record for PD-013.

### Capacity enforcement

The database has a `learnora_enforce_org_capacity` trigger function. Triggers were confirmed on organisation memberships, organisation teams, cohorts, cohort memberships, programmes, courses and course assignments. The function uses transaction-scoped advisory locks and checks contract entitlements while writes are in progress.

This is a strong existing control for the resource types it covers. Preserve and extend it rather than relying only on frontend counters or API count-then-insert checks. New capacity units must be added to the database enforcement path and tested under concurrent writes.

### Cohort and team structures

Existing cohort, track, tutor-assignment and team structures provide a starting point for the cohort operational template. The cohort and corporate permission models must remain distinct; a tutor's track-scoped access cannot be replaced by generic organisation team membership.

## 5. Live schema snapshot

Read-only aggregate inspection on 2 December 2026 found:

| Area | Observed state |
|---|---|
| Organisations | One active workspace of type/template `academy` |
| Organisation lifecycle | One active lifecycle row |
| Organisation requests | 0 rows |
| Contracts / versions / entitlements | 0 rows in each |
| Capacity reservations | 0 rows |
| AI conversations / messages | 11 conversations / 60 messages |
| AI profiles | 10 configured profiles; `organisation` is enabled |
| Email verification tokens | 5 rows |

No message contents, token values or identity details were retrieved. Counts are a point-in-time snapshot, not a claim about future or historical state.

The organisation table accepts several organisation types including `corporate`, and has a free-text `template` field. The live sample does not demonstrate separate cohort and corporate provisioning templates. Cohorts are represented as their own managed structures rather than a distinct top-level `cohort` organisation type.

## 6. Recommended build order

1. **Resolve the two high-priority existing defects:** entitlement-write authorisation and the legacy request/registration model mismatch. Keep each fix separately tested and avoid silently changing the new journey.
2. **Reconcile migration provenance:** identify the four remote-only and four main-only versions, determine the exact schema state, and record the authoritative baseline.
3. **Approve the identity boundary:** choose a separate pre-activation principal/session design or a formally constrained prospect identity extension; decide how a different operational manager is invited.
4. **Approve the commercial primitives:** plan catalogue, payment provider and verification, slot meaning/inventory, document/signature evidence, capacity definitions and amendment rules.
5. **Build the enquiry/email-confirmation slice:** enquiry-first record, single-use hashed token, abuse controls and recoverable email delivery; no user account or organisation workspace is created at enquiry submission.
6. **Build the dedicated AI consultation slice:** approved knowledge source, opening Learnora explanation, conversational discovery, requirement snapshots and human handoff.
7. **Build plan selection and the isolated pre-activation portal.**
8. **Integrate agreement, payment reconciliation, staff review and Confirm slot.**
9. **Provision distinct cohort/corporate environments with versioned entitlements and server-side enforcement.**
10. **Add engagement analytics and end-to-end security/failure-recovery tests.**

## 7. Immediate acceptance gates

Before the first new enquiry migration is approved:

- Migration history has been reconciled and the intended migration base is reproducible.
- The enquiry does not create a row in `public.users` or `organisations`.
- Email verification is bound to the enquiry and is single-use under concurrent requests.
- A prospect cannot read another enquiry, staff-only notes or internal metadata.
- AI consultation cannot use learner or organisation-member permissions as a shortcut.
- Provider failure does not lose the enquiry or duplicate the conversation.
- Human handoff and assignment are auditable.
- Existing organisation request, prospect portal, contract signing and cohort/learner authentication tests pass unchanged.

Before activation/provisioning:

- The signed agreement revision is exact and approved.
- Payment is independently verified server-side.
- Capacity/slot reservation is atomic and valid.
- A permitted staff member explicitly confirms the slot.
- The operational manager identity is explicitly linked or invited.
- Provisioning is idempotent and creates the correct organisation-type template.
- Contract entitlements are immutable snapshots and are enforced in the database and API.
- Cohort tutor scope and corporate team scope are independently tested.

## 8. Audit conclusion

The platform has reusable infrastructure, but the new organisation journey is not implemented. The most important immediate risks are the customer-writable contract-entitlement path, the legacy activation assumptions, the broken request-to-registration model call, and migration-history drift.

The safest path is a separate enquiry-first workflow, not a rewrite of the current commercial endpoints. Continue with design and isolated tests while migration provenance and product decisions are resolved. No production migration, payment configuration, data change or deployment is authorised by this audit.
