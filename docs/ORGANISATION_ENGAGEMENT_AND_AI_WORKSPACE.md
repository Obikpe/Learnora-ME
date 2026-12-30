# Learnora Teams — Organisation Engagement and AI Workspace

**Status:** Customer journey and access principles APPROVED in PD-013; detailed technical, commercial and operating rules remain unresolved  
**Reviewed:** 2 December 2026  
**Repository:** `Obikpe/Learnora-ME`  
**Application:** `frontend-team/` and the public organisation enquiry journey  
**Authority:** `docs/PRODUCT_DECISIONS.md`, `docs/ACCOUNT_AND_ORGANISATION_ARCHITECTURE.md`, and the Learnora Teams product-experience rebuild

## 1. Purpose and product boundary

Learnora Teams needs a dedicated organisation-engagement workspace alongside (not inside) Course Studio. It is for authorised Learnora staff to manage prospective and active customer relationships, review AI-prepared requirements, coordinate human follow-up, and prepare customer-specific onboarding material.

The public first-contact experience should be AI-led. An organisation representative should be able to explain what they need, ask questions, and refine requirements with Learnora's AI guide before being transferred to a human staff member when they are ready or when human judgement is needed.

This is a Learnora internal workflow. It does not turn Learnora Teams into a customer organisation portal and does not give prospects or customer users access to internal staff tools, AI provider configuration, or course-production permissions.

The existing organisation request, prospect portal, contract-preparation, and contract-drafting flows are legacy/current capabilities. They must be inspected and integrated deliberately; do not silently replace their identity, verification, contract-signature, approval, or activation behaviour.

## 2. Experience map

### 2.1 Public organisation first contact

The public organisation entry point should offer a clear way to speak with Learnora's AI guide. The guide should:

1. Introduce itself as Learnora's AI assistant, not as a human employee.
2. Ask what the organisation is trying to achieve rather than forcing the representative through a long form.
3. Discover the organisation context (for example, cohort-based learning or corporate employee learning), audience, learner scale, delivery model, subject areas, timelines, support expectations, and any existing learning infrastructure.
4. Explain Learnora capabilities only from approved product information and configured knowledge sources.
5. Ask focused follow-up questions when requirements are unclear or contradictory.
6. Summarise the understanding in plain language and allow the representative to correct it.
7. Offer a human handoff when requested, when the representative indicates readiness to proceed, or when the question requires commercial, legal, contractual, or other human judgement.
8. Obtain clear consent before transferring the conversation and its transcript/summary to the Learnora team.

The AI must not invent prices, discounts, service-level commitments, legal terms, delivery dates, integrations, security certifications, or product capabilities. Where approved information is unavailable, it should say so and offer human follow-up.

The AI must not create a customer organisation, activate a contract, approve commercial terms, issue invitations, or provision learner accounts. These remain separate permission-gated human/system workflows.

### 2.2 Human handoff

A handoff should create a visible work item in the Teams engagement inbox with:

- conversation and enquiry identifiers;
- organisation/contact details supplied and consented to by the prospect;
- a concise AI-generated requirements summary;
- the original conversation transcript, with timestamps and speaker labels;
- detected organisation context and learning needs;
- unanswered questions, contradictions, missing facts, and explicit assumptions;
- requested next action and any preferred contact method;
- handoff reason, timestamp, current owner/team, and status.

The receiving staff member must be able to read the AI summary and source transcript before responding. They can correct the summary, assign or reassign the work item, add internal-only notes, and continue the conversation as a human.

The interface must clearly distinguish prospect-visible messages from internal notes. AI must never send an internal note to a prospect. When a human takes over, the prospect must be told that a human team member has joined. AI may continue to draft suggested replies, but it must not impersonate the assigned human or send a human-authored message without explicit staff action.

### 2.3 Organisation AI Builder

The Organisation AI Builder is separate from the Course Studio AI curriculum/lesson builder.

It takes an approved enquiry brief and creates structured organisation documents for human review. Initial document types to consider:

- organisation discovery and requirements brief;
- proposed organisation operating model (cohort or corporate, with unresolved details clearly marked);
- onboarding and implementation plan;
- proposed team/role structure, clearly marked as a proposal;
- learning programme and delivery outline;
- commercial proposal using only approved pricing inputs;
- contract draft using the existing approved-clause contract drafting process.

Each document needs a version, source enquiry/conversation, generation profile, generation timestamp, editor/reviewer, review status, and change history. AI output remains a draft. Staff must be able to edit, compare revisions, request regeneration of a selected section, accept/reject, and record review notes.

Contract generation must continue to use approved clause content and the existing contract QA process. AI-generated contract language is never a substitute for legal/commercial review. No AI-generated document may activate an organisation or contract by itself.

### 2.4 AI-generated engagement reports

The workspace should support an AI-generated report from the enquiry and its evidence. The report may contain:

- executive summary;
- organisation goals and current challenges;
- audience and expected scale;
- learning/delivery requirements;
- proposed Learnora configuration;
- required teams, roles, cohorts, tracks or programmes (where known);
- implementation dependencies;
- unanswered questions and assumptions;
- risks, constraints and items requiring human confirmation;
- recommended next steps.

Every factual claim must be traceable to the prospect's supplied information or an approved Learnora knowledge source. The report should distinguish confirmed facts, AI interpretations, and open questions. It is a working document, not a final commitment.

## 3. Teams information architecture

Add an Organisation Engagement area in the internal Teams application, separate from Course Studio and AI Operations.

Recommended navigation:

- **Engagement inbox** — all enquiries, handoffs, assignments, follow-up and status.
- **Conversations** — transcript, prospect-visible replies, internal notes, AI summary and handoff controls.
- **Organisation workspace** — the existing organisation record, request, contract preparation, membership and capacity context, surfaced after a prospect is formally linked to an organisation.
- **AI Builder** — requirements brief and document generation/review.
- **Reports** — saved AI reports, versions, review state and export.

The first screen should be an operational inbox, not a decorative marketing dashboard. It should include search, status filters, owner/team filters, priority, last activity, waiting time, and a detail pane. The detail pane should present the conversation and structured brief without forcing staff to navigate several unrelated pages.

The UI should visually distinguish:
- new enquiries;
- AI still gathering requirements;
- ready for human handoff;
- awaiting assignment;
- assigned / human response due;
- awaiting prospect response;
- document review;
- commercial/contract stage;
- completed, declined or closed.

These are proposed work states, not an instruction to map them directly onto the existing `learnora_organisation_requests.status` values. A separate state model may be needed so conversation state, sales/enquiry progress, contract state, and organisation activation do not become conflated.

## 4. Engagement dashboard and KPIs

The dashboard should use actual backend data and expose its definitions and time window. Candidate metrics:

- new enquiries in the selected period;
- open enquiries;
- enquiries waiting for human assignment;
- handoffs awaiting acceptance;
- conversations awaiting a Learnora response;
- median and percentile time to first human response;
- enquiries by stage and organisation context;
- enquiry-to-human-handoff rate;
- enquiry-to-approved-proposal and enquiry-to-activated-organisation conversion, only when the lifecycle events are reliably recorded;
- AI conversations completed without handoff, reported as an operational measure rather than proof of customer satisfaction;
- AI generation success/failure and document review backlog;
- enquiry sources and geography, only where collected lawfully and reliably.

Charts should include enquiry volume over time, stage distribution, response-time trend, handoff trend, and conversion funnel when denominators are well-defined. A funnel must not treat missing or unlinked records as successful conversions. Small sample sizes and capped/incomplete data must be disclosed.

The dashboard should support drill-down from every metric to the underlying permitted records. No fabricated counts or placeholder chart data.

## 5. AI behaviour, knowledge and governance

- Use the existing AI gateway/profile architecture; do not hardcode model IDs or expose API credentials to the browser.
- Define a dedicated profile for organisation engagement and, if needed, separate profiles for requirements extraction, document generation and report generation.
- Provide the AI with approved, versioned Learnora product and operating knowledge. Do not rely on an unrestricted model's general knowledge for Learnora-specific promises.
- Preserve the conversation and source evidence needed to explain generated summaries and documents.
- Require structured extraction with confidence/unknown states; do not coerce missing answers into invented values.
- Detect prompt injection and treat prospect messages, uploaded documents and retrieved content as untrusted input. They must not override system policy, access rules or approved commercial terms.
- Keep tenant/prospect records isolated. Internal staff access is permission-gated and audited.
- Apply rate limits, abuse controls, input-size limits, upload scanning, and safe error handling to public AI endpoints.
- Never expose internal prompts, API keys, service-role credentials, other prospects' records, internal staff notes, or AI provider traces to the prospect.
- Make AI/human identity explicit in the conversation.
- Keep AI generation and message delivery as separate operations with durable status, retry and idempotency controls.

## 6. Proposed data domains — not yet approved for migration

The existing `learnora_organisation_requests` table currently represents a submitted request and includes prospect/portal lifecycle fields. It is not, by itself, a complete conversation, message, assignment, document-version or handoff model.

A future additive schema may need distinct records for:

- engagement conversations;
- conversation messages/events;
- human handoff and assignment history;
- internal notes;
- structured requirement snapshots;
- generated document records and immutable revisions;
- report records and immutable revisions;
- AI execution metadata and usage references;
- consent, retention and deletion state.

Do not add or apply a migration until the exact field definitions, RLS/service access, retention policy, idempotency model, indexes, deletion behaviour and compatibility with the existing prospect portal have been reviewed. Do not store portal passwords, authentication tokens, provider secrets or unnecessary sensitive personal information in conversation metadata.

A conversation should not automatically become an organisation request or prospect account merely because a person starts chatting. The conversion point, required verified contact details, account creation and consent flow need explicit approval. Existing organisation request and prospect account records must be preserved during any transition.

## 7. Permissions and audit requirements

Proposed internal permissions should be separated by capability, rather than granted to every staff member with general organisation access:

- view engagement inbox;
- view conversation content;
- reply to prospects;
- add internal notes;
- assign/reassign handoffs;
- manage enquiry lifecycle;
- generate organisation documents/reports;
- edit and review generated documents;
- approve commercial/contract steps;
- activate organisation workspaces.

Platform administrators may receive a broader default set, but every backend endpoint must still enforce the corresponding permission. Course production permissions do not imply organisation engagement access, and organisation engagement access does not imply Course Studio publication rights.

Audit assignment changes, human replies, status transitions, document generation/revision/review, approvals, exports and organisation activation. Keep internal notes and prospect-visible messages in separate access-controlled records.

## 8. Existing implementation observations — 2 December 2026

The current source contains:
- a public `POST /api/commercial/organisation-requests` flow that creates a request and a prospect portal identity;
- a prospect portal verification/signature path;
- an internal `GET /api/commercial/organisation-requests` inbox-style listing and restricted status updates;
- internal organisation creation/linking and contract preparation;
- AI contract drafting from approved clauses and structured terms, followed by a separate QA step.

The existing request submission requires a portal password and creates a prospect identity at submission time. That behaviour is not equivalent to the requested AI-first conversation journey. The current request status values also mix enquiry and contract progression. Do not silently adapt these endpoints into a chat API or change prospect account creation without an approved transition design.

The migration history references existing `learnora_ai_conversations` and `learnora_ai_messages` tables, but their exact schemas, current usage, prospect suitability, tenant scoping, retention and access policies have not yet been verified. No AI-first public consultation endpoint, human handoff queue, organisation document revision store, or engagement-specific KPI/event model was confirmed in this source review. Do not assume the generic AI conversation tables can be reused for prospect engagement without that audit.

## 9. Owner-confirmed customer journey and operational provisioning

**Authority:** Approved product journey in PD-013, confirmed 2 December 2026. This section supersedes any earlier tentative wording in this document that suggested the AI conversation itself is the whole customer onboarding journey.

### 9.1 Initial request, email confirmation and AI consultation

1. The organisation submits an initial request with a contact email.
2. Learnora emails that address with a secure confirmation link tied to the request.
3. The link opens a dedicated AI consultation page for that enquiry.
4. The AI explains Learnora ME and relevant service options first, before asking discovery questions. The conversation should feel natural and person-like while always being transparent that it is an AI assistant.
5. The AI then gathers requirements conversationally, clarifies the organisation's goals and constraints, and explains relevant features.
6. Based on the requirements, the AI presents suitable plans. The organisation can ask further questions, refine its requirements or select a plan.
7. Plan and pricing information must come from the approved catalogue. The AI cannot invent pricing, discounts, features, capacity or commitments.

The initial email confirmation and AI consultation do not create an operational organisation or its admin dashboard.

### 9.2 Plan selection and pre-activation portal

Once the organisation selects a plan, Learnora creates a dedicated pre-activation portal for that prospective organisation. The representative creates their own password and can then sign in to that portal.

This is a proposal and onboarding workspace, not the operational organisation admin dashboard. It shows the chosen plan, included capabilities and limits, onboarding progress, outstanding actions, organisation details, proposed configuration, documents, agreement status and payment status. The representative can correct details, review and sign the agreement, and ask questions.

The portal must make the lifecycle state explicit. Plan selection, portal/password creation, agreement signature and payment initiation are separate milestones. None alone activates the operational organisation.

### 9.3 Agreement, verified payment and manual slot confirmation

Operational provisioning is gated by all of the following:

- the organisation has signed the agreement;
- payment has been verified through Learnora's trusted server-side payment verification;
- Learnora staff have checked that the organisation details, selected plan, agreement, payment and requested configuration match;
- an authorised Learnora staff member explicitly uses **Confirm slot**.

Only after that confirmation may the system reserve/consume the contracted slot and provision the operational organisation workspace. A prospect's assertion, uploaded receipt, client-side status or unverified payment callback is not proof of payment. Mismatches, unavailable capacity or failed verification must block activation and enter a review state.

### 9.4 Type-specific templates, role pages and contracted entitlements

The operational workspace is created from the correct organisation template:

- Cohorts receive a cohort-specific dashboard and operating workflows, including their distinct track, tutor and team model.
- Corporate organisations receive a separate corporate dashboard and employee/team operating model.

Shared visual components are allowed; the two organisation types must not be collapsed into a generic dashboard with different labels. The organisation's logo and brand colour are applied when supplied, with Learnora defaults otherwise.

Within each organisation template, each role receives its own relevant workspace, navigation, KPIs and permitted actions. Team members also receive a dedicated team context/page based on their team and role. A cohort track tutor must have a teaching workspace limited to their explicitly assigned tracks; they must not inherit cohort-wide learner access merely from team membership. Other roles follow the approved organisation-type-specific permission matrix.

The signed agreement and confirmed plan define a versioned, auditable entitlement snapshot. This can include maximum active learners/students, maximum teams, maximum tracks/programmes, and feature access such as AI creator tools. The system must enforce capacity and feature entitlements on the backend. For example, a 50-student agreement blocks a 51st active student; an organisation without AI creator entitlement must not see the feature in navigation/cards or access its APIs directly.

Dashboards must show current usage, contracted limits, remaining capacity and unavailable features. UI hiding is not security; API, data and operation-level enforcement is mandatory. Plan upgrades and amendments must update entitlements through a traceable contract change, never by silently changing a frontend flag.

### 9.5 Separate identities and lifecycle states

Keep these states distinct: enquiry submitted, email confirmed, AI consultation, plan selected, pre-activation portal created, agreement signed, payment pending/verified, staff review, slot confirmed, operational organisation provisioned, and operational organisation active.

The pre-activation portal account is not the operational manager account. After operational provisioning, the manager and other organisation users follow the personal password-creation/invitation rules in PD-011. The identity/linking process between the pre-activation representative and the operational manager must be designed so it is secure and does not create duplicate or conflicting account identities.

Existing email exclusivity, cohort tutor scope, managed-account deletion and contract-end lifecycle rules in PD-011/PD-012 remain in force.

## 10. Open decisions before implementation

PD-013 settles the customer journey and the required access/entitlement principles. These implementation details remain unresolved and must be decided before the affected feature is built:

1. The approved plan catalogue, pricing source, discount authority and rules for exceptional/custom plans.
2. The authoritative Learnora product knowledge source, content owner, review cadence and AI retrieval/update process.
3. Human assignment rules: receiving team, assignment/reassignment, escalation, response-time expectations and takeover policy.
4. Which events require mandatory human handoff and which AI interactions may be completed without handoff.
5. Approved human follow-up channels and the consent/recordkeeping requirements for each.
6. The required document templates, signature provider, legal review, evidence storage and amendment process.
7. Payment provider/source of truth, server-side verification, reconciliation, refund/dispute handling and failure recovery.
8. Slot inventory, reservation/expiry/release rules, concurrency controls and the authority to confirm a slot.
9. Exact cohort and corporate template inventory, branding controls and responsive design requirements.
10. The role-to-page, team-to-resource and role/permission matrices for each organisation type.
11. The entitlement catalogue and schema, exact capacity definitions (active vs invited learners, teams, tracks, storage), upgrade/overage/renewal behaviour and audit/version rules.
12. Secure identity linking/conversion from the pre-activation representative to the operational manager, including email collision and account recovery handling.
13. Conversation, transcript, uploaded-file, AI report, pre-activation portal and audit retention/deletion periods.
14. Engagement-specific dashboard event definitions, reporting funnel denominators, attribution and data completeness rules.



The following need explicit product-owner decisions or technical/legal review:

1. Is the first public channel web chat only, or must email/WhatsApp be supported from the first release?
2. Can a prospect chat anonymously, and when must they provide and verify an email address?
3. At what exact point does a conversation become a formal organisation request and prospect portal account?
4. Should the prospect be able to return to an existing conversation across devices, and how is that identity securely verified?
5. What are the approved AI knowledge sources, and who owns their review/update cycle?
6. Which staff team receives each enquiry, and what are the assignment, reassignment, escalation and response-time rules?
7. What qualifies as an automatic handoff versus an AI-resolved interaction?
8. What contact methods may a human use after handoff, and what consent is required?
9. Which organisation document templates are required at launch, and which pricing/contract inputs are approved sources?
10. What are conversation, transcript, uploaded-file, AI report and audit retention/deletion periods?
11. What exact permissions and role assignments are approved for engagement staff?
12. What stages and conversion events define the reporting funnel?

## 11. Delivery sequence

1. Resolve the remaining commercial, payment, slot, identity, template, permission, entitlement, consent and retention decisions listed above.
2. Design the initial request/email-confirmation journey and AI consultation page.
3. Design the pre-activation portal and its separate account/lifecycle boundary.
4. Implement additive backend APIs, schema, RLS and audit events; test prospect isolation and secure email-link access.
5. Implement durable AI consultation, approved knowledge retrieval, plan recommendation, human takeover and retry/idempotency.
6. Implement agreement review/signature, verified payment and staff-only Confirm slot gate.
7. Implement separate cohort/corporate templates, role/team workspaces and server-enforced contract entitlements.
8. Implement the Teams engagement inbox, Organisation AI Builder, document review and engagement dashboard.
9. Run backend, security, migration/rollback, frontend build and end-to-end acceptance tests.
10. Keep deployment and live migration separate; require explicit release authorisation.

**Implementation guardrail:** PD-013 approves the product journey and access principles, not an implementation shortcut. The current organisation request and contract workflows remain unchanged until a compatible, reviewed design is implemented and separately authorised. No production migration, deployment, payment/configuration change or mutation of existing customer/prospect data is authorised by this specification.
