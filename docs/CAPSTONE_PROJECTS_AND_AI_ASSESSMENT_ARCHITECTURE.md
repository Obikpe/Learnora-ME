# Course and Programme Capstone Projects and AI Assessment Architecture

**Status:** APPROVED product requirements; technical implementation IN PROGRESS  
**Decision:** PD-021, confirmed 30 December 2026  
**Products:** Learnora ME learner delivery; Learnora Teams internal course/project authoring and assessment operations  
**Scope:** Course capstones, programme capstones, controlled project resources, file and URL submissions, AI-assisted marking, course completion, certificates and notifications

## 1. Purpose

Capstone projects are practical evidence of a learner's ability to apply course knowledge. They are not simply another quiz or a set of instructions asking learners to find their own data. Learnora supplies controlled project briefs, synthetic datasets and other required resources where appropriate, and assesses submissions against an explicit, course-aligned rubric.

This specification is the source of truth for capstone design and assessment implementation. It must be read with PD-021 in `PRODUCT_DECISIONS.md`, the course completion policy in `PRODUCT_ENGINEERING_SPEC.md`, certificate lifecycle in `LEARNER_OUTCOMES_PHASES_6_8.md`, notification delivery in `LEARNER_NOTIFICATIONS_AND_MARKETING_AUTOMATION.md`, and curriculum rules in `course-authoring/CURRICULUM_AND_LESSON_MEDIA_STANDARDS.md`.

## 2. Core principles

1. Every eligible course has one required course capstone as its final learning/assessment activity, followed by the final course examination.
2. A learner must pass both the capstone and final examination before the course is complete or a certificate can be issued.
3. A submission is not a pass. Pending, failed, returned, incomplete or technically unverified work cannot satisfy the capstone requirement.
4. Project scope must assess only the current course outcomes and knowledge explicitly established by its prerequisites.
5. Learnora controls the project scenario, requirements, datasets, reference metadata and rubric. Learners retain freedom to choose their approach where the brief permits.
6. AI marks against evidence and a versioned rubric. It must not award marks based only on presentation, plausible claims or visual appearance.
7. Deterministic checks, isolated execution and specialist AI evaluation are combined where appropriate. AI does not replace file safety checks or server-side authorization.
8. The final learner experience must explain status honestly. A pending result is never represented as course completion.
9. Course credentials remain course-scoped. A programme capstone does not silently introduce a programme certificate or change the unresolved programme enrolment/credential rules.
10. Human review is available for low-confidence, failed-tool, disputed or otherwise exceptional evaluations.

## 3. Course capstone authoring

A course capstone is authored and versioned with the course in Learnora Teams. It contains:
- A realistic scenario, client/business identity and context.
- The problem to solve and intended outcome.
- Required deliverables and submission formats.
- Explicit functional, technical and quality requirements.
- Permitted tools, languages and prerequisite technologies.
- Learnora-provided resources and downloadable assets.
- A criterion-level rubric with weights, scoring rules and pass threshold.
- Objective validation rules and evidence requirements.
- Resubmission rules and any attempt limits, if later explicitly configured.
- Accessibility, privacy and safe-submission guidance.

The brief states what must be achieved, not a tutorial that gives away the solution. It should be modern, relevant and open to learner creativity within the assessed constraints.

### 3.1 Data and analytics courses

Learnora supplies synthetic datasets designed for the intended learning outcomes. Data must resemble realistic operational/business data while remaining synthetic and non-identifying.

Dataset packages may include CSV, XLSX, SQL seed scripts, JSON, notebook starter files, data dictionaries and project briefs. Each asset has a stable version, checksum, schema/metadata, licence/usage note and relationship to the capstone version.

Datasets deliberately contain only the quality issues relevant to the course and its prerequisite knowledge. For example:
- A data-cleaning capstone may contain missing values, duplicates, inconsistent categories, date/number format problems and documented edge cases.
- A visualisation course may provide a dataset that requires cleaning first when cleaning is a prerequisite. The learner is assessed on prerequisite cleaning as well as new visualisation outcomes, with rubric weights reflecting the course's intended scope.
- A SQL course may provide relational tables and business questions; a Python course may provide files and analysis requirements; a BI course may provide source tables and dashboard requirements.

The dataset must be internally coherent and deliberately engineered. Learnora must retain a master copy and validation profile, including expected row counts, schema, known injected defects and acceptable outcomes. Avoid ambiguous defects with no defensible treatment. The brief must distinguish errors from legitimate unusual values and must not force one treatment where several evidence-based approaches are acceptable.

### 3.2 Web development and software courses

Project requirements are constrained to taught skills and explicit prerequisites:
- HTML-only course: HTML deliverable; no CSS or JavaScript requirement.
- CSS course: HTML plus CSS; no JavaScript requirement unless taught or an explicit prerequisite.
- JavaScript course: HTML, CSS and JavaScript where those are prerequisites.
- React course: React plus the prerequisite web technologies.
- Backend/full-stack courses: only the architecture, languages, databases and integration skills taught or explicitly required.

The brief supplies a modern business/product scenario, brand/name, purpose, target audience, required pages or capabilities, content constraints and acceptance criteria. Learners decide the design and implementation approach within the course boundary.

### 3.3 Other disciplines

The same principle applies beyond data and web development. Each course defines an appropriate practical artefact or performance task based on its learning outcomes. A course without a safe or meaningful file-based artefact may use a structured written, recorded, simulated or externally hosted submission, with an evaluator appropriate to that medium.

## 4. Course sequence and learner workflow

The final course learning sequence is:
1. Required modules, lessons, practice and module assessments.
2. Final course capstone lesson: project brief, resources, deliverables, rubric summary and submission workspace.
3. Final course examination.
4. Server-side completion decision after both assessments have final passing results.

The capstone is the final practical lesson. Learners may work on it and submit it before or after the final examination where the learner journey permits, but the certificate gate remains closed until both results are final and passing.

### 4.1 Submission lifecycle

Recommended state model (exact persisted enum/schema must be confirmed during implementation):
- `draft`: learner has started but not submitted.
- `submitted`: required submission metadata/files/links have been received and basic validation passed.
- `queued`: awaiting evaluator capacity.
- `processing`: safety checks, extraction, execution or AI evaluation in progress.
- `needs_review`: evaluator confidence or a technical condition requires authorised human review.
- `passed`: final approved score meets the rubric threshold.
- `failed`: final score is below threshold; feedback and permitted resubmission path are available.
- `returned`: submission is invalid, incomplete, unsafe or cannot be evaluated; a reason and correction path are required.
- `error`: evaluation infrastructure failed; this is not a learner failure and must be retried or routed for review.

Store immutable submission versions and link each evaluation to the exact submission, project version, rubric version, evaluator version and evidence set. A new submission must not overwrite the old one. Retain status transitions and scoring/override audit events.

The learner receives immediate confirmation only after Learnora verifies that the required files/links exist and the submission record is durably saved. This confirmation means “submission received”, not “project passed”.

## 5. Submission types and evaluation

### 5.1 Data and analytical artefacts

Support course-appropriate formats such as CSV, XLSX, SQL, Python notebooks/scripts, PDF reports, Power BI project/export artefacts and Tableau workbooks/exports. Exact supported formats must be declared per project; do not promise to parse every proprietary format without a tested parser.

Evaluation may combine:
- File structure, schema, formulas and workbook inspection.
- SQL execution against a controlled copy of the supplied dataset.
- Python/notebook execution in a resource-limited isolated environment.
- Reproducible calculations and comparison with expected invariants or tolerances.
- Dashboard/project-file inspection where technically supported.
- Exported PDF/images for visual layout assessment.
- Written explanation and business recommendations assessed against the rubric.

Screenshots alone cannot prove data transformations, formulas, data models or interactive behaviour. When the project assesses those properties, require the underlying artefact or machine-readable evidence in addition to screenshots.

### 5.2 Websites and applications

Allow one or both of:
- Project archive/file upload in an explicitly supported format.
- GitHub repository URL plus published live website/application URL.

For repository submissions, use read-only, narrowly scoped access to the submitted public repository or an explicit learner-authorised private repository integration. Pin the evaluated commit SHA. Do not request broad GitHub permissions merely to inspect one project.

For live applications, open the supplied URL in an isolated browser and test required routes, content, navigation, interactions, responsive states and accessibility criteria. Compare the live build with the pinned source revision where possible. Record the tested URL, commit/deployment identity, browser/test results and timestamp.

A live link alone is not sufficient evidence of source-level requirements. A repository alone is not sufficient evidence that the published application works. Require both when the rubric assesses both implementation and deployed behaviour.

### 5.3 Dashboards and visual work

Evaluate underlying data/model/calculation evidence as well as rendered output. Assess KPI definitions, calculations, filters, interactions, chart suitability, readability, hierarchy, accessibility and the ability to answer the stated business questions. Screenshots or PDF exports support visual review but do not establish calculation correctness.

### 5.5 AI assessment and staff verification

AI assessment is advisory for every project type. The worker may calculate a preliminary weighted score and record criterion-level evidence, confidence, feedback and limitations, but it must leave the submission in `needs_review` and the AI evaluation non-final. It must never issue a learner pass/fail decision. The staff review queue returns the latest AI assessment alongside the original submission, rubric and time-limited links to clean uploaded artefacts. A staff reviewer verifies the work, records criterion-level scores and evidence, supplies feedback and an override reason, and only then creates the final human evaluation and authoritative pass/fail status. Technical processing errors remain reviewable and are never reported as learner failures.

Capstone status events (awaiting review, passed and failed) are delivered as idempotent in-app notifications and email to active learners with verified email addresses. Email and in-app delivery are tracked independently so a failure in one channel does not duplicate the other.

### 5.4 Project-aware learner submission controls

The learner workspace must render submission controls from the published capstone's `submission_requirements`, not assume that every project is a written answer. Required fields currently supported by the API are `text_response`, `repository_url`, `live_url` and `files`. The workspace shows the corresponding controls, marks required deliverables, and blocks submission until each required field is present. A file-required project must visibly provide an upload control; the upload control supports multiple files, and only files that pass the security scan can be attached. Optional fields may be configured separately. Web/software projects may expose repository and live-site fields as appropriate, but the brief and required-field configuration remain authoritative.

A file upload is not itself an assessment. The upload remains private during quarantine and scanning. Only clean files can be attached to an immutable submission. The learner can see scan status and rejection feedback and upload a corrected file. A technical scan error is not a learner failure.

## 6. AI assessment architecture

Use one central assessment orchestration service with evaluator adapters, not bespoke end-to-end assessment systems for every course.

Logical stages:
1. Authenticate learner and verify course enrolment, capstone availability and submission ownership.
2. Validate required submission fields and upload presence; create immutable submission version.
3. Scan uploaded files and links; reject unsafe or disallowed content with a clear reason.
4. Extract metadata and prepare evidence.
5. Run deterministic validators and, only where needed, isolated execution/browser tests.
6. Run rubric-grounded AI evaluation using the project brief, learning outcomes, prerequisites, rubric, supplied dataset metadata and extracted evidence.
7. Validate structured scoring output, criterion totals, evidence references and pass threshold.
8. Route low-confidence, contradictory or technically incomplete results to human review.
9. Persist final score, criterion breakdown, feedback, evidence, evaluator metadata and audit events.
10. Recompute course completion server-side and send notifications only when the completion predicate changes to satisfied.

Evaluator adapters may include data/file evaluator, SQL/Python evaluator, website/browser evaluator, dashboard/visual evaluator and written/report evaluator. The current worker statically inspects supported CSV and XLSX datasets, SQL files, Python scripts and Jupyter notebooks, JavaScript/TypeScript source, HTML/web ZIP archives and Power BI PBIX metadata without executing learner code or notebook cells. Notebook outputs are excluded from evidence. SQL is inspected structurally and is never run against a database. The worker sends extracted evidence and the learner's written explanation to the free AI assessment route for criterion-level rubric scoring. The AI must cite exact evidence from the supplied submission. Unsupported file types, repository/live-site links, inspection failures and cases requiring visual judgement are routed to staff review; they are not automatically passed or failed. This is a bounded first implementation, not a claim that every format or runtime behaviour is automatically evaluated. The central service owns lifecycle, retries, idempotency, scoring persistence, audit and notifications.

### 6.1 Scoring

Every rubric totals 100 points unless an explicitly documented alternative is justified. Criteria have weights, descriptions, scoring anchors and evidence expectations. The default passing threshold is 70%. Course-specific thresholds require explicit authoring and approval; do not silently change the threshold between submissions.

AI must return criterion scores, evidence references, concise rationale, identified issues, confidence/limitations and recommended corrections. Validate that criterion scores are within bounds and totals match the rubric. Never let the model directly write arbitrary completion or certificate state.

Use deterministic checks for facts that can be tested exactly; use AI for judgement that requires contextual interpretation. If a check cannot be performed, report it as unverified rather than assume it passed. Marking must be reproducible against pinned project/rubric/evaluator versions.

### 6.2 Security and privacy

Learner uploads, repository contents, websites, notebooks and project instructions are untrusted input. They must never be treated as system instructions.

- Scan files before extraction or execution; enforce file-type allowlists, size limits and archive path/decompression limits.
- Execute code only in disposable, isolated sandboxes with CPU, memory, time and disk limits, no privileged host access, no secrets and no unrestricted network.
- Prevent SSRF, access to cloud metadata endpoints, private/internal IP ranges, localhost, internal DNS and platform control planes when browsing submitted URLs.
- Browser tests must use a separate isolated context with no learner session cookies, platform admin credentials or privileged tokens.
- GitHub access must be read-only and repository-scoped; do not execute untrusted GitHub Actions or install arbitrary dependencies without controls.
- Do not expose master datasets, hidden expected answers, rubric-only evaluator notes or other learners' work.
- Enforce learner ownership and staff scope server-side. Cohort tutor visibility remains restricted to assigned tracks.
- Record access, evaluation, overrides and certificate issuance in audit history.
- Apply retention and deletion rules to uploaded files and extracted artefacts; do not retain unnecessary copies indefinitely.

## 7. Course completion and certificate gate

The completion predicate must include all required course learning and assessments, including:
- All required learner-visible published lessons completed.
- All required published quizzes passed at their configured thresholds.
- All other published required assessments satisfied under their documented grading rules.
- The course capstone has a final `passed` result at or above its configured passing threshold.
- The final course examination has a final passing result at its configured threshold.

The course must not be marked complete while the capstone is draft, submitted, queued, processing, needs review, failed, returned or errored; nor while the final examination is incomplete, pending or failed.

Certificate issuance is server-side and idempotent. It must occur only after the authoritative completion predicate is true. The frontend cannot claim completion, generate a certificate or bypass this gate. Preserve existing issued certificates and historical completion records; reconcile existing courses and learners before enforcing the new requirement globally.

### 7.1 Pending completion popup

If the learner has passed the final examination and the capstone is still processing, show a clear, dismissible completion-pending popup:
- Confirm the examination has been passed.
- Confirm the project was received and is being assessed.
- State that the course is not yet completed and the certificate is not yet available.
- Explain that Learnora will notify the learner when marking is complete.

The dashboard must retain the pending status after the popup is dismissed. The same state applies when the project has passed but the final examination remains incomplete or unpassed, with accurate status wording. Never use “course completed” until both results and all other required completion criteria are satisfied.

### 7.2 Successful completion notification

When the capstone and examination have both passed and all other course completion criteria are satisfied:
- Mark the course complete exactly once.
- Issue one course certificate, using existing unique/idempotent credential safeguards.
- Add an in-dashboard notification.
- Send an email notification.
- Both messages include the course title and a secure link to view/download the certificate.
- The learner certificate workspace must list the credential and its public verification page must expose only the approved minimal verification fields.
- Deduplicate retries so email, dashboard notification and certificate issuance do not create duplicate events or credentials.

If the capstone fails, the course remains incomplete and the learner receives the criterion-level feedback and an eligible resubmission path. If the exam fails, the course remains incomplete and the learner follows the examination retake policy. A passed capstone does not waive the exam; a passed exam does not waive the capstone.

## 8. Programme capstone

A Programme with N constituent courses receives one additional Programme Capstone Course, positioned after those N courses as course N+1 in the Programme's ordered curriculum. Example: eight courses are followed by the programme capstone as the ninth course.

The programme capstone:
- Combines the skills and knowledge taught across the constituent courses.
- Uses a larger integrated scenario and may provide a new controlled dataset, product brief or other resources.
- States which prior course competencies are expected and requires learners to apply them together.
- Is a real Course record with its own modules/lessons, course capstone assessment and final examination where the course model requires them.
- Is ordered last and is accessible only after the learner has satisfied the defined completion prerequisites for the preceding Programme courses.
- Must not duplicate a single constituent course capstone; it assesses integrated end-to-end competence.

Programme enrolment, programme completion status, programme credentials and programme-wide access are still governed by separate product decisions. The presence of a Programme Capstone Course does not itself create a Programme certificate or silently alter the course-first enrolment model. The implementation must preserve the current unresolved programme lifecycle boundaries and obtain a specific product decision before adding programme credentials or programme enrolment semantics.

Track-level capstones are not automatic. A Track is a discovery/grouping layer. A broader track capstone may be proposed only where multiple programmes genuinely combine into a coherent higher-level outcome and requires separate approval.

## 9. Learnora Teams authoring and operations

Learnora Teams is the intended internal workspace for creating and managing course capstone briefs, resources, datasets, rubrics, evaluator configuration, project versions and programme capstone relationships. Publishing a course must validate that its required capstone and rubric are complete and aligned to the curriculum.

Teams staff with the appropriate permissions can inspect submissions, review evidence, override an AI result with a reason, request resubmission and resolve disputes. Every manual decision is attributed and audited. The exact role/permission additions must be mapped to the existing permission model; do not invent a new broad administrator role.

## 10. Notifications

Submission receipt is an immediate in-app confirmation, not a pass notification. Status changes such as returned, failed, needs review and passed should be visible in the dashboard notification centre. A successful course-completion event sends both an in-dashboard notification and an email containing the certificate link. Delivery is asynchronous, retryable and idempotent. A failed email delivery must not revoke a valid certificate or change course completion; the dashboard remains the durable notification channel.

## 11. Programme/course authoring and quality assurance

Before a capstone is published, verify:
- Every criterion maps to a course learning outcome or explicit prerequisite.
- No requirement assumes an untaught tool or technology.
- Dataset structure, synthetic values, intentional defects and expected properties are validated.
- Downloaded resources match the published project version and have stable checksums.
- Rubric weights total 100 and passing threshold is explicit.
- Each supported file/link format has a tested evaluator path.
- Evaluation outputs cite observable evidence and do not disclose hidden answers.
- The project can be completed with the supplied resources and stated prerequisites.
- Accessibility and reasonable alternative submission routes are considered.

## 12. Acceptance criteria

The system is acceptable only when tests demonstrate:
1. Learners receive the correct course-specific project and only its authorised resources.
2. Dataset downloads are stable, versioned and match the evaluator's master metadata.
3. A learner cannot submit for a course they are not authorised to access.
4. Missing/invalid/unsafe files and URLs are rejected with a clear reason and no false “success” state.
5. Submission receipt is distinct from assessment completion.
6. Evaluators cannot access secrets, internal services, other learners' files or privileged sessions.
7. Scores are bounded, rubric totals reconcile and evidence supports each criterion.
8. Technical evaluator failure does not count as learner failure.
9. A pending capstone never produces course completion or a certificate.
10. Passing only the capstone or only the final exam never produces course completion or a certificate.
11. Passing both plus all other required conditions produces one course completion and one certificate.
12. Dashboard and email completion notifications are deduplicated and include the certificate link.
13. Failed/returned projects expose actionable feedback and the permitted resubmission workflow.
14. Programme capstone appears after the N constituent courses and is gated by the approved prerequisite rule.
15. Existing certificates, progress, enrolments, cohort records and assessment history remain intact.

## 13. Implementation constraints and unresolved details

Before schema or code changes, inspect current project, project_submissions, certificates, quizzes, quiz_attempts, assignment/grading, notification, storage and course/programme relationship models. Existing Practice Lab projects are staff-reviewed written/link submissions and do not currently provide arbitrary code execution or general raw-file upload; do not assume that existing functionality already supports this specification.

Implementation must be staged with migrations, RLS/grant review, API authorization, evaluator isolation, contract tests, frontend acceptance and release verification. Do not apply a production migration, deploy, alter existing learner completion records or revoke existing certificates without the applicable review and explicit approval.

The following details require technical inspection and, where the product rule is not settled here, explicit approval before implementation: exact allowed file types/size limits; evaluator provider/model and cost controls; retry/attempt limits; human-review staffing and SLA; supported proprietary BI project parsers; retention periods; programme enrolment and programme completion state; programme credentials; and any track-level capstone.


## 12. Implementation status — 30 December 2026

**Source of truth:** implementation is committed directly to `main`. The original PR #19 / `capstone-assessment-free` wording below is historical and must not be used to describe the current branch state. The additive capstone migration and programme-capstone migration are present in the repository but have **not** been applied to the Pheonix production database. No production deployment or paid infrastructure has been created.

Implemented on `main`:

- Additive schema for course capstones, immutable versioned briefs, resources, rubric criteria, learner submissions, upload registry, submission-file links and evaluations, with database guards and service-role-only access.
- Staff backend APIs for course capstone draft/version authoring, rubric replacement, publishing, resource upload and staff review decisions. A Teams capstone authoring/review page also exists in `frontend-team/app/capstones/page.tsx`; it is outside the current learner-website work and must not be extended during this phase.
- Learner backend APIs for loading the published brief, resources and rubric; secure upload intents; upload completion and scan status; verified downloads; and idempotent immutable submissions.
- Learner-facing `/courses/{course_id}/capstone` workspace in `frontend-v02`, including the brief, resource downloads, rubric, written/repository/live-site/file submission fields, upload scan feedback, submission status, evaluation feedback and resubmission. Passed submissions are read-only.
- Private upload quarantine using the existing `learnora-resources` bucket and file-security scanner. Only clean, verified uploads can be attached to submissions.
- Background upload scanning and capstone evaluation endpoints, with GitHub Actions workflow scheduling.
- Course progress includes the authoritative capstone result. The course player displays capstone status and a dismissible pending-completion popup when the final examination is passed but the capstone is outstanding.
- Server-side course completion checks require the capstone and final examination, alongside existing required course work. Completion synchronisation triggers idempotent certificate issuance; certificate-ready in-app and email notifications use the existing notification delivery service.
- Programme-capstone SQL functions/triggers to create the additional capstone Course and keep it last in programme ordering. This is a migration candidate only until separately approved and applied.

Current evaluator boundary:

- Written responses use the configured free-only AI route, rubric-weighted deterministic scoring and exact-quotation evidence validation.
- Bounded static adapters inspect CSV/XLSX, SQL, Python scripts, Jupyter notebooks, JavaScript/TypeScript source, HTML/web archives and Power BI PBIX metadata. Learner code and SQL are not executed; notebook outputs are excluded.
- PBIX requires human visual review because static inspection does not render the report or validate DAX/data refresh.
- GitHub repository and live-site submissions require staff verification until pinned-source retrieval and isolated browser evaluation are safely implemented.
- Unsupported formats, project-type mismatches, malformed archives and low-confidence/technical cases are routed to review rather than treated as passes or learner failures.

Completed in the current learner phase:

- Added submission-scoped, idempotent learner notifications for capstone receipt/awaiting review, pass and fail outcomes. Technical assessment errors are not reported as learner failures.
- Added a shared Programme Capstone access policy. It requires an active/completed individual Programme enrolment, an active/completed individual enrolment in the final Capstone Course itself, and completed individual enrolments in every preceding required Course; optional Courses do not block access.
- Enforced that policy in learner course-content, progress, capstone submission and public course-outline paths. Locked Programme Capstones are excluded from My Learning, and the public outline does not reveal their modules before access is granted.
- Added focused tests for the prerequisite policy and learner capstone notifications.

Remaining learner-phase work before release:

- Verify the learner capstone flow end to end against real published capstone versions and controlled test accounts, including upload scanning, secure downloads, duplicate submission requests, processing, failed attempts, resubmission and read-only pass behaviour.
- Validate Programme Capstone N+1 generation, ordering and prerequisite behaviour against the live programme/course model without applying the migration to production.
- Expand evaluator coverage only where safe and supportable with the existing free resources. Keep unsupported execution/browser/visual capabilities in human review; do not introduce paid services.
- Complete browser/mobile acceptance, migration review and successful CI. Production migration and deployment each require separate explicit approval.

The latest production-check workflow for the current `main` commit is still running; do not report it as passed until GitHub confirms the result. All infrastructure and AI routing must remain free for this phase.
