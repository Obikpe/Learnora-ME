# Lesson 13 - Hypothesis Testing and Understanding p-Values

**Course:** ws_03 | **ID:** ws_03_l13 | **Level:** Beginner | **Estimated time:** 35 minutes | **Prerequisites:** Lessons 01-12

## Learning objectives
You should be able to explain the purpose of hypothesis testing, distinguish null and alternative hypotheses, interpret a p-value and recognise why statistical significance is not the same as practical importance.

## 1. What is a hypothesis?
A hypothesis is a statement that can be examined using evidence. In statistics, hypothesis testing provides a structured way to assess whether sample data is sufficiently inconsistent with a specified starting claim.

Suppose a delivery company claims that its average delivery time is 45 minutes. A researcher collects a sample to investigate whether the average differs from that claim.

## 2. Null and alternative hypotheses
The **null hypothesis**, often written H₀, is the starting statement used for the test. In our example, it may state that the population mean delivery time is 45 minutes.

The **alternative hypothesis**, often written H₁ or Hₐ, describes the difference or relationship the research is investigating. It may state that the population mean is different from 45 minutes.

The alternative should be chosen before looking at the result. A two-sided alternative asks whether the mean differs in either direction. A one-sided alternative asks about a specified direction and needs a clear justification.

## 3. What is a p-value?
A p-value is the probability, assuming the null hypothesis and the test assumptions are true, of obtaining a result at least as extreme as the one observed.

A small p-value indicates that the observed result would be unusual under the null model. It can provide evidence against the null hypothesis.

A p-value is not the probability that the null hypothesis is true, the probability that the result happened by chance alone, the size or importance of an effect, or proof that the alternative hypothesis is true.

## 4. Significance level
Researchers often choose a significance level, commonly 0.05, before conducting a test. If the p-value is below that threshold, the result is described as statistically significant under the chosen test.

The threshold is a decision convention, not a magical boundary between truth and falsehood. A p-value of 0.049 and one of 0.051 do not represent completely different realities.

## 5. Statistical versus practical significance
A very large dataset may detect a tiny difference that has little practical importance. A smaller dataset may fail to detect a meaningful difference because it contains too much uncertainty.

Always consider the size of the difference, its uncertainty, the context and the cost or benefit of acting on it.

## 6. Errors and limitations
A Type I error occurs when a test rejects a true null hypothesis. A Type II error occurs when a test does not reject a false null hypothesis. No test removes all risk of error.

Testing many hypotheses also increases the chance of finding apparently significant results by coincidence if multiple testing is not considered.

## 7. A careful conclusion
Instead of saying 'The p-value proves the new process works', say 'The sample provides evidence of a difference under the specified test; the size, uncertainty and practical importance of that difference should also be examined.'

## Check your understanding
1. What is the role of the null hypothesis?
2. What does a p-value describe?
3. Does p = 0.03 mean there is a 3% chance the null hypothesis is true?
4. Why is statistical significance different from practical importance?

## Lesson summary
Hypothesis testing compares sample evidence with a defined null model. A p-value measures how unusual the observed result would be under that model and its assumptions. It does not prove a hypothesis, measure effect size or replace practical judgement.
