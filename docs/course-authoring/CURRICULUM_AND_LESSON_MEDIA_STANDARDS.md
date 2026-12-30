# Curriculum Authoring and Lesson Media Standards

**Status:** Approved working standard  
**Applies to:** Learnora-owned courses and programmes, including future curriculum rewrites

## 1. Progression from basic to advanced

Every curriculum must be designed as a learning journey, not as a list of related topics.

- Start with the knowledge a complete beginner needs.
- Introduce concepts in the order they become useful.
- Explain terminology before using it as if the learner already knows it.
- Move from recognition and understanding to worked examples, guided practice, independent practice and application.
- Introduce complexity gradually. Do not rely on an advanced concept, tool or technique before its prerequisites have been taught.
- Make each course build on the preceding course in its Programme. State genuine prerequisites clearly.
- Avoid unnecessary repetition, but briefly revisit earlier knowledge when it is needed to support a more advanced application.
- Ensure assessments and projects test only material that has been taught or explicitly identified as prerequisite knowledge.

### Recommended lesson progression

A module will generally follow this pattern where it suits the subject:

1. Context and purpose — what the learner is about to learn and why it matters.
2. Core concepts — essential vocabulary, definitions and mental models.
3. Basic examples — simple, worked examples with each step explained.
4. Guided application — learner follows a demonstrated process.
5. Independent practice — learner applies the concept with less support.
6. Integration — connect the module's ideas and prepare for the next stage.

This is a sequencing guide, not a requirement to force every module into exactly six lessons.

## 2. Beginner-first teaching standard

- Assume no prior subject knowledge unless the course prerequisites explicitly say otherwise.
- Explain what a concept means, why it is useful, how it works, when it should or should not be used, and common mistakes.
- Define technical terms at first use. Use plain language before introducing formal notation or specialist vocabulary.
- Show intermediate steps in calculations, code, workflows and worked examples.
- Use realistic but clearly identified examples. Never present invented figures or simulated outcomes as real evidence.
- Include checks for understanding and practical activities that reinforce the lesson objectives.
- Distinguish foundational competence from advanced or professional competence; do not imply that an introductory course teaches skills reserved for later courses.

## 3. Lesson media behaviour

- Written lesson content must remain independently understandable. A video is supplementary unless the lesson explicitly identifies a required media-based activity and provides an accessible alternative.
- A lesson without a ready, playable video must not render an empty video pane or a blank reserved video area.
- When ready video metadata is associated with a lesson, the learner page must render the video automatically using the existing authenticated lesson workspace response.
- Private media must continue to use short-lived signed playback URLs. Public external providers must use the provider identifier and the supported embed format. Do not expose storage paths or private asset URLs in public catalogue responses.
- Adding or replacing a lesson video should be a content/media operation, not a frontend page-editing task.
- The learner player should refresh media metadata when a lesson is opened and when the learner returns to the tab, so newly ready media can appear without code changes.

## 4. Learner-facing identifiers

Internal course, module and lesson IDs, database keys, file paths and storage paths are implementation details. Learners should see descriptive course, module and lesson titles. Internal identifiers must not be used as learner-facing labels or explanatory text.


## 5. Course and Programme capstone standards — PD-021

- Every course must end with a practical capstone followed by the final course examination. Both must be passed before course completion or certificate issuance.
- Capstone requirements must map to course learning outcomes and explicit prerequisites. Never assess an untaught technology or method.
- Data/analytics capstones should provide Learnora-controlled synthetic datasets and supporting data dictionaries/project resources. Deliberate data-quality defects must be intentional, documented and relevant to taught skills or prerequisites.
- Web/software capstones should provide a realistic modern business/product scenario, identity, objectives and acceptance requirements while leaving design and implementation decisions to the learner within the course's technology scope. HTML-only courses must not require CSS or JavaScript; CSS courses may rely on HTML but must not require untaught JavaScript.
- Briefs define the problem, constraints, deliverables and rubric, not a step-by-step solution.
- Each project has a versioned rubric, normally 100 points with a default 70% pass threshold, evidence requirements and an evaluator matched to the submission type.
- A Programme with N constituent courses has an integrated Programme Capstone Course ordered N+1 and gated behind the preceding courses. It assesses combined competencies rather than duplicating one constituent course project. This does not create a Programme certificate.
- Track-level capstones are not automatic.
- Full project authoring, synthetic dataset validation, AI evaluation, submission security and learner completion rules are specified in [CAPSTONE_PROJECTS_AND_AI_ASSESSMENT_ARCHITECTURE.md](../CAPSTONE_PROJECTS_AND_AI_ASSESSMENT_ARCHITECTURE.md).
