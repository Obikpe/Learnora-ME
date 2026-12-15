# Lesson 14 - Documenting and Presenting Analytical Work

**Course:** ws_01 | **ID:** ws_01_l14 | **Level:** Beginner | **Prerequisites:** None

## Learning objectives
By the end of this lesson, you should be able to document an analysis so another person can understand it, explain findings in a clear order, distinguish findings from recommendations, and communicate limitations honestly.

## 1. Why documentation matters

An analysis should not depend entirely on the person who created it being present to explain every detail. Documentation helps another person understand what question was asked, where the data came from, what was done and how conclusions were reached.

It also helps you reproduce your work later. If you cannot remember how a figure was calculated, it is difficult to check or update it.

Documentation does not need to be complicated. A clear README file, a data dictionary and a short report are often enough for a beginner project.

## 2. The README

A README is a document that introduces a project. A useful README can include:

1. **Project title and summary:** What is the work about?
2. **Problem and question:** What did you investigate?
3. **Data source:** Where did the data come from? Is it public, authorised, synthetic or simulated?
4. **Period and scope:** Which records were included?
5. **Preparation:** What quality checks and transformations were performed?
6. **Method:** What calculations, comparisons or models were used?
7. **Findings:** What did the analysis show?
8. **Recommendations:** What action could be considered, and why?
9. **Limitations:** What cannot be concluded?
10. **Reproduction:** What software or steps are needed to repeat the analysis?

Do not include private information, access tokens, passwords or restricted raw data in a public repository.

## 3. The data dictionary

A data dictionary explains the fields in a dataset. It may include the field name, meaning, data type, unit, allowed values and notes.

| Field | Meaning | Type or unit | Example |
|---|---|---|---|
| order_date | Date the order was placed | Date | 2026-04-03 |
| product_code | Identifier for a product | Text | P014 |
| quantity | Number of units | Whole number | 3 |
| sales_amount | Recorded sales amount | Currency (₦) | 12,000 |

A good dictionary makes assumptions visible. If sales_amount includes tax or excludes refunds, document that definition. If the meaning is unknown, do not invent one; investigate or mark it as unresolved.

## 4. Explain the method

A reader should understand how you reached the result. Explain:
- Which records were included or excluded.
- How missing values and duplicates were handled.
- How calculations were defined.
- Which comparisons were made.
- Which tools and methods were used.
- How results were checked.

For a percentage, state the numerator and denominator. For an average, state what was averaged and whether unusual values were included. A chart title alone is not enough to explain a calculation.

## 5. Present the answer before the detail

A clear presentation often begins with the main message, followed by evidence and limitations.

For example:

**Main message:** In this simulated dataset, recorded sales were higher on weekends than weekdays.

**Evidence:** The comparison uses total sales by day category over the defined simulated period.

**Interpretation:** This suggests a difference in the recorded pattern, but it does not establish why the difference occurred.

**Possible next step:** Check opening hours, promotions and customer traffic before changing staffing levels.

This order helps the audience understand why the analysis matters. Do not claim that a pattern is statistically significant unless an appropriate statistical test supports that statement.

## 6. Findings, interpretations and recommendations are different

- **Finding:** What the data shows after the stated calculation.
- **Interpretation:** What the finding may mean in context.
- **Recommendation:** What someone could consider doing.
- **Outcome:** What happened after an action was taken and measured.

Example:
- Finding: Product A accounted for 30% of recorded sales in the sample.
- Interpretation: Product A is an important contributor to the sample's sales amount.
- Recommendation: Review whether its stock level is appropriate.
- Outcome: Only after a stock change is implemented and measured can you report whether availability or sales changed.

Do not write a recommendation as if it were a proven outcome.

## 7. Communicate uncertainty and limitations

Every dataset has limits. It may cover only one branch, omit cash sales, contain missing dates or represent a short period. A model may perform less well when conditions change.

A limitation is not an admission of failure. It tells the reader how far the conclusion can be trusted.

Use precise wording:
- “The records show an association” rather than “X caused Y” when causation has not been established.
- “The analysis covers the available records for these dates” rather than “This represents all customers” when the sample is incomplete.
- “The target is proposed” rather than “The business will save this amount” when the outcome has not been measured.

## 8. Charts should support a message

A chart should have a clear title, labelled axes, units, readable categories and an appropriate scale. Choose a chart according to the task:
- Bar chart for comparing categories.
- Line chart for change over time.
- Histogram for the distribution of a numerical measure.
- Scatter plot for examining the relationship between two numerical measures.

Do not use a chart simply because it looks attractive. Avoid misleading scales, unnecessary 3D effects and too many colours. Explain the period and source.

## 9. Check your understanding
1. Why is a README useful?
2. What information belongs in a data dictionary?
3. Explain the difference between a finding and a recommendation.
4. Why should a report include limitations?
5. What information should accompany a percentage?

**Practice activity:** Write a short README for your Lesson 13 project. Include its question, data source, method, one finding or expected output, limitations and next step. If the project uses simulated data, say so prominently.

## Lesson summary
Good documentation makes analytical work understandable, checkable and reusable. A README explains the project, a data dictionary defines fields, and a report communicates the question, method, findings and limitations. Separate what the data shows from what you think it means and what you recommend doing.