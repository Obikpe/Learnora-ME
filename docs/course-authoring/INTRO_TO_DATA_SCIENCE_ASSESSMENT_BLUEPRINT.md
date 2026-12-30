# Assessment Blueprint — Introduction to Data Science & Analytical Thinking

**Programme:** Data Science Foundations  
**Course:** Introduction to Data Science & Analytical Thinking  
**Status:** Draft assessments configured in Supabase; not published  
**Scope:** Beginner-level conceptual understanding and problem framing. Assessments do not test untaught Python, SQL, advanced statistics or machine-learning implementation.

## Configured assessment structure

Four module-level knowledge checks have been created. Each contains five scenario-based multiple-choice questions, one point per question, with a 70% pass threshold. Since each quiz has five equally weighted questions, learners must answer at least four correctly to pass (80% is the first attainable score above the 70% threshold).

| Module | Quiz | Coverage |
|---|---|---|
| 1 — Foundations of Data Science | Module 1 Knowledge Check: Foundations of Data Science | Definition of data science; choosing analysis before unnecessary complexity; AI and ML; semi-structured JSON; starting with problem definition. |
| 2 — Analytical Problem Solving | Module 2 Knowledge Check: Analytical Problem Solving | Measurable analytical questions; diagnostic questions; problem decomposition and MECE; testable hypotheses; correlation versus causation. |
| 3 — Working Responsibly and Effectively | Module 3 Knowledge Check: Working Responsibly and Effectively | Tool selection; data engineering responsibilities; data minimisation; bias investigation; KPI numerator, denominator and rate. |
| 4 — Applying What You Have Learned | Module 4 Knowledge Check: Applying What You Have Learned | Permission and lawful use; feasible project scope; simulated-data disclosure; data dictionaries; evidence-based and safe recommendations. |

**Question design:** Questions use plain language and practical scenarios. Each has four answer options, one correct answer, one point and an explanatory feedback message. The questions assess the course lessons and do not require programming or specialist prior knowledge.

**Current quiz settings:** All four quizzes are unpublished drafts. Passing score is 70%. Maximum attempts is unset (the workspace presents this as unlimited attempts). The learner assessment flow has been implemented with server-side grading, answer-key protection, attempt handling and module progression checks. Automated tests have been added for these behaviours; the current CI result must be confirmed before release. Because the course, modules and quizzes remain drafts, this is not a published learner rollout.

## Capstone assignment — Your First End-to-End Data Analysis

A course-level assignment is linked to Lesson 15. It is configured as a draft for manual grading, with a maximum score of 100 points and no due date.

Learners submit a concise project pack. They may use the simulated pharmacy scenario in Lesson 15, an appropriate public dataset whose licence permits the intended use, or a dataset they own or have explicit permission to use.

Required sections:
1. Business context, decision or concern, scope and problem statement.
2. One primary analytical question and two or three supporting questions.
3. At least one testable hypothesis, evidence needed and an alternative explanation.
4. Data source, permission or licence, access method, collection period and data origin.
5. Data dictionary and quality checks for missing values, duplicates, inconsistent categories, invalid dates and unusual values.
6. Privacy, security, ethics, bias and potential harm considerations.
7. Appropriate method, calculations, tools and reproducible steps.
8. Calculated findings with two or three labelled charts or tables. If no dataset is available, provide an analysis plan and state that findings are unknown.
9. Evidence-based recommendation, at least two limitations and one conclusion the data cannot support.
10. A concise stakeholder summary.

### Capstone rubric

| Criterion | Weight | Strong work demonstrates |
|---|---:|---|
| Problem framing and analytical questions | 15 | Clear, scoped problem; answerable primary question; relevant supporting questions. |
| Data source, permission, dictionary and quality plan | 15 | Traceable source and permission; clear field definitions; sensible quality checks and documented corrections. |
| Hypotheses and structured problem decomposition | 15 | Testable hypothesis; logical breakdown; alternative explanations considered. |
| Appropriate method and reproducibility | 15 | Method fits the question; calculations and steps are transparent and repeatable. |
| Privacy, ethics, bias and risk handling | 15 | Identifies affected people and risks; uses authorised data; minimises exposure and addresses bias. |
| Evidence, findings and recommendation | 15 | Findings are calculated and accurately labelled; recommendations follow from evidence without overstated causality. |
| Communication, limitations and next steps | 10 | Clear stakeholder summary; meaningful limitations; practical next step and measurement approach. |
| **Total** | **100** | |

**Suggested pass mark:** 70/100. A submission must also meet data-permission and safety requirements. Unauthorised data use or unsafe recommendations require correction before the work can pass, regardless of the numerical score.

### Submission and safety requirements

- Submit a PDF report or clearly organised document, plus the supporting spreadsheet, notebook or code file where applicable.
- Include a README and data dictionary.
- Remove secrets, credentials, personal information and confidential material before submission or portfolio publication.
- Do not submit confidential company records, identifiable personal information or health records.
- Clearly label simulated datasets and results in every relevant project artefact. Never present simulated results as real business findings.
- For the Lesson 15 pharmacy scenario, expired medicines must never be sold, discounted, distributed or returned to circulation. Recommendations may concern record quality, ordering review, stock visibility, professional escalation, segregation and disposal under applicable requirements.

## Assessment integrity and quality rules

- Do not invent company case studies, performance statistics, business outcomes or endorsements.
- Do not treat correlation as proof of causation.
- Do not imply that consent is the only lawful basis for processing personal data.
- Do not ask learners to submit personal, confidential or unauthorised business data.
- Questions assess stated learning outcomes and content taught in this Course.
- Provide accessible text alternatives for diagrams and avoid relying on colour alone.
- Keep answer keys and grading guidance private from public catalogue and preview endpoints.

## Implementation and publication boundary

The four module quizzes (20 questions total) and one capstone assignment remain in Supabase as unpublished records. The legacy `courses` and `lessons` tables currently contain no rows, while the course's module and assessment records remain linked to its previous course UUID. These records must be restored or re-linked before learner access. The answer keys and feedback explanations are stored with the quiz questions and must remain server-side. The learner quiz interface and server-side grading flow are implemented; automated tests cover answer-key protection, scoring, retakes, finite attempt limits and progression. The capstone is manually graded through the assessment workspace.

The course and all four modules remain draft. The assessments have not been published, no learner-facing module lock has been activated, and no attempt limit has been imposed. Publication should wait until academic review, confirmation of the retake and progression policy, and a test of the learner assessment experience. No Vercel deployment is part of this work.
