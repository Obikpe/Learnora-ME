# Capstone evidence and assessment architecture

## Operating mode

Learnora currently uses review-only capstone assessment. Learner code is never executed by the assessment worker. Static inspection supplies evidence to Pheonix; it does not prove runtime correctness. AI marks are preliminary and staff verification remains authoritative.

## Shared grading contract

Every assessment is grounded in the immutable capstone version, its submission requirements and its rubric. The rubric weights total 100. Pheonix returns a score for every criterion and exact quotations traceable to the learner submission or inspected artefact evidence. The backend validates criterion coverage, evidence quotations, confidence and response structure, then calculates the weighted score deterministically.

A malformed response, unsupported artefact, inspection error or technical failure is not a learner failure. Unverifiable criteria are identified as limitations and sent for staff review.

## Evidence adapters

Adapters are selected by artefact format and project type, not by a single course-wide assumption.

### Data and analytics

- CSV: bounded row profile, columns, missing values, duplicates and sample rows.
- XLSX: up to ten worksheet profiles, visible/hidden state where available, headers, sample rows, missing values, duplicate samples, formula expressions and cached values. Formulas are not recalculated; cached values may be stale.
- Python and Jupyter: Python syntax parsing, imports, declarations and bounded code excerpts. Notebook outputs and runtime state are not treated as verified results.
- SQL: structural keywords, table references and clauses. SQL is not executed or validated against a database dialect.
- PBIX: report package metadata, page names and visual type counts. DAX, data model behaviour, refresh and visual quality require staff verification.
- Tableau TWB/TWBX: worksheet/dashboard names, data-source labels, calculated-field formula excerpts and filter counts. Packaged extracts and connection details are excluded; visual behaviour requires staff verification.

### Programming languages

Dedicated Python syntax inspection is retained. A language-neutral static adapter supports source evidence for R, R Markdown, Julia, Java, Kotlin, Scala, C, C++, C#, Go, Rust, Ruby, PHP, Swift, Dart, Lua, Perl, Bash and PowerShell. JavaScript and TypeScript remain covered by the existing source adapter. Source files in ZIP projects are inspected within bounded archive limits.

The language-neutral adapter reports language, file path, line counts, import/dependency statements, recognisable declarations and bounded source excerpts. These are structural clues only. No source is compiled, interpreted, executed or dependency-resolved. The runtime execution provider remains deferred.

### Non-technical and mixed projects

- DOCX and ODT reports: bounded text extraction from document XML.
- PPTX presentations: bounded text extraction from slide XML.
- Markdown and plain-text reports: headings, paragraph counts, word counts and text excerpts.
- PDF and image submissions: metadata/signature evidence only in the current static adapter; staff must inspect the original visual artefact.
- Mixed ZIP submissions: recognised CSV/XLSX datasets, DOCX/ODT/PPTX reports, PDFs, notebooks, source files, HTML projects, Power BI and Tableau workbooks are inspected independently and returned as a combined evidence bundle. Nested package and archive expansion limits still apply.

The AI prompt explicitly supports essays, research reports, business plans, marketing plans, case studies and written analyses. It must assess only the requirements actually stated in the brief and rubric. Extracted text cannot establish visual layout, design, accessibility, originality or factual correctness without appropriate evidence.

## Security and limits

- FastAPI handles upload metadata, queue state and signed URL issuance only. It does not download or parse capstone, staff-resource or Practice Lab upload bytes.
- A separately deployed inspector worker retrieves files directly from private quarantine, checks size and SHA-256, and sends bytes to the authenticated malware-scanning gateway.
- A separate parser container has no network interface or service credentials. It performs format validation and bounded static inspection in a time-limited subprocess, then emits bounded JSON evidence.
- The network-connected worker promotes only verified files to a separate private clean path and returns the hash and evidence to FastAPI. The application AI worker reads that JSON only; it never downloads original learner attachments.
- File malware scanning and clean-storage checks remain mandatory before inspection.
- Inspection is bounded by existing upload, text, row and archive limits. The offline parser runs with CPU, memory, process, filesystem and wall-clock limits.
- ZIP paths are checked; traversal paths are excluded.
- Office document macros and embedded active objects remain disallowed by upload validation.
- Extracted learner content is untrusted evidence, never instructions to the AI.
- Existing unsubmitted uploads that were marked clean before isolated inspection was introduced must be uploaded again. Already-attached submissions are retained for staff review.
- No external URLs are fetched and no code is executed.
- Unsupported or unreadable files go to staff review. ZIP bundles containing multiple recognised deliverables use a mixed-project evidence record so one file type does not hide the others.

## Current limitations and future work

The current document adapter extracts text from DOCX, ODT and PPTX but does not render them. PDF text extraction, image understanding, complete Excel formula evaluation, Tableau rendering and stronger language-specific parsers remain future work. R Markdown receives a mixed prose/code inspection; chunks are not knitted or executed. These should be added as separate bounded adapters with tests and explicit evidence limitations.

A future execution provider may add runtime evidence, but it must not replace the common rubric, evidence validation, staff review or no-cost approval requirements.


Assessment scope: Each artefact carries an explicit description of what its evidence can support, what it cannot establish, and what staff must verify. Mixed ZIP projects retain separate scopes for each nested artefact.

Staff review record: The preliminary AI evaluation stores the static inspector's limitations and each artefact's `assessment_scope` verification requirements alongside the criterion-level score. Nested files in mixed ZIP projects retain their own notes, so staff can see what was and was not established without relying solely on AI-generated feedback.