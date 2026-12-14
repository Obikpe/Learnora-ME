# Lesson 18 - Practical Statistical Investigation: From Question to Evidence

**Course:** ws_03 | **ID:** ws_03_l18 | **Level:** Beginner | **Estimated time:** 45 minutes | **Prerequisites:** Lessons 01-17

## Learning objectives
You should be able to plan a small statistical investigation, select suitable summaries, interpret sample evidence and communicate findings with appropriate limitations.

## 1. The investigation
A community learning centre wants to understand how learners use its evening study sessions. It has a fictional teaching dataset containing one row per learner who registered for the programme. The dataset includes study-session attendance, weekly study hours and an end-of-course assessment score.

The dataset below is simulated for this lesson. Every learner ID and value is invented. It is deliberately small so you can calculate and check the summaries by hand. It must not be presented as findings from a real centre.

| Learner | Sessions attended (out of 8) | Study hours per week | Assessment score (out of 100) |
|---|---:|---:|---:|
| L01 | 2 | 1 | 48 |
| L02 | 3 | 2 | 52 |
| L03 | 4 | 2 | 58 |
| L04 | 4 | 3 | 60 |
| L05 | 5 | 3 | 63 |
| L06 | 5 | 4 | 66 |
| L07 | 6 | 4 | 70 |
| L08 | 6 | 5 | 72 |
| L09 | 7 | 5 | 76 |
| L10 | 7 | 6 | 79 |
| L11 | 8 | 6 | 83 |
| L12 | 8 | 7 | 85 |

The table contains one row per learner. The attendance column is a count, study hours are a numerical measurement, and assessment score is a numerical measurement.

The centre asks: 'Are learners who attend more study sessions achieving higher assessment scores?' This is a useful starting question, but it does not automatically imply that attendance causes higher scores.

## 2. Define the population and sample
The population might be all learners registered at the centre during a specified term. The sample is the set of learner records included in the teaching dataset.

Before analysing, record how the sample was created. If the dataset contains only learners who completed the course, learners who withdrew are missing. That may affect the conclusions.

## 3. Identify variables
- Study-session attendance: a count.
- Weekly study hours: a numerical measurement.
- Assessment score: a numerical measurement.
- Course completion: a categorical outcome.

Define units and categories. Confirm whether attendance means sessions registered for or sessions actually attended.

## 4. Describe the data
Start with counts and percentages for completion and attendance categories. Calculate suitable measures of centre for study hours and assessment scores. Compare mean and median where unusual values or skewness may matter. Describe spread using range or standard deviation, and examine the distribution for unusual observations.

Do not remove unusual records simply because they look different. Check whether they are errors or genuine observations.

## 5. Examine a relationship
A scatterplot of weekly study hours against assessment score can help show whether the two variables tend to move together. Correlation can summarise a linear relationship. If a simple regression line is used, explain the slope in context and inspect the limitations.

A positive association would not prove that additional study hours caused higher scores. Prior knowledge, access to learning materials, teaching support, health and other factors may influence both.

## 6. Interpret uncertainty
If the records are a sample, avoid treating sample averages as exact population values. Consider how the sample was selected and whether missing records may differ from included records.

If the sample is small or not representative, say so. Do not manufacture confidence intervals or p-values when the assumptions and design are not suitable.

## 7. Communicate findings
A concise report should include the question and why it matters, the population and sample, the data source and variable definitions, descriptive summaries and relevant visual evidence, the relationship investigated and what it does or does not show, limitations and possible sources of bias, and a cautious recommendation for further investigation.

## 8. Your practice task
Use the table above. Complete these tasks:
- Define the population and sample.
- Classify the variables.
- Calculate the mean and median of assessment scores.
- Describe the spread and identify unusual values for review.
- Calculate the proportion of learners who attended at least half of the sessions.
- Describe the relationship between attendance and score without claiming causation.
- Write two limitations and one question that further data could help answer.

If no dataset is supplied, do not invent findings. Submit the analysis plan and state which results remain unknown.

## Final reflection
Can another person reproduce your calculations? Have you stated the denominator for every percentage? Have you distinguished observed results from explanations? Have you explained what the data cannot establish?

## Lesson summary
A statistical investigation begins with a clear question and defined population. It identifies variables, describes the data, examines relationships and communicates uncertainty. Good statistical work is not about using every available test; it is about choosing methods that fit the question and being honest about the evidence.
