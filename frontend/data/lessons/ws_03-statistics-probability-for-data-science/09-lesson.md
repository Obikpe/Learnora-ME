# Lesson 09 - Introduction to Probability Distributions

**Course:** ws_03 | **ID:** ws_03_l09 | **Level:** Beginner | **Estimated time:** 35 minutes | **Prerequisites:** None

## Learning objectives
You should be able to explain what a probability distribution represents and recognise the basic purpose of Bernoulli, binomial and normal distributions.

## 1. From individual events to a pattern of possibilities
A probability distribution describes the possible values of a variable and how probability is assigned to those values.

Suppose a delivery team wants to understand how many deliveries may arrive late in a day. The number could be 0, 1, 2, 3 or more. A distribution describes how likely each possible count is under a defined set of conditions.

A distribution is not a prediction of exactly what will happen tomorrow. It is a model of possible outcomes and their likelihood.

## 2. Random variables
A random variable is a numerical quantity whose value is uncertain before an outcome is observed. Examples include the number of late deliveries tomorrow, the number of calls received in an hour, or the waiting time for the next customer.

A discrete random variable takes separate countable values, such as 0, 1, 2, 3. A continuous random variable can take many possible values within a range, such as waiting time or distance.

## 3. Bernoulli and binomial ideas
A Bernoulli situation has one trial with two possible outcomes, often called success and failure. 'Success' is simply the event being counted; it does not have to be good.

For example, a delivery either arrives within the agreed window or it does not. If we define 'within the window' as success, each delivery has one of two outcomes.

A binomial setting counts the number of successes across a fixed number of trials, under assumptions such as the same success probability for each trial and independence between trials. If we examine 10 deliveries and count how many arrive within the window, the count may be modelled with a binomial distribution if those assumptions are reasonable.

Do not use the binomial model automatically. If deliveries are strongly dependent because they share the same weather disruption or route closure, independence may not be reasonable.

## 4. The normal distribution
The normal distribution is a continuous, symmetric, bell-shaped probability distribution. Values near the centre are more common, while values far from the centre are less common.

The normal distribution is useful in many statistical methods, but not every dataset follows it. Income, waiting times and counts are often skewed rather than normal.

In a normal distribution, the mean and median are equal and the distribution is symmetric around the centre. The standard deviation describes how spread out values are.

## 5. Model assumptions matter
A probability distribution is a simplified model. It can help us reason about uncertainty, but its usefulness depends on whether its assumptions fit the situation. A model that ignores dependence, changing conditions or an unusual population may give misleading probabilities.

## 6. Why this matters for data science
Distributions help data scientists understand uncertainty, choose appropriate statistical methods and interpret model outputs. Later courses will introduce more advanced models. At this stage, focus on what a distribution represents and why the assumptions behind it matter.

## Check your understanding
1. What does a probability distribution describe?
2. What is the difference between a discrete and continuous random variable?
3. What kind of situation can a binomial distribution represent?
4. What are two features of a normal distribution?
5. Why should we check assumptions before choosing a distribution?

## Lesson summary
A probability distribution describes possible values and their likelihood. Bernoulli and binomial models represent counts of two-outcome events under defined assumptions; the normal distribution is a symmetric continuous model. Distributions are useful models, not guarantees.
