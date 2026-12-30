# Lesson 06 - Analytical Thinking Frameworks

**Course:** ws_01 | **ID:** ws_01_l06 | **Level:** Beginner | **Prerequisites:** None

## Learning objectives
By the end of this lesson, you should be able to break a problem into organised parts, explain MECE, write testable hypotheses, use the Pareto principle carefully and apply first-principles reasoning.

## 1. Why use a framework?

A framework is a repeatable way to organise thinking. When a problem feels large, it is easy to jump to the first explanation that comes to mind. A framework helps you slow down, separate different parts of the problem and decide what evidence to examine.

Frameworks do not replace judgement. They are aids, not guarantees that every possible cause has been found.

## 2. MECE: mutually exclusive and collectively exhaustive

MECE stands for **Mutually Exclusive, Collectively Exhaustive**.

- Mutually exclusive means the categories do not overlap under the definitions you have chosen.
- Collectively exhaustive means the categories together cover the full scope you intended to examine.

Suppose a shop wants to classify each completed transaction by payment method. If the shop uses cash, card and bank transfer as its categories, it must define what happens when a customer splits payment across methods. Without a clear rule, a transaction may be counted in more than one category or not fit any category.

MECE is useful for structuring a problem, but not every real-world problem can be divided perfectly. State your definitions and check for gaps.

### A worked example: revenue

For a simple retail business, revenue can be represented as:

**Revenue = Number of completed transactions × Average revenue per transaction.**

Average revenue per transaction can be explored further by product mix, quantities and prices. This is an identity when the measures are defined consistently, not a universal causal explanation.

If revenue falls, this decomposition suggests questions:
- Did the number of transactions fall?
- Did average revenue per transaction fall?
- Did the product mix or average price change?
- Are refunds, discounts or missing records affecting the calculation?

Do not mix unrelated categories and call them MECE. “Customers” and “sales” overlap because customer activity can affect sales. Instead, choose a defined outcome and decompose it using compatible measures.

## 3. Build a problem tree

A problem tree starts with a central outcome and breaks it into contributing questions.

Example: “The number of completed deliveries fell.”

Possible branches:
- Fewer orders were received.
- A smaller proportion of orders were dispatched.
- A smaller proportion of dispatched orders were completed.

Each branch can be investigated further. For example, dispatch completion may be affected by rider availability, vehicle downtime, address problems or customer unavailability. These are possible explanations, not proven causes.

A useful tree is specific enough to guide data collection. Avoid creating so many branches that nobody can test them.

## 4. Hypothesis-driven thinking

A **hypothesis** is a proposed explanation or expectation that can be examined with evidence. It is not a fact simply because it sounds reasonable.

A useful format is:

**We suspect [possible explanation]. If this explanation is correct, we would expect to observe [specific evidence].**

Example:
- Observation: A supermarket's revenue declined in May.
- Hypothesis: More frequent stock-outs of popular products may have contributed to the decline.
- Expected evidence: The products with more stock-out days should show lower sales opportunities during those periods, after considering other relevant factors.

The analysis should also look for evidence that challenges the hypothesis. Perhaps footfall fell, prices changed, the store was closed for renovations or records are incomplete.

A hypothesis should be specific enough to test. “The business is poorly managed” is too broad. “The proportion of scheduled opening hours lost to equipment downtime increased in May” is more measurable if reliable downtime records exist.

## 5. Correlation is not causation

Two measures are correlated when they vary together in a systematic way. This does not by itself prove that one causes the other.

Suppose umbrella sales and rainfall both rise during a particular period. Rain may help explain umbrella demand, but other factors could also influence sales. The analyst should understand the timing, context and possible confounding factors.

A **confounding factor** is another variable that is related to both the possible cause and the outcome, making their relationship harder to interpret. For example, seasonal demand may affect both staffing levels and sales.

Stronger causal conclusions may require a carefully designed experiment or another suitable causal-inference method. A simple comparison is often not enough.

## 6. Pareto thinking: the 80/20 principle

The Pareto principle is a heuristic suggesting that a relatively small share of causes may account for a large share of an outcome. The familiar 80/20 split is not a law and is not guaranteed.

For example, a business may discover that a small number of products account for a large share of recorded stock write-offs. The actual distribution must be calculated from its data.

A simple approach:
1. Choose a clearly defined outcome, such as recorded write-off value.
2. Group it by a meaningful category, such as product.
3. Add the values within each category.
4. Sort categories from largest to smallest.
5. Calculate each category's share of the total.
6. Calculate the cumulative share to see how quickly the total is reached.

Do not assume that the top 20% of products will cause 80% of waste. Check the result. Also consider whether focusing only on high-value categories could hide safety, fairness or operational concerns.

## 7. First-principles thinking

First-principles thinking means breaking an issue down into basic facts and requirements instead of accepting assumptions or copying a familiar solution.

Suppose a pharmacy wants to reduce stock expiry. Ask:
- What makes stock expire before it is sold?
- What information determines how much should be ordered?
- How long does replenishment take?
- What rules govern safe storage, handling and sale?
- What actions are actually within the pharmacy's control?

This approach may reveal that better demand records, stock rotation or supplier communication should be investigated before buying a new software system.

## 8. Put the frameworks together

For a problem such as falling supermarket revenue:
1. Define the outcome and period.
2. Decompose the outcome into meaningful parts.
3. List possible explanations under each part.
4. Turn the most important explanations into testable hypotheses.
5. Identify what evidence would support or challenge each one.
6. Prioritise tests by importance, feasibility and risk.
7. Communicate what the evidence establishes and what remains uncertain.

## 9. Check your understanding
1. Explain MECE in your own words.
2. Why must categories have clear definitions?
3. Write a hypothesis about a rise in delivery delays and state what evidence you would expect if it were true.
4. Why is 80/20 a heuristic rather than a guaranteed rule?
5. Give an example of correlation that does not necessarily establish causation.

**Practice activity:** Choose a simple problem such as falling attendance, delayed deliveries or rising shop expenses. Create a problem tree with at least two branches. Write two testable hypotheses and state one alternative explanation for each.

## Lesson summary
Analytical frameworks help organise complex questions. MECE encourages clear, non-overlapping and sufficiently complete categories. Problem trees break outcomes into smaller questions. Hypotheses make explanations testable. Pareto thinking helps prioritise only after the actual distribution is measured, and first-principles reasoning challenges assumptions. None of these methods replaces evidence or judgement.