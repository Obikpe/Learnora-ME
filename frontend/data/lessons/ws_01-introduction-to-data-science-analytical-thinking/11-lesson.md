# Lesson 11 - Illustrative Case Studies: Wins, Risks and Failures

**Course:** ws_01 | **ID:** ws_01_l11 | **Level:** Beginner | **Prerequisites:** None

## Learning objectives
By the end of this lesson, you should be able to identify good practices in data projects, recognise common failure patterns, and explain why a project should be evaluated for both benefit and harm.

## 1. How to learn from a case study

A case study describes a situation so that we can examine decisions, methods and consequences. The examples in this lesson are hypothetical teaching scenarios. They are not reports about named companies, and no performance figures are claimed as real-world results.

As you read, distinguish:
- The facts stated in the scenario.
- The assumptions made by the team.
- The evidence they collect.
- The conclusions supported by that evidence.
- The actions they choose to test.

This distinction is important because a confident story is not necessarily a reliable analysis.

## 2. Hypothetical payment-fraud investigation

A payment provider wants to reduce fraudulent transactions without unnecessarily blocking legitimate customers.

The team first defines what counts as a confirmed fraudulent transaction and how losses are measured. It examines available records, checks how fraud labels are created and identifies limitations. It also considers privacy, security and whether the data may lawfully be used for the proposed purpose.

The team may begin with transparent rules, such as flagging transactions that meet a clearly defined risk condition for further review. It compares the rules with a more advanced model only if there is a suitable reason and enough reliable data.

Evaluation should consider more than one score:
- Fraud losses identified or prevented.
- Legitimate transactions incorrectly flagged.
- Fraud cases missed.
- Time and cost required for investigation.
- Customer complaints and delays.
- Differences in errors across relevant customer groups.

The team should test changes carefully, provide human review where appropriate and monitor performance after release.

**Lesson:** A useful fraud system balances detection with the harm caused by incorrectly flagging legitimate activity. High accuracy alone is not enough.

## 3. Hypothetical retail-inventory investigation

A retailer notices stock-outs in one region while excess stock sits elsewhere. The team asks whether stock allocation and replenishment could be improved.

It compares product demand, available inventory, replenishment lead times, transfer costs and stock-out records. It checks whether records use consistent product codes and whether stock counts are reliable.

A simple summary may reveal that certain products are repeatedly unavailable in one location while other locations hold more stock than they need. This pattern may justify a small, controlled change in replenishment or stock placement.

The team should measure product availability, expiry or damage, transfer costs and customer outcomes. It should not assume that moving stock will automatically solve the problem: transport costs, demand changes and storage conditions may affect the result.

**Lesson:** Begin with a clear operational question and test a proportionate change. A predictive model is not always necessary.

## 4. Failure pattern: a dashboard without an owner

Imagine a team creates many dashboards before agreeing on the decisions they should support.

Possible problems:
- No one defined the questions or intended users.
- Different pages calculate the same metric differently.
- Data is refreshed manually and becomes outdated.
- Managers cannot access the dashboard.
- No one is responsible for acting on the information.

The dashboard may look impressive but fail to change any process. The lesson is not that dashboards are useless. It is that a reporting product needs an owner, trusted definitions, a refresh plan and an audience that can use it.

## 5. Failure pattern: a model learns historical bias

Imagine a lender trains a model on past loan approval decisions. Those decisions may reflect unequal access to credit or inconsistent human judgement. If the model learns those patterns without proper review, it may reproduce unfair outcomes.

The team should examine how labels were created, who is represented, whether the data is suitable for the intended population, how errors differ across groups and whether people can challenge decisions.

Removing a sensitive field does not automatically remove bias. Other fields may act as proxies for unequal circumstances.

**Lesson:** Historical data describes past decisions; it does not prove that those decisions were fair or correct.

## 6. Failure pattern: confusing correlation with cause

Imagine an organisation observes that customers who receive a promotional message spend more than customers who do not. It concludes that the message caused higher spending.

But perhaps the organisation sent messages mainly to customers who were already frequent buyers. The groups were different before the message was sent. The observed difference may not be caused by the promotion.

A carefully designed experiment, where appropriate and ethical, may provide stronger evidence. Otherwise, the analyst should state the limits of the comparison.

## 7. A checklist for your first project

A responsible project should have:
1. A clear question and intended user.
2. A defined measure and time period.
3. Suitable data with known limitations.
4. A method that fits the question.
5. Checks for accuracy and bias.
6. A result communicated in understandable language.
7. A decision owner and a way to monitor outcomes.

## 8. Check your understanding
1. Why are the examples in this lesson labelled hypothetical?
2. Why should a fraud model be evaluated for false positives as well as fraud detection?
3. What can make a dashboard unused even when it looks professional?
4. Why might historical loan decisions contain bias?
5. What additional evidence may be needed before claiming a promotion caused higher spending?

**Practice activity:** Choose one of the scenarios. Write down the question, data needed, possible method, one risk, one limitation and two measures that should be monitored after a change.

## Lesson summary
Case studies help us learn how to frame, evaluate and deliver data work. Successful projects connect a clear question to appropriate evidence and an intended user. Failures often begin with unclear goals, unreliable data, weak evaluation, bias or a lack of ownership. Always distinguish hypothetical examples from documented results.