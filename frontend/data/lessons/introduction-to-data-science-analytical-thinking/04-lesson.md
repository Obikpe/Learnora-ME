# Lesson 04 - The Data Science Lifecycle: From Problem to Learning and Impact

**Course:** ws_01 | **ID:** ws_01_l04 | **Level:** Beginner | **Prerequisites:** None

## Learning objectives
By the end of this lesson, you should be able to describe common project stages, explain why work begins with a clear problem, recognise that the stages are iterative, and identify responsibilities that continue after delivery.

## 1. What is a lifecycle?

A **lifecycle** is the set of stages through which work progresses, from its beginning through delivery and later review. A data science lifecycle helps a team organise an investigation so it does not jump straight into coding or chart creation without understanding what is needed.

Different organisations use different lifecycle names and frameworks. Some separate data collection from data understanding; others combine them. The six stages below are a beginner-friendly guide, not a universal law.

## 2. The six common stages

### Stage 1: Understand the problem
Before collecting data or choosing a tool, find out what needs to be understood or improved. Ask what is happening, who is affected, what decision or knowledge gap is involved, why it matters, who will use the result and how success might be recognised.

Example: A school says, “Our learners are performing poorly.” This is too broad to analyse immediately. Does the school mean mathematics scores, attendance, assignment completion or examination outcomes? Which classes and period? What evidence led to the concern?

A clear problem statement gives the project direction. Lessons 05 and 06 explain how to turn a broad complaint into analytical questions and testable explanations.

### Stage 2: Understand the data
Identify what information exists and whether it can answer the question. For the school example, possible sources include attendance registers, assessment records, class timetables and assignment-submission records.

Ask who collected the data and why, what each row represents, which period it covers, whether important fields are missing, whether the records represent the learners being studied and whether you are authorised to use them.

A dataset may be available but unsuitable. Attendance records cannot directly explain examination performance unless they can be linked appropriately and other relevant factors are considered.

### Stage 3: Prepare the data
**Data preparation** means making data suitable for the intended analysis. It may include correcting inconsistent date or number formats, identifying duplicate records, handling missing values, checking impossible values, combining sources and creating useful fields.

Suppose one file records a date as 04/05/2026 and another uses 2026-05-04. Establish the intended date convention before combining them. Otherwise, the same date could be interpreted differently.

Do not delete unusual records simply because they look inconvenient. First investigate whether they are errors or genuine events. Record important changes so the work can be checked and repeated.

### Stage 4: Analyse or build a model
Use a method that fits the question. Analysis might involve counting, calculating averages, comparing groups, creating charts or testing a hypothesis. A model might be a statistical equation or machine-learning system.

A school may compare attendance rates and assessment results by class. It should not conclude that attendance caused a score difference without considering other explanations and the limits of the data.

Not every project needs machine learning. Choose a method because it answers the question, not because it sounds advanced.

### Stage 5: Evaluate the result
Evaluation means checking whether the analysis or model is suitable, reliable and useful.

For an analysis, check whether totals reconcile with source records, definitions and calculations are correct, relevant groups or periods have been omitted, conclusions are supported, and uncertainty and limitations are explained.

For a predictive model, test it on data not used for training, compare it with a sensible baseline and examine the types and consequences of errors. A strong average score may hide poor performance for a group that matters.

Ask intended users whether the result is understandable and supports the decision.

### Stage 6: Communicate, deliver and monitor
The result must reach the people who need it. Delivery might be a written report, spreadsheet, dashboard, application or operational process.

Explain the question, data and period, method, main findings, limitations and recommended next steps where justified.

If a dashboard refreshes weekly, someone must own the refresh and check that the data is current. If a model is used in a live service, the team must monitor performance, failures and changing conditions. A model that worked last year may become less useful when customer behaviour changes.

## 3. The lifecycle is a loop, not a straight line

Real work moves backwards and forwards:
- Data understanding may reveal that the original question cannot be answered with available records.
- Preparation may expose inconsistent recording that requires investigation at the source.
- Evaluation may show that the method does not answer the question.
- After delivery, users may reveal a new question or unexpected effect.

A useful project is not one that follows a diagram perfectly. It is one that makes assumptions visible, checks evidence and adapts responsibly.

## 4. Worked example: investigating school attendance

A school leader notices that attendance appears lower this term.

1. **Problem:** Establish whether attendance changed, in which classes and over what period.
2. **Data:** Obtain authorised attendance records, school-calendar dates and class lists.
3. **Preparation:** Check duplicate entries, absent learners, closure days and consistent class identifiers.
4. **Analysis:** Calculate attendance using a defined denominator. For example, attendance rate may be present learner-days divided by possible learner-days, excluding days when school was officially closed.
5. **Evaluation:** Check totals against class registers, compare equivalent periods and investigate missing records.
6. **Delivery:** Explain which classes show a change, what evidence supports the finding and what further investigation is needed.

Do not assume low attendance is caused by learner motivation. Transport, illness, weather, school fees, timetable changes and record-keeping problems may all need investigation. Data may identify where to ask better questions without providing a complete explanation.

## 5. Common project failures

- Starting with a tool before agreeing on the problem.
- Ignoring data quality and producing misleading totals.
- Confusing association with cause.
- Skipping evaluation and sharing unchecked results.
- Ignoring users and delivering something they cannot access or understand.
- Failing to monitor a process after delivery.

## 6. Check your understanding
1. Why should a project begin by understanding the problem?
2. What is the difference between understanding data and preparing data?
3. Why might a team return to an earlier lifecycle stage?
4. Give two checks to perform before sharing an analysis.
5. What responsibilities remain after a dashboard or model is delivered?

**Practice activity:** Choose a simple question, such as whether a shop's daily sales vary by weekday. Write one action for each of the six lifecycle stages. You do not need real business data; label invented example data as simulated.

## Lesson summary
A data science project commonly moves through problem understanding, data understanding, preparation, analysis or modelling, evaluation, and communication or delivery. The stages are iterative. A responsible project checks evidence, explains limitations and considers what happens after delivery.

**Looking ahead:** Lessons 05 and 06 develop the problem-framing and analytical-thinking skills used at the beginning of this lifecycle.