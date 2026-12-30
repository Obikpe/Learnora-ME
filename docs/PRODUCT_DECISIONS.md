# Learnora Product Decision Register

**Status:** CURRENT — authoritative record of explicit product-owner decisions  
**Last reviewed:** 14 December 2026  
**Repository:** `Obikpe/Learnora-ME`  
**Applies to:** Learnora ME, Learnora Teams, cohorts, corporate organisations and independent tutors

This register records explicit product-owner decisions. It does not turn proposals, code observations, historical implementation notes or assumptions into approved product requirements. Where a detail is not settled here or in a current approved domain specification, it remains unresolved and must not be invented during implementation.

## 1. Authority and use

This is the authoritative register for explicit cross-product decisions. Domain specifications remain authoritative for detailed workflows within their scope, provided they do not contradict a decision recorded here.

When a decision changes, add a dated entry identifying the previous rule, the replacement, affected documents and compatibility implications. Update the affected specifications and roadmap in the same documentation workstream. Do not silently rewrite historical records.

Decision status:
- **APPROVED:** explicitly confirmed by the product owner.
- **UNRESOLVED:** required detail is missing or sources conflict; implementation must stop at that boundary.
- **SUPERSEDED:** replaced by a later numbered decision; retain the history and link to the replacement.

## 2. Approved product decisions

### PD-001 — Product implementation sequence

**Status:** SUPERSEDED by PD-006  
**Confirmed:** 21 November 2026

The implementation sequence is:

1. Complete only the normal individual learner experience in Learnora ME.
2. Build the separate Learnora Teams website, including its internal course/content production workflows.
3. Return to normal Learnora ME to implement the corporate organisation experience.
4. Build independent tutor functionality separately.

This was the original implementation sequence and is retained as historical context. Its priority ordering was superseded on 30 November 2026 by PD-006. It does not cancel deferred product capabilities or authorise deletion of their code, schemas, permissions, migrations, accounts or historical records.

Cohort functionality and existing cohort accounts, access rules, assignments, progress and historical data must be preserved during the individual learner phase. Do not build corporate organisation, independent tutor or Teams workflows as part of the current individual learner implementation. Shared changes are permitted only when necessary for the individual learner work, security, compatibility or regression prevention.

**Supersedes:** Older roadmap sequencing that places organisation/cohort completion before the individual learner journey, and older implementation ordering that treats creator/tutor work as part of the immediate learner release.



### PD-002 — Learnora ME and Learnora Teams are separate products

**Status:** APPROVED  
**Confirmed:** 21 November 2026

- **Learnora ME** is the customer-facing learning website. In the current phase, its priority is the normal individual learner experience.
- **Learnora Teams** is a separate website and workspace for authorised internal teams to manage course/content production and related internal operations.
- Learnora Teams is not the corporate organisation portal.
- The existence of internal staff routes or Course Studio functionality inside Learnora ME is an implementation detail and does not redefine the intended product boundary.
- Do not merge the cohort, corporate organisation, independent tutor and internal staff contexts into one generic workspace.

### PD-003 — AI course production belongs to Learnora Teams

**Status:** APPROVED  
**Confirmed:** 21 November 2026

The intended product responsibility is:

- Learnora Teams owns authorised AI-assisted course and lesson creation, curriculum/lesson production workflows, production review, acceptance and publishing.
- Learnora Teams users can also upload their own human-produced lesson videos and other permitted lesson assets.
- Normal Learnora ME is the learner-facing delivery website. It renders and serves accepted/published course content and associated media through the approved backend and storage/delivery architecture.
- Normal learner-facing Learnora ME is not the intended AI course-authoring or AI video-production workspace.

The earlier transitional Course Studio prototype in Learnora ME is no longer the target authoring surface. The active AI Course Studio implementation now lives in Learnora Teams at `frontend-team/app/course-studio/page.tsx`. Learnora ME must remain learner-facing and must not expose internal AI course-authoring or video-production controls.

This decision does not authorise a storage migration, provider change, production migration, deployment or destructive content operation.

### PD-004 — Cohorts and corporate organisations are distinct domain models

**Status:** APPROVED  
**Confirmed:** 21 November 2026; track/team and tutor-invitation clarification: 28 November 2026

A cohort is not merely a corporate organisation with a different label. Cohorts and corporate organisations may both have teams, members and learning resources, but their team structures, responsibilities, tutor relationships, assignments, dashboards, permissions and operating workflows are distinct.

A cohort has its own teams, and its tracks are separate learning/teaching structures. A track is not a team. Cohort team members may be assigned to one or more tracks according to their responsibilities; team membership alone does not grant access to every track.

The active management account oversees all tracks in the cohort. Tutors are invited to teach specific tracks through track-specific invitation links. A tutor may teach multiple tracks only through explicit additional track invitations. A track may have multiple tutors/co-tutors. Before sending an additional invitation, management must see a confirmation warning if the tutor already has an active track assignment, if the selected track already has a tutor, or both.

Tutor visibility is restricted to the track(s) explicitly assigned to that tutor. A tutor must not see learners, rosters, profiles, progress, submissions, assessments, reports or exports belonging to another unassigned track. These restrictions apply even if the tutor belongs to a cohort team. The management account retains cohort-wide oversight within its authorised responsibilities.

Do not model cohorts as simply:
- an organisation with a roster;
- a list of learners and courses;
- a corporate team with a different name; or
- a single track assignment without the cohort's team and tutor operating model.

The exact cohort team taxonomy, membership rules and operational responsibilities beyond these confirmed track/team and tutor-access rules remain unresolved. See the unresolved items below. Earlier assistant-generated suggestions about permanent teams, time-bound cohorts, simultaneous team/cohort memberships, 70% progression gates or specific contract-capacity rules are proposals only unless independently confirmed by the product owner; do not treat them as approved requirements.

Corporate organisation teams and workflows must be documented independently. The existence of cohort teams does not define the corporate organisation team model, and vice versa.

### PD-005 — Preserve existing cohort data and access during individual learner work

**Status:** APPROVED  
**Confirmed:** 21 November 2026

During the current individual learner phase:
- Preserve existing cohort accounts and identity/access paths unless a narrowly scoped compatibility or security correction is required.
- Preserve cohort membership, team relationships, tutor assignments, track/course/lesson assignments, progress, assessment evidence and historical records.
- Do not silently convert cohort identities to individual learner identities.
- Do not delete cohort functionality because its broader workflow is deferred.
- Any necessary shared change must include explicit regression protection for cohort access and data.

This is a preservation requirement, not approval of any particular long-term cohort identity schema.

### PD-006 — Customer authoring permissions are separate from internal AI production

**Status:** APPROVED  
**Confirmed:** 21 November 2026

Internal Learnora Teams AI production permission does not automatically extend to:
- corporate organisation owners, administrators or teams;
- cohort tutors;
- independent tutors; or
- ordinary learners.

Any later customer-facing course authoring capability must be specified separately for its relevant product context, with its own roles, resource ownership, review/publication authority and permission rules. AI production access is not implied for every organisation; any selected-organisation AI build capability requires an explicit product-owner decision and permission model. External/independent tutors do not receive AI course-building access.

### PD-007 — Historical examples are not evidence of current customer access

**Status:** APPROVED  
**Confirmed:** 21 November 2026

WitStart was used as an example of a cohort context. It is not evidence that an active customer organisation currently exists or that a current user has a live organisation entitlement.

Preserve historical WitStart records and migration history. Do not infer live product access from a legacy role constant, route, migration, table row mentioned in an old audit or historical engineering note. Current live state requires current, read-only evidence from the relevant system.

### PD-008 — Documentation governs implementation

**Status:** APPROVED  
**Confirmed:** 21 November 2026

The repository documentation is the source of truth used for product and engineering implementation. It must be accurate, internally consistent and explicit about:
- approved product decisions;
- current versus intended architecture;
- implementation status and verification evidence;
- deferred capabilities;
- historical decisions;
- unresolved requirements; and
- migration, compatibility and release constraints.

Do not infer requirements from route names, code structure, schema names or isolated historical notes. If the documentation is unclear or contradictory, reconcile it or ask the product owner before implementing the affected behaviour.

### PD-009 — No unapproved production operations

**Status:** APPROVED  
**Confirmed:** 21 November 2026

Documentation work does not authorise application implementation, production deployments, live database mutations, migration application, storage changes, secret/configuration changes or destructive data operations. Each requires the product owner's separate explicit approval.

### PD-011 — Shared organisation management and invitation-based account activation

**Status:** APPROVED
**Confirmed:** 21 November 2026

When a customer organisation request is processed and an organisation is created, its type must be established as either a **cohort** or a **corporate organisation**. The two types share a top-level management pattern but retain distinct operating models, team structures and administrator responsibilities.

Both organisation types have:
- An active **manager** who coordinates the organisation's overall operation.
- A formal **management team**. The manager belongs to and leads this team.
- Other teams created under that organisation by the manager.
- Administrators appointed by the manager, each with a defined role and responsibilities.

The manager has organisation-wide management access to everything that the specific organisation is entitled to access, including its teams. This does not grant access to other organisations or internal Learnora staff capabilities. The manager establishes the organisation's teams and appoints its administrators.

Administrators do not automatically inherit the manager's full access. Their permissions and responsibilities follow their assigned roles. For example:
- In a **cohort**, the coordinator is responsible for placing learners into the cohort's configured tracks and assigning tutors to those tracks. Other cohort administration duties are assigned according to each administrator's role.
- In a **corporate organisation**, the coordinator onboards the organisation's learners/employees into the relevant learning teams. Other corporate administration duties are assigned according to each administrator's role.

The management team is a real organisation team, not merely a label for a collection of unrelated platform functions. Learner support, assessment/quality, programme operations and reporting do not need separate teams by default; the manager, coordinator or an administrator may take responsibility for those functions.

#### Organisation onboarding and account activation

Managers, coordinators and administrators may initiate onboarding and create an invitation/provisioning record for an intended person, including the intended organisation, team or learning context and assigned role. They must not create the person's completed login credentials or set the person's password on their behalf.

For every organisation type:
1. An authorised manager or administrator initiates the person's onboarding and supplies the relevant organisation and role details.
2. The system sends an invitation email to the intended person's email address. The email identifies the relevant organisation and communicates the role/context for which the person is being onboarded.
3. The email contains an activation link.
4. The intended person follows the link and is taken to the account activation flow, where they create their own password and complete account activation.
5. The invitation/activation link expires **48 hours** after it is issued.

The organisation-side action is therefore an invitation/onboarding action, not full account creation. The invited person must personally complete activation. This rule applies to managers, coordinators, administrators, tutors, learners/employees and other organisation users; no organisation role may bypass the person's own activation step.

The invitation flow must be designed so that an expired or invalid link cannot activate an account. The exact resend, revoke, duplicate-invitation and expired-invitation recovery behaviour remains to be specified before implementation. Invitation tokens must be treated as sensitive, single-purpose credentials and must not expose passwords or reusable secrets in email content.

This decision establishes intended product behaviour. It does not approve a database migration, live account provisioning, email-provider/configuration change or deployment.

### PD-010 — Customer operating-model scope must be defined before implementation

**Status:** APPROVED — scope and modelling requirement only; detailed relationships remain unresolved  
**Confirmed:** 20 October 2026

The customer-side architecture must explicitly define and distinguish corporate organisations, learning cohorts, teams and instructor-led programmes. The operating-model work must account for cohort-based, employee and other organisation contexts, and for organisation owners/administrators, employees, team managers, cohort managers, tutors, programme managers and learners. Learnora internal administrators and internal staff are a separate product/trust boundary and are not customer organisation roles.

These actor categories and domain concepts define the scope that the architecture must address. They do not, by themselves, approve a final hierarchy, role inheritance model, team/cohort duration rule, simultaneous memberships, tutor assignment cardinality, contract entitlement model or progression threshold. Those relationships must be specified and approved before implementation.


### PD-012 — Cohort tutor assignment, organisation-managed account deletion and contract-end lifecycle

**Status:** APPROVED for the product behaviours below; technical erasure, audit and retention controls remain to be specified  
**Confirmed:** 21 November 2026; identity/deletion clarification: 21 November 2026; track/team and tutor-invitation clarification: 28 November 2026

#### Cohort track tutor assignments

- Every learning track configured for a cohort must have at least one tutor assigned.
- Tracks and teams are separate structures. Team members may be assigned to tracks; a track is not itself a team.
- The cohort management account oversees all tracks. Other members, including tutors, receive access according to their explicit track assignments and responsibilities.
- Tutors are invited to teach specific tracks through track-specific invitation links, which follow the 48-hour activation-link expiry rule in PD-011. Each additional track requires a separate explicit invitation/assignment.
- A tutor may be assigned to more than one track, and a track may have multiple tutors/co-tutors.
- Before sending an invitation, management must see a confirmation warning if the tutor already has an active track assignment, if the selected track already has a tutor, or both. The warning identifies the relevant existing assignment(s) and requires explicit confirmation before the invitation is sent.
- These warnings are confirmation gates, not prohibitions. The invitation must not be sent until management confirms.
- A tutor can see only learners and learning information in their explicitly assigned track(s). They cannot see learners in another, unassigned track, including through rosters, profiles, search, progress, submissions, assessments, reports or exports.
- Team membership does not expand a tutor's track visibility.

#### Exclusive email identity across individual and organisation-managed accounts

- An email address already associated with an organisation-managed account (including a cohort account) cannot be used to register or operate a normal individual Learnora learner account.
- An email address already associated with a normal individual Learnora learner account cannot be used to create or activate an organisation/cohort-managed account.
- The same email must not hold both account contexts simultaneously. This is a two-way exclusivity rule, not merely a restriction on individual registration.
- The rule applies to tutors and other organisation-managed users as well as organisation/cohort learners.
- When an organisation/cohort-managed account is deleted following access revocation, its identity and associated account data are deleted. The email is no longer reserved by that deleted account and may be used for a new account, subject to the normal registration/invitation checks. No automatic conversion or transfer of the deleted account's data occurs.

#### Cohort access revocation and account deletion

A cohort coordinator may revoke a learner's or tutor's access to Learnora. For an organisation/cohort-managed learner or tutor, revoking that person's access means deleting that managed account and its associated learner/tutor data, not merely disabling a cohort membership while retaining the account and data. The account and data are not retained as an identifiable dormant record.

This deletion applies to the organisation/cohort-managed account context. It must not delete shared platform resources merely because the person interacted with them. The exact dependent-record inventory, deletion transaction, security/audit evidence that may be retained without retaining the person's learning data, failure handling and any legally required exceptions must be specified before implementation. The organisation/cohort must not retain a learner roster or personal learning history as a workaround for deletion.

#### Cohort end and organisation contract end

- A cohort ending does not mean its parent organisation ends or should be deleted. The same organisation may start another cohort under a new cohort identity.
- When an organisation's contract ends, the organisation record itself must remain.
- At the contract-end point, retain an aggregate count of the learners associated with that organisation at that time. Retain the organisation record and this count, not the learner identities, roster, team membership or associated learner data covered by this rule.
- The organisation's Learnora access must be denied if no new contract is signed.
- A later contract may allow the organisation to operate again and create a new cohort, but it does not revive the deleted cohort's learner accounts or restore deleted learner/team data.

The retained count is a numeric organisation-level aggregate; it must not be possible to reconstruct an identifiable learner roster from it. The exact technical deletion sequence, backup/log/processor expiry, narrowly required legal or financial retention exceptions, and non-personal security audit design remain to be specified. These details do not weaken the approved requirement to delete organisation-managed learner data and preserve only the organisation record and learner count at contract end.

This decision does not authorise production deletion, anonymisation, account changes, database operations, migrations or deployment.
### PD-006 — First-user readiness and Teams course production are immediate parallel priorities

**Status:** APPROVED  
**Confirmed:** 30 November 2026

The product owner has reprioritised the near-term release sequence because the first individual learners are ready to create accounts while the initial course catalogue is not yet populated.

The immediate priorities are:
1. Keep learner registration, email verification, sign-in, onboarding and the empty-catalogue experience ready for the first individual users in Learnora ME.
2. Build and verify Learnora Teams' internal course-production workflow in parallel, with AI Course Studio as the primary course-authoring path.
3. Produce, review, accept and publish the first real courses through Teams before directing learners to begin lessons.
4. Complete the remaining individual learner learning journey against real published courses.
5. Resume the corporate organisation and independent tutor workstreams only after the first-user and initial-course release gates are satisfied.

This changes implementation priority only. It does not merge Learnora ME and Learnora Teams, make Teams a corporate portal, relax individual/cohort/organisation access boundaries, or move AI authoring into the learner website.

Course Studio production still requires its approved Supabase migrations, server-side AI provider credentials, private R2 storage configuration and GitHub Actions renderer secrets. This decision does not authorise applying production migrations, changing secrets, deploying either website, or modifying production course records. Those actions require their own explicit approval.


## 3. Unresolved decisions and documentation conflicts

The following items are deliberately unresolved. They are not implementation permission.

| ID | Topic | What must be resolved |
|---|---|---|
| UR-001 | Cohort operating/team model | The cohort has a management team led by its active manager, who oversees all tracks and appoints role-scoped administrators. Tracks are separate from teams; team members may be assigned to tracks. The coordinator places each learner on one fixed track and invites tutors to specific tracks through track-specific invitation links. Every track requires at least one tutor. A tutor may teach multiple tracks and a track may have multiple tutors, but management must confirm warnings before sending an additional invitation where the tutor already has an active track or the selected track already has a tutor. Tutors can see learners and learning data only in their assigned tracks, never other tracks. The complete team taxonomy, membership rules and remaining detailed permissions remain unresolved. Do not create separate support, assessment, operations or reporting teams by default. |
| UR-002 | Corporate organisation model | Corporate organisations have an active manager and management team. The manager creates other teams and appoints role-scoped administrators. The corporate coordinator onboards learners/employees into the relevant learning teams. Corporate team taxonomy, team managers, cohort-based/employee/other contexts, programmes, tutor relationships, contracts/entitlements, dashboards and detailed permissions still require specification. |
| UR-003 | Exclusive email identity and activation | The target rule is one mutually exclusive email identity: an email used by an individual learner cannot be used by an organisation/cohort-managed account, and vice versa. Deleting an organisation/cohort-managed account releases that email for a new registration/invitation; no account data is transferred. The canonical identity registry, race-safe uniqueness, legacy conflict reconciliation, organisation/cohort membership cardinality (including whether one managed identity may belong to more than one customer organisation or cohort), and migration plan remain unresolved. Preserve existing records until an approved migration/transition plan exists. |
| UR-004 | Invitation and account-deletion mechanics | Specify invitation resend/revoke/duplicate/recovery; technical tutor invitation acceptance, expiry and revocation lifecycle; the dependent-record inventory and atomic deletion process for organisation/cohort-managed learner/tutor accounts; security audit evidence that may remain without retaining learner data; backup/log/processor expiry; and legally required exceptions. The product outcome is settled: revocation deletes the managed account and its associated data. |
| UR-005 | Independent tutor model | Define the independent tutor product context and lifecycle separately from cohort tutors and organisation tutors. |
| UR-006 | Customer authoring | Define what selected corporate organisations may author, whether any AI capability is allowed, and the distinct non-AI authoring/upload/review/publishing rules for tutors and cohort teams. |
| UR-007 | Transitional Course Studio | Define the eventual transition from the current Learnora ME Course Studio prototype to Learnora Teams, including shared APIs, data ownership, media upload, review and publishing. Do not move code until dependencies and acceptance criteria are documented. |

| UR-009 | Current implementation versus live state | Revalidate dated code/schema/CI/deployment claims before presenting them as current. Historical audit snapshots must retain their dates and limitations. |
| UR-010 | Contract-end data lifecycle | Implement the approved outcome safely: retain the organisation record and numeric learner count at contract end; delete the covered learner identities, roster, team membership and associated learner data; deny access without a renewed contract. Specify atomic erasure, backup/log/processor expiry, narrow legal/financial exceptions and non-identifying security audit retention. A later cohort is a new cohort and does not restore deleted data. |

## 4. Documentation alignment status — 28 November 2026

The following documents have been checked against the approved decisions in this register. This is documentation status only; it is not evidence that the corresponding code, database or live product behaviour has been implemented.

| Document | Alignment status |
|---|---|
| `docs/README.md` | Updated with current product boundaries, sequence and a status register that separates documented decisions from unresolved specifications and live-state evidence. |
| `docs/PRODUCT_ENGINEERING_SPEC.md` | Updated to remove the obsolete claim that cohort learner records are retained after cohort closure and to distinguish approved email exclusivity/deletion outcomes from unresolved identity architecture. |
| `docs/ACCOUNT_AND_ORGANISATION_ARCHITECTURE.md` | Updated to replace the account-release implementation sequence with the current product sequence and approved deletion outcomes. Historical source observations and proposals remain labelled as historical. |
| `docs/COHORT_OPERATING_MODEL.md` | Records approved cohort track/tutor rules, account deletion on revocation, contract-end aggregate retention and the remaining technical/domain questions. |
| `docs/ROADMAP.md` | Current sequence follows PD-001. Historical launch ordering and the former account-release wording are labelled as superseded; the current product outcome is managed-account deletion. |
| `docs/LEARNER_JOURNEY_PHASES_1_5.md` | Historical implementation record explicitly states that it does not override the current individual learner → Teams → corporate organisation → independent tutor sequence. |
| `docs/AI_COURSE_PRODUCTION_AND_MEDIA_ARCHITECTURE.md` | Retains the separate Teams production and learner-delivery boundary, including Teams video uploads. Existing Course Studio placement remains transitional; migration/transition is not authorised. |
| `docs/FREE_LAUNCH_AND_PAID_EXPANSION_PLAN.md` | Its 31 October sequence is explicitly historical; free-access and paid-system preservation requirements remain subject to PD-001 and later decisions. |
| `docs/ENGINEERING_HISTORY_AND_DECISIONS.md` | Historical chronology is preserved. The older cohort-closure retention proposal is now explicitly marked superseded by PD-012. |

### Still open before the affected future features can be implemented

- Cohort team taxonomy and the exact relationship between tracks, teaching groups/teams and learner groups.
- Complete corporate organisation team taxonomy, operating workflows and permission matrix.
- Invitation resend, revoke, duplicate-invitation and expired-link recovery behaviour.
- Canonical identity architecture, race-safe uniqueness, legacy identity conflict/migration plan and whether one organisation-managed identity may belong to more than one customer organisation or cohort.
- Complete managed-account deletion inventory, atomicity/failure handling, sessions/tokens/invitations, non-identifying audit evidence, backup/log/cache/export/processor expiry and narrowly required legal/financial exceptions.
- Contract renewal/reactivation/grace-period and manager-visibility rules.
- Tutor assignment warning copy and detailed bulk/reassignment/removal audit behaviour.
- Current live Supabase/Vercel state and historical security/migration findings requiring separate evidence-based verification.

Do not resolve these by inventing defaults. Keep them unresolved until the product owner or the appropriate technical/legal review supplies the missing decision.



### PD-013 — AI-led organisation consultation, pre-activation portal and contract-bound provisioning

**Status:** APPROVED — product journey and access principles; detailed commercial catalogue, payment verification and technical lifecycle remain to be specified  
**Confirmed:** 2 December 2026

This decision establishes the customer acquisition, pre-activation and activation journey for cohort and corporate organisation customers. It supplements PD-011 and PD-012; it does not replace their existing staff invitation, account identity, cohort tutor or deletion rules.

#### 1. Enquiry and AI consultation

1. An organisation representative submits an initial request and contact email.
2. Learnora sends a confirmation email to that address. The email contains a secure link to the organisation's dedicated AI consultation experience.
3. The representative follows the link to confirm/re-enter the enquiry and communicate with Learnora's AI. The link must be securely bound to the enquiry and must not expose reusable credentials or another organisation's information.
4. The AI must explain Learnora ME and the relevant service options before conducting detailed discovery. It should feel like a natural, helpful conversation rather than a rigid questionnaire.
5. After explaining the product, the AI asks focused questions to understand the organisation type and goals, intended learners, scale, delivery model, programmes/tracks, team requirements, desired capabilities, constraints and implementation expectations.
6. The AI uses the confirmed requirements to present suitable plans/options. The representative may ask follow-up questions, clarify requirements or choose a plan.
7. The AI must use approved Learnora product knowledge and approved plan/pricing data. It must not invent capabilities, discounts, pricing, contract clauses, delivery dates, security promises or service commitments. Unknown or exceptional requirements are escalated to a human Learnora team member.

The initial request/email confirmation is not the creation or activation of the operational customer organisation. The consultation conversation and the formal organisation/customer lifecycle must remain distinct.

#### 2. Dedicated pre-activation organisation portal

When the representative selects a plan, Learnora creates a dedicated, authenticated pre-activation workspace for that prospective organisation. The representative establishes their own password through the secure activation process.

This workspace is a customer-facing proposal/onboarding portal, **not** the operational organisation admin dashboard. It allows the representative to:

- view the selected plan and its included features/limits;
- see the onboarding/provisioning progress and outstanding steps;
- review and correct the organisation details and requirements;
- review the proposed organisation setup and relevant documents;
- ask questions and receive responses through the approved communication channel;
- review and sign the agreement;
- see payment instructions/status and whether payment has been verified;
- understand when Learnora staff review and confirm the reserved slot.

The portal must clearly distinguish proposed, submitted, verified, approved and completed states. Selecting a plan, creating the portal, signing an agreement or initiating payment does not independently activate the operational organisation.

The pre-activation identity and portal must be isolated from operational organisation users and must not expose the operational admin dashboard, learner data, internal staff tools or another prospect's records.

#### 3. Agreement, payment and Learnora slot confirmation

Operational provisioning follows a controlled sequence:

1. The prospective organisation reviews and signs the agreement.
2. Payment is made through the approved payment process and independently verified by Learnora's trusted payment-verification mechanism.
3. Learnora staff review the submitted details against the selected plan, signed agreement, payment confirmation and requested organisation configuration.
4. An authorised Learnora staff member explicitly selects **Confirm slot** only after the agreement and payment have been verified and the details match.
5. The confirmation action reserves/consumes the applicable contracted capacity and triggers creation of the operational organisation environment from the correct template and approved entitlements.

The system must not treat a browser redirect, uploaded payment screenshot, prospect assertion or unverified callback as proof of payment. Payment verification, agreement status, slot availability, staff authority, idempotency and audit evidence must be enforced server-side. Failed or mismatched checks must block activation and show a clear review state.

The exact payment provider/source of truth, reconciliation and refund/dispute behaviour, slot inventory/reservation rules, staff permission, and failure/reversal handling remain to be specified. This decision does not authorise a live payment, financial or production operation.

#### 4. Organisation templates, roles and dedicated workspaces

The operational environment is created from a template selected by the confirmed organisation type and contracted configuration. At minimum:

- A **cohort** uses its own cohort-specific dashboard, team/track/tutor workflows and role-specific pages.
- A **corporate organisation** uses a distinct corporate dashboard, team/employee workflows and role-specific pages.

These are different operating models, not one generic dashboard with labels changed. Templates may share visual components and infrastructure, but their navigation, KPIs, workflows, terminology, permissions and data scopes must reflect their respective operating model.

The template is branded with the organisation's logo and brand colour where supplied and approved, with a consistent Learnora fallback when branding is absent. Branding must not change the underlying permission or entitlement model.

Each role receives a workspace and navigation appropriate to its responsibilities. For example, a cohort administrator/manager has cohort-wide management capabilities within the contract, while a cohort tutor receives a track-scoped teaching workspace and can access only assigned track learners and learning data, in accordance with PD-012. Corporate roles have their own role-specific scope. Team members receive a dedicated team context/page based on their team membership and assigned role; team membership alone must not widen their permissions.

The role-to-page, team-to-resource and administrator permission matrices must be documented for each organisation type before implementation. UI visibility is not a security boundary: every protected API and data operation must enforce the same server-side authorisation.

#### 5. Contract entitlements and hard limits

The signed agreement and confirmed plan are the authoritative source for the organisation's contracted capabilities and limits. The operational workspace must reflect only the entitlements included in that agreement.

Contract entitlements may include, as applicable:

- maximum active learners/students;
- maximum teams;
- maximum tracks or programmes;
- included storage/media or other metered capacities;
- availability of AI course/lesson creation or other AI tools;
- other explicitly contracted modules and capabilities.

The system must enforce limits server-side at the operation that would exceed them. For example, if the agreement permits at most 50 students, the organisation cannot add a 51st active student. If AI creation is not included, its navigation entry, dashboard cards, actions and direct API access must all be unavailable to that organisation. Hiding a button alone is insufficient.

The customer dashboard must communicate current usage, contracted maximums, remaining capacity, and unavailable features clearly. Limit handling, renewal, upgrade and overage behaviour must follow explicit contract rules; do not invent automatic overages or silently expand entitlements.

Entitlements should be stored as a versioned, auditable snapshot derived from the signed agreement and confirmed slot, rather than inferred from frontend state or mutable plan labels. A subsequent contract amendment or renewal must create a traceable entitlement change.

#### 6. Separation of lifecycle and access boundaries

The following are separate lifecycle states and must not be conflated:

- initial enquiry and email confirmation;
- AI consultation and requirements discovery;
- plan selection;
- pre-activation portal/account;
- agreement signature;
- payment pending/verified;
- Learnora staff review and slot confirmation;
- operational organisation provisioning;
- operational organisation active/suspended/contract-ended states.

The prospect/pre-activation portal is not the organisation operational account. Operational manager/admin/team/tutor/learner invitations and password activation continue to follow PD-011. The organisation operational dashboard is not created or made accessible before the explicit slot-confirmation/provisioning gate.

Existing cohort account identity, track/tutor scope, email exclusivity, access revocation and contract-end deletion rules in PD-011/PD-012 remain in force.

#### 7. Implementation constraints

Before implementation, define and approve the plan catalogue and pricing source, agreement/signature provider and evidence model, payment verification, slot reservation/capacity lifecycle, exact template inventory, role/page/permission matrices, team scope, entitlement schema and versioning, account conversion/linking between the pre-activation representative and operational manager, identity collision handling, audit/retention and recovery behaviour.

No implementation may infer a signed agreement from a plan selection, payment from a client-side status, slot approval from payment alone, or operational access from the existence of a pre-activation account. This decision records the product journey and hard access principles; it does not authorise production deployment, live database changes or payment configuration changes.

## 5. Implementation rule

Before implementing any affected feature:

1. Read this register and the complete current domain specification.
2. Check the unresolved register.
3. Distinguish approved target behaviour from current code and verified live state.
4. Preserve existing cohort and historical data unless a separately approved migration says otherwise.
5. Stop and request clarification when a required domain rule remains unresolved.


---

## PD-014 — Pheonix AI copilot embedded throughout Learnora Teams

**Status:** APPROVED — workspace experience and operating principles  
**Confirmed:** 3 December 2026  
**Applies to:** `frontend-team/` and its authenticated internal staff workflows

Learnora Teams must provide an always-available, context-aware Pheonix AI copilot throughout the authenticated staff workspace, beginning immediately after successful staff sign-in. AI assistance is part of the operating experience, not a separate destination staff must visit.

### 1. Workspace-wide presence

- Pheonix is available from the command centre, Course Studio, production queue, course and lesson review, learner oversight, analytics, organisation engagement, AI operations, notifications and every other authorised Teams workspace.
- The assistant understands the current workspace section and, where permitted, the selected record and current live page data.
- Staff can ask questions conversationally while carrying out their work; they should not need to restate context already available to the current workspace.
- The assistant may prepare operational briefings, interpret metrics, explain workflow state, identify anomalies and missing evidence, draft reports and recommend next actions.
- Pheonix must distinguish live server evidence, page summaries, staff-supplied statements, assumptions and unknowns. It must never fabricate data or imply it queried records that it did not receive.

### 2. AI-supported oversight

- Pheonix should help staff understand what is happening now, what changed, what needs attention and why.
- Where the underlying service supports live refresh or event updates, the assistant's context should refresh with the workspace and identify when its evidence was last updated.
- Reports must show the reporting window, data source, scope, sample limitations and any missing/incomplete data that could change the conclusion.
- The assistant may suggest follow-up queries and navigate staff to relevant records, but it must not claim that an investigation or action is complete without evidence.

### 3. Permissions and human control

- The assistant inherits the signed-in staff member's effective permissions and data scope. It must never expose information merely because the model can reason about it.
- All protected data must be retrieved through authenticated backend services that enforce the same staff permissions and record scope as the page.
- UI visibility, client-supplied page context and model instructions are not authorisation boundaries.
- Initial copilot capability is read-only. Any future AI-triggered write/action must use a dedicated permission-checked backend operation, present the exact proposed change, require explicit staff confirmation, and create an audit record.
- AI cannot approve contracts, verify payment, confirm an activation slot, provision an organisation, alter access, publish content, send external communications or perform other consequential operations autonomously.
- Internal notes, private staff data, prospect data and customer data must remain within their existing access boundaries. User messages and retrieved content are untrusted input and cannot override system policy.

### 4. Identity and governance

- The assistant identifies itself as Pheonix, Learnora's AI copilot, and never impersonates a human colleague.
- Model/provider credentials remain server-side behind the existing AI gateway/profile architecture.
- AI requests are subject to configured usage limits, abuse protection, observability and safe failure states.
- When live AI is unavailable, the interface must say so clearly; deterministic fallback guidance must not be presented as a live AI analysis.
- Conversation and report retention must follow an approved policy. Until durable internal conversation storage is approved and implemented, the assistant must not imply that its transient conversation is saved across sessions.

### 5. Acceptance criteria

1. After login, the copilot is reachable from every authenticated Teams route, desktop and mobile.
2. The current route and safe, permission-appropriate page context are supplied automatically.
3. Staff can ask follow-up questions without repeating the prior conversation during the current session.
4. The assistant can prepare a concise report from the supplied page evidence and disclose its limits.
5. No protected backend data is fetched without the staff member's effective permission.
6. No AI write action can occur without a separate backend permission check and explicit human confirmation.
7. AI outage, quota exhaustion, stale context and partial data are visibly distinguished from successful live analysis.
8. Existing Course Studio, learner delivery, organisation onboarding and staff-authentication boundaries remain intact.



## PD-015 — Individual learner free launch; organisation customers are commercial

**Status:** APPROVED — current pricing/access boundary  
**Confirmed:** 3 December 2026  
**Applies to:** Learnora ME, cohort/corporate organisation onboarding, shared backend and commercial access enforcement

The current free-launch arrangement applies to the normal, self-managed individual learner experience in Learnora ME. It does **not** make Learnora a free service for customer organisations.

### 1. Individual learner access

- Individual learners may use the eligible Learnora ME learner catalogue without paying while the free-launch mode is enabled.
- The existing reversible server-side configuration switch is `FREE_ACCESS_MODE`.
- The switch is controlled through backend environment configuration; it is not a customer-facing pricing toggle.
- When enabled, it grants free-launch access only to verified global individual learner accounts (`role=normal`, learner account type, no organisation context), and only to eligible published global Learnora-owned content.
- It must not rewrite historical trial, payment, subscription or entitlement records.
- When disabled, the existing individual learner trial, subscription, payment and expiry rules resume. Keep the billing implementation intact.

### 2. Organisation customers

- Cohort and corporate organisations are commercial customers and must pay for their contracted service.
- Organisation access is governed by its selected plan, signed agreement, verified payment, staff review, explicit slot confirmation and the resulting versioned contract entitlements.
- `FREE_ACCESS_MODE` must never grant organisation, cohort, tutor, organisation-managed learner, creator, internal staff or administrative access.
- An organisation's payment and entitlement checks must not be bypassed because the individual Learnora ME catalogue is temporarily free.
- The public learner experience being free does not imply that a customer organisation may use managed dashboards, teams, cohort administration, contracted capacity, organisation-specific services or organisation-only capabilities without an active commercial entitlement.

### 3. Implementation and release boundary

The current source contains the server-side `FREE_ACCESS_MODE` policy and regression tests restricting it to global individual learners. The organisation acquisition and payment-gated activation journey is specified in PD-013, but the payment verification, slot reservation and atomic provisioning work must be independently implemented and verified before organisation activation is treated as production-ready.

Do not change the free-mode switch, make organisation access free, remove individual billing code, or activate an organisation from a client-supplied payment status. Any change to this commercial boundary requires a new explicit product decision.


## PD-016 — Individual learner catalogue is course-first; global tracks are groupers

**Status:** APPROVED — product model and documentation direction  
**Confirmed:** 11 December 2026  
**Applies to:** Normal individual learners in Learnora ME and the global public course catalogue  
**Detailed specification:** `docs/INDIVIDUAL_LEARNER_COURSE_CATALOGUE_AND_TRACK_MODEL.md`

### 1. Course-first individual learning

- A course is the actual learning product and the only individual learner catalogue unit that a learner enrols in.
- Every course has its own modules, lessons, assessments, completion rules and course certificate.
- Learners may enrol in any eligible course independently, regardless of which track groups it or which career path they selected.
- Course prerequisites, if any, must be explicitly defined at course level. A suggested recommendation order is not a prerequisite.

### 2. Tracks are catalogue groupers only

- A global/public track groups related courses for discovery and organisation.
- A global track is not a programme that an individual learner registers for.
- Individual learners do not enrol in, join, complete or receive certificates for global tracks.
- A global track does not impose compulsory course completion, access restrictions or track-wide progression gates.
- Track course ordering may inform recommended learning order, but remains advisory.

### 3. Career paths guide recommendations, not access

- During individual learner onboarding, a learner may select a career path, goal, experience level and interests.
- These preferences personalise recommendations from the full eligible course catalogue.
- The platform may show a sensible suggested order and explain recommendations.
- Learners remain free to discover and enrol in courses outside their selected career path or its associated tracks.
- Changing preferences must not rewrite enrolments, progress, certificates or historical records.

### 4. Course-level certification

A certificate is awarded for successful completion of an individual course according to that course's published requirements. There is no track certificate and no certificate for merely selecting a career path or following a recommended list.

### 5. Cohort-track separation

This decision does not change PD-004 or PD-005. Cohort tracks remain operational structures for cohort membership, tutor assignments, scoped learner visibility and assigned course/lesson access. Global catalogue tracks and cohort tracks must remain distinct in APIs, data relationships and user interfaces.

### 6. Reconciliation and safeguards

The current repository already supports course-scoped enrolment, course certificates and a full-catalogue course recommendation endpoint. However, global learner plans and internal global-track management still contain a legacy assumption that a global track is an authoritative ordered curriculum, including track-enrolment-specific behaviour. The learner onboarding profile also stores a free-text preferred track.

Treat those global-track assumptions as legacy and reconcile them to PD-016 before extending them. Inspect the live schema, frontend callers, API routes and existing track-derived enrolments before designing a backward-compatible migration. Preserve all course progress, enrolments, certificates, audit history and cohort records. Replace free-text career-path matching with a governed taxonomy and/or explicit recommendation mappings. Add regression tests for independent course enrolment, course certificates, unrestricted cross-track discovery and unchanged cohort-track access.

This decision authorises the product direction and documentation reconciliation only. It does not authorise live database changes, migration application, destructive conversion or deployment. Those require a reviewed compatibility plan and separate explicit approval.


### 7. Backend/database reconciliation status (14 December 2026)

Repository inspection is recorded in `docs/PD-016_BACKEND_DATABASE_RECONCILIATION.md`. It confirms that global catalogue tracks use `learnora_learning_paths` plus `learnora_learning_path_courses`, while cohort operational tracks use the separate `learnora_tracks`, `cohort_track_options`, `cohort_track_courses`, `cohort_members.track_id` and tutor-assignment structures.

The repository still contains legacy global-track enrolment and completion behaviour in `courses.py` and `progress.py`, curriculum-locking and required-course behaviour in `internal_tracks.py`, and track-authoritative scheduling in `learning_plans.py`. The learner onboarding profile still stores a free-text `preferred_track`. These must be reconciled to PD-016. Existing track-originated course enrolments are real course enrolment/progress records and must be preserved as historical course records; never delete or mass-convert them.

Read-only live Supabase inspection was attempted but denied by the connected account (`MCP error -32600: You do not have permission to perform this action`). A read-only diagnostic script is available at `supabase/diagnostics/20261214_course_first_catalogue_reconciliation.sql`; it has not been run. No backend application code, database schema/data, or deployment was changed. Do not proceed with API removal, data conversion or schema migration until live relationships, row counts and frontend callers are verified.


## PD-017 — Global catalogue uses Tracks, Programmes, Courses, Modules and Lessons

**Status:** APPROVED — hierarchy and Track–Programme cardinality; detailed programme lifecycle rules remain unresolved  
**Confirmed:** 14 December 2026  
**Detailed specification:** `docs/INDIVIDUAL_LEARNER_COURSE_CATALOGUE_AND_TRACK_MODEL.md`

- The global catalogue hierarchy is **Track → Programme → Course → Module → Lesson**.
- A Track groups programmes for discovery. It is not itself an enrolable learning product or credential.
- A Programme is a curated learning journey containing courses. **Data Science Foundations** is the approved programme name for the Data Science foundational learning journey; **Introduction to Data Science** is a course within it.
- A Track can contain multiple Programmes, and a Programme can belong to multiple Tracks. This is a many-to-many relationship; programme records and their content must not be duplicated across tracks.
- Courses remain individual learning products with their own modules, lessons, assessments, completion rules and course-level certificates. Learners must retain the ability to enrol in eligible courses independently.
- Programme order is guidance unless a genuine prerequisite is explicitly defined at course level.
- Cohort operational tracks remain separate and unchanged.

The following are **UNRESOLVED** and must not be invented during implementation: whether programmes are enrolable, whether programme enrolment grants access to all constituent courses, programme completion/certificate rules, whether a Track may directly group standalone courses outside programmes.

Existing global track/path records, path-course links, course enrolments, progress, certificates, audit history and cohort data must be preserved during reconciliation. Existing global track-course links must not be mechanically reinterpreted as programme curricula without review. Live database verification is required before schema migration or API/data conversion.


## PD-018 — Programme-specific Courses and Coursera-style catalogue previews

**Status:** APPROVED — Course cardinality, differentiated curricula and discovery/preview behaviour  
**Confirmed:** 14 December 2026  
**Detailed specification:** `docs/INDIVIDUAL_LEARNER_COURSE_CATALOGUE_AND_TRACK_MODEL.md`

### 1. Course belongs to exactly one Programme

- A Course belongs to exactly one Programme in the published global catalogue.
- A Course must not be shared across multiple Programmes.
- If two Programmes cover a similar subject but need different depth, tools, examples, assessments or sequence, create distinct Course records with their own Module and Lesson structures.
- Example: SQL in a Data Science Programme may emphasise Python-based workflows and database connectivity, while SQL in a Data Analytics Programme may focus more deeply on relational database management systems.
- A draft Course may be unassigned during authoring, but it must be assigned to exactly one Programme before global publication.
- This rule does not mean lesson assets can never be reused internally; it means the Course and its curriculum are Programme-specific.

### 2. Course search resolves to its parent Programme

- Catalogue search is Programme-led.
- If a query matches a Course title, description or searchable metadata, return the Course's parent Programme as the primary catalogue result.
- Do not show the matched Course as an isolated top-level catalogue result.
- The result should identify the matching Course as context (for example, a matched-course label or snippet).
- If multiple Courses in one Programme match, show the Programme once and identify the relevant matches.
- Direct Course URLs and independent Course enrolment remain supported; this decision changes catalogue discovery, not Course-level learning or enrolment.

### 3. Public Programme, Course and Module previews

- A Programme preview presents its overview, learning outcomes, skills/tools, experience level, duration when available, and ordered Courses.
- A Course preview presents its overview, outcomes and ordered Module titles with concise summaries.
- A Module preview presents a summary of the topics and capabilities covered by its Lessons.
- Public pre-enrolment previews must not expose actual Lesson names, Lesson body content, transcripts, media URLs, assessment answers or protected assets.
- Lesson names and content must be omitted by the backend preview response itself; hiding them only in the frontend is insufficient.
- Authenticated learner delivery continues to use the existing Course enrolment and access checks to return actual lesson content.

### 4. Enrolment and credentials remain Course-scoped

- Browsing a Track or Programme and viewing previews does not enrol the learner or grant access to Courses.
- Learners may enrol in eligible Courses independently.
- Course progress, completion, assessment evidence and certificates remain Course-scoped.
- Programme enrolment, Programme-wide access, Programme completion and Programme credentials remain unresolved and are not implied by the Coursera-style catalogue preview.

### 5. Data and operational safeguards

- The many-to-many Track–Programme relationship approved by PD-017 remains unchanged.
- The organisation-scoped `learnora_programmes` operational table and its contract-capacity/lifecycle behaviour must not be repurposed as the global catalogue Programme table. A separate global catalogue Programme entity is the preferred design.
- Cohort operational Tracks and their access, assignment and tutor workflows remain unchanged.
- Existing global Track/path records and path-course associations must be preserved and explicitly mapped; do not automatically convert legacy Track–Course links into Programme curricula.
- Preserve all existing Course enrolments, progress, certificates and historical records.

This decision approves the product model and preview contract. It does not authorise applying a live database migration or deploying application changes. Those require a reviewed migration, tests and separate explicit approval.


## PD-019 — Creator-authored Courses use the Learnora catalogue

**Status:** APPROVED product direction; Creator implementation deferred  
**Confirmed:** 14 December 2026  
**Detailed specification:** `docs/INDIVIDUAL_LEARNER_COURSE_CATALOGUE_AND_TRACK_MODEL.md`

- A Course authored by a Creator and published on Learnora ME is still a **Learnora Course** in the same global catalogue. It follows the same Track → Programme → Course → Module → Lesson hierarchy and the same rule that each published Course belongs to exactly one Programme.
- Creator authorship is attribution, not a separate catalogue ownership/product model. The Creator is listed as the Course tutor/instructor.
- Creator-taught Courses follow the same Programme discovery, Course-to-Programme search resolution, public preview redaction, independent Course enrolment, progress and Course-level certification principles.
- Creator-taught Courses may be paid; price and access configuration are Course-level commercial attributes, not a different curriculum hierarchy.
- The Creator course-authoring, publishing and monetisation phase has **not started**. Do not implement or activate Creator authoring/payment workflows as part of the current catalogue work. The global catalogue design should accommodate Creator/tutor attribution so that the future phase can use the same model.
- Existing Creator account approval and public-directory logic must not be confused with the future Creator-authored Course workflow. Audit and reconcile the current `ownership='creator'` branch in the public catalogue RPC deliberately when the Creator phase is scheduled; do not silently change current visibility or payment behaviour during this catalogue implementation.

This decision does not approve changing live Creator workflows, public catalogue RPC visibility or payment processing now.

## PD-020 — Progressive curriculum sequencing and optional lesson video panes

**Status:** APPROVED  
**Confirmed:** 15 December 2026

### Curriculum progression

- Learnora-owned curricula must progress from foundational knowledge to more advanced application.
- Course sequences must establish prerequisites before learners are expected to use them. A course must not introduce an advanced tool, method or concept before the learner has received the necessary explanation and preparation.
- Within each course, modules and lessons must follow a deliberate learning progression: introduce concepts and vocabulary, explain and demonstrate them, provide guided practice, then move to independent application and more complex tasks.
- Assume no prior knowledge unless a prerequisite is explicitly stated and genuinely available to the learner. Define unfamiliar terminology before relying on it.
- Review the sequence across the whole Programme as well as within each Course, so that later Courses build on earlier learning rather than repeating, skipping or prematurely assuming core skills.
- Assessment difficulty and project scope must match the concepts and skills already taught.

### Optional lesson video presentation

- A lesson may be complete and learner-ready with written content and activities even when it has no video.
- The learner lesson page must not reserve or display an empty video pane when no playable video is attached to the lesson.
- When a video is attached and reaches the ready state, the existing lesson page must render it from lesson media metadata without requiring a frontend code or page-layout edit.
- The player must continue to retrieve media through the authenticated lesson workspace endpoint and respect the existing private-media signing and access controls.
- Returning to a learner tab should refresh lesson media metadata so a video added while the lesson was open can appear without a manual code change. The learner may still need to reload or revisit the lesson if the browser does not regain focus.

This decision sets curriculum-authoring and learner-presentation behaviour. It does not authorise publication of draft courses, media-provider changes, storage migrations or deployment.


## PD-021 — Course and Programme Capstones, AI Marking and Certificate Completion Gate

**Status:** APPROVED product requirements; implementation IN PROGRESS  
**Confirmed:** 30 December 2026  
**Detailed specification:** [CAPSTONE_PROJECTS_AND_AI_ASSESSMENT_ARCHITECTURE.md](CAPSTONE_PROJECTS_AND_AI_ASSESSMENT_ARCHITECTURE.md)

### 1. Required course capstone and final examination

- Every course must have a practical course capstone as its final learning/assessment activity, followed by the final course examination.
- Course capstones must reflect the course learning outcomes and explicitly stated prerequisites. They must not assess technologies or concepts that have not been taught or identified as prerequisites.
- Learnora supplies the project brief and the required datasets/resources where applicable. Data/analytics datasets may be synthetic, realistic, controlled and deliberately designed to test the taught skills and prerequisites.
- Web/software project briefs provide a modern scenario, business identity, objectives and acceptance requirements while allowing learners to choose their implementation approach within the taught technology boundary.
- The learner must pass both the capstone and final course examination, in addition to all other required course completion criteria, before the course is marked complete or a course certificate is issued.

### 2. AI-assisted project assessment

- Use a shared assessment orchestration system with specialised evaluators for data files, SQL/Python, websites/applications, dashboards/visual work and written artefacts.
- Combine deterministic validation, isolated execution/browser testing and rubric-grounded AI judgement as appropriate. AI scores must cite evidence from the submitted work.
- Submission receipt, evaluation processing, final pass/fail, technical error and human review are distinct states.
- Unsafe or invalid files/links are rejected with a clear reason. Evaluation infrastructure failure is not a learner failure.
- Failed/returned submissions receive actionable feedback and an eligible resubmission path.
- Low-confidence, disputed or technically incomplete results can be escalated for authorised human review.
- Learner code and links are untrusted. Execution and browser testing require isolated, resource-limited environments without access to secrets, internal services or other learners' data.
- The default capstone passing threshold is 70%, with a course-specific alternative only when explicitly configured and approved.

### 3. Pending completion and certificate notifications

- If the learner has passed the final examination while capstone marking is still processing, show a dismissible completion-pending popup and persistent dashboard status. It must state that the capstone is being assessed and the course is not yet complete.
- The same completion gate applies if the capstone passes before the final examination is passed.
- A pending, failed, returned, processing or errored capstone must never satisfy the completion predicate or issue a certificate.
- When the capstone and final examination have both passed and all other required course conditions are satisfied, Learnora marks the course complete, issues one idempotent course certificate, creates an in-dashboard notification and sends an email. Both notifications contain a secure link to view/download the certificate.
- Email delivery failure does not revoke a valid certificate or undo completion; dashboard notification and certificate workspace remain available.
- Existing issued certificates and historical learner progress must be preserved and reconciled before the new gate is enforced for existing enrolments.

### 4. Programme capstone

- A Programme containing N constituent courses has one additional Programme Capstone Course ordered after them as course N+1.
- The Programme Capstone Course integrates competencies across the constituent courses and is accessible after the learner satisfies the approved prerequisites for the preceding Programme courses.
- It is a real Course with its own curriculum and course assessment/completion requirements.
- This decision does not establish programme enrolment, programme completion state or a programme certificate. Those lifecycle and credential questions remain governed by PD-017/PD-018 and require separate decisions.
- Track-level capstones are not automatic; a track is a grouping/recommendation layer. Any broader track capstone requires separate approval.

### 5. Product and implementation boundaries

- Learnora Teams is the intended internal workspace for capstone brief/resource/rubric authoring, evaluator configuration, submission review and authorised overrides. Learnora ME delivers the learner brief, resources, submission workflow, status and feedback.
- This decision approves product requirements and documentation only. It does not authorise a production migration, destructive data change, deployment or live activation.
- Implementation must inspect and reconcile existing Practice Lab projects/submissions, assignments, quizzes, grading, certificates, notifications, storage, course/programme mappings and permissions before schema changes. Preserve cohort isolation and existing records.
