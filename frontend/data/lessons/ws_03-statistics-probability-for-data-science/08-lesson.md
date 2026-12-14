# Lesson 08 - Conditional Probability and Independence

**Course:** ws_03 | **ID:** ws_03_l08 | **Level:** Beginner | **Estimated time:** 30 minutes | **Prerequisites:** None

## Learning objectives
You should be able to explain conditional probability, interpret a probability given new information, and distinguish independent from dependent events.

## 1. Probability can change when we learn something
A probability may be different when we know additional information. Suppose 20% of all recorded service requests are escalated. Among requests submitted outside normal working hours, 35% are escalated.

The second percentage is conditional: it describes escalation among the requests that meet the condition 'submitted outside normal working hours'. It is not the percentage among all requests.

Conditional probability is written P(A | B), read as 'the probability of A given B'. It means we restrict our attention to cases where B is true and ask what proportion of those cases also have A.

## 2. Calculate from a table
Imagine 100 requests:
- 40 were submitted outside normal working hours.
- 14 of those 40 were escalated.
- 6 of the 60 requests submitted during normal hours were escalated.

The probability of escalation among all requests is 20/100 = 20%.

The conditional probability of escalation given an out-of-hours request is 14/40 = 35%.

The denominator changes because the question changed. We are now looking only at the 40 out-of-hours requests.

## 3. Independence
Two events are independent when knowing that one occurred does not change the probability of the other, under the model being used.

For independent events, P(A | B) = P(A), provided P(B) is not zero. If knowing B changes the probability of A, the events are dependent.

Independence is a specific assumption, not something we should casually claim. Two events may appear unrelated but still share a common factor.

For example, umbrella use and wet roads may be associated because both are influenced by rain. Carrying an umbrella does not cause the road to become wet.

## 4. Do not reverse conditional probabilities
P(A | B) is not generally the same as P(B | A). The probability that a request is escalated given that it arrived after hours is not the same as the probability that it arrived after hours given that it was escalated.

The denominator differs in each calculation. Always read the condition after the vertical bar and identify the group being considered.

## 5. A practical interpretation
A school may find that a higher proportion of learners who attend an optional study session pass an examination. This is an association. It does not prove that the session alone caused the difference. Learners who choose to attend may also differ in motivation, prior preparation or available study time.

Conditional probabilities describe patterns within groups. Explaining why those patterns occur requires additional reasoning and evidence.

## Common mistakes
- Using the full dataset as the denominator when the question is conditional.
- Assuming P(A | B) equals P(B | A).
- Calling events independent without evidence or a justified model.
- Treating conditional association as proof of cause.

## Check your understanding
1. What does P(A | B) mean in plain language?
2. If 12 of 30 evening requests are escalated, what is the conditional escalation proportion?
3. How would you recognise independence?
4. Why is P(A | B) not generally equal to P(B | A)?

## Lesson summary
Conditional probability asks about likelihood within a defined group. Independence means one event does not change the probability of another. Always identify the condition and denominator before interpreting a probability.
