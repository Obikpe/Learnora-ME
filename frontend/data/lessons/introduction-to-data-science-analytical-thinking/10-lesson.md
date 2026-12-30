# Lesson 10 - Success Metrics: How Do We Know Whether We Succeeded?

**Course:** ws_01 | **ID:** ws_01_l10 | **Level:** Beginner | **Prerequisites:** None

## Learning objectives
By the end of this lesson, you should be able to explain a metric and a KPI, define a baseline and target, distinguish leading and lagging indicators, and connect technical performance with a real outcome.

## 1. What is a metric?

A **metric** is a measurement used to describe something. Examples include the number of orders received, average delivery time, attendance rate and total monthly revenue.

A **key performance indicator (KPI)** is a measurement selected because it helps assess progress towards an important objective. Every KPI is a metric, but not every metric is important enough to be a KPI.

Suppose a delivery company wants to improve reliability. It could measure website visits, number of drivers, total deliveries and the percentage of orders delivered within the promised window. The last measure may be more directly connected to the objective, depending on how reliability is defined.

## 2. Start with the outcome

A project should not define success only as completing a technical task. Building a dashboard, writing code or achieving a model score may be a milestone, but it does not automatically mean the underlying problem improved.

Imagine a payment provider develops a fraud-detection model. The model's classification score is one technical measure. The organisation also needs to consider fraud losses, legitimate transactions incorrectly blocked, customer experience, investigation workload and operating cost.

A model can appear accurate while making an unacceptable number of errors on a group of legitimate customers. Technical evaluation and business evaluation answer related but different questions.

## 3. Understand the measurement terms

- **Metric:** a defined measurement, such as completed deliveries.
- **KPI:** a metric selected to track an important objective.
- **Baseline:** the measured starting point before an intervention or change.
- **Target:** the desired level or direction of change.
- **Time period:** the dates over which the measure is calculated.
- **Data source:** the system or records used to calculate it.
- **Owner:** the person or team responsible for monitoring and acting on the result.

A target without a baseline can be difficult to interpret. A percentage without a clear denominator can also mislead.

For example, “late deliveries fell by 5%” could mean a relative reduction of 5%, or a fall of five percentage points. If the rate falls from 20% to 15%, that is a reduction of five percentage points and a relative reduction of 25%. State which one you mean.

## 4. Define a KPI carefully

A useful KPI definition should answer:
1. What exactly is counted or calculated?
2. Which records are included and excluded?
3. What is the numerator and denominator, if it is a rate?
4. What period is used?
5. Where does the data come from?
6. Who checks and owns the measure?

Example: On-time delivery rate could be defined as the number of eligible completed orders delivered within the customer promise window divided by all eligible completed orders in the same period, multiplied by 100. The organisation must define treatment of cancellations, rescheduled orders and missing timestamps before comparing results.

Without a consistent definition, two teams may report different values while using the same KPI name.

## 5. Build a simple KPI tree

A KPI tree connects a broad objective to measures that help explain progress.

Suppose a shop wants to improve operating profit. Possible contributing measures include:
- Revenue.
- Cost of goods sold.
- Operating expenses.
- Stock write-offs.

Revenue can be examined through transaction count and average transaction value. These measures help investigate the outcome, but the exact relationships and definitions must match the business.

A KPI tree is not proof that changing one branch will cause the top-level outcome to improve. It is a way to organise questions and identify measures worth monitoring.

## 6. Leading and lagging indicators

A **lagging indicator** measures an outcome after it has occurred. Examples include monthly profit, completed sales or the number of orders delivered late last month.

A **leading indicator** is a measure that may provide an earlier signal about a future outcome or an operational factor that can be acted on. Examples may include current stock-out days, maintenance backlog or unresolved delivery exceptions.

Leading indicators are not guaranteed predictors. A high number of unresolved issues may signal future problems, but the relationship should be checked.

A balanced report often includes both:
- Lagging indicators show what happened.
- Leading indicators help teams monitor conditions that may influence what happens next.

## 7. Avoid vanity metrics

A vanity metric looks impressive but does not clearly help someone make a decision. Examples might include total app downloads or dashboard views when the real goal is customer retention or service quality.

A metric is not automatically useless because it is easy to count. Website visits can matter if the objective is to understand reach. The question is whether the measure is connected to the goal and whether someone can interpret or act on it.

Ask: If this number changes, would we know what it means, what may have caused it and what action should be considered?

## 8. Write a success statement

Use this structure:

**We will assess success by measuring [defined KPI], from [baseline] towards [target] over [period], using [source], while monitoring [important balancing measure].**

Example:
“We will assess whether the delivery improvement is working by measuring the percentage of eligible orders delivered within the promised window over the next eight weeks, compared with the previous eight-week baseline. We will also monitor delivery cost and customer complaints.”

This example does not invent a target. The organisation should set one after understanding its baseline, capacity and priorities.

## 9. Check your understanding
1. What is the difference between a metric and a KPI?
2. Why must a rate have a clear numerator and denominator?
3. Explain baseline and target.
4. Give one leading and one lagging indicator for a shop.
5. Why can a model's accuracy fail to represent business success?

**Practice activity:** Choose a goal such as reducing late deliveries or improving school attendance. Define one KPI, its numerator and denominator, baseline period, target period, data source and one balancing measure that could reveal an unintended consequence.

## Lesson summary
Success should be defined before analysis begins. A KPI is a carefully defined metric connected to an objective. Baselines, targets, periods, sources and ownership make measures interpretable. Leading indicators may provide early signals; lagging indicators describe outcomes. Technical scores matter, but they do not replace real-world evaluation.