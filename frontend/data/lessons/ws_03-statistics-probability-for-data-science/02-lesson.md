# Lesson 02 - Understanding Data, Variables and Measurement

**Course:** ws_03 | **ID:** ws_03_l02 | **Level:** Beginner | **Estimated time:** 30 minutes | **Prerequisites:** None

## Learning objectives
You should be able to identify a variable and an observation, distinguish categorical from numerical data, and explain the main measurement scales.

## 1. What is an observation?
An observation is one recorded case or unit in a dataset. It could be one learner, one shop transaction, one delivery, one household or one day of weather measurements.

A variable is a characteristic recorded about each observation. In a learner dataset, variables might include age, class, attendance status and examination score. The value is the actual entry recorded for one observation.

For example, in a table of delivery records, one row may represent one delivery. The delivery date, distance, delivery method and delivery duration are variables. The value 42 minutes is one recorded delivery duration.

Understanding what each row represents is essential. If one row represents an order and another dataset has one row per item within an order, their row counts do not represent the same thing.

## 2. Categorical and numerical variables
**Categorical variables** describe groups or labels. Examples include payment method, state, product category and attendance status. The labels may be words or numbers used as codes. A code such as 1 for 'present' and 0 for 'absent' does not make attendance status a measured quantity.

**Numerical variables** represent quantities for which arithmetic has meaning. They include:
- **Discrete values:** counts, usually whole numbers, such as number of visits or number of items.
- **Continuous values:** measurements that can take many possible values within a range, such as time, distance, temperature or weight.

A person's height recorded as 172 centimetres is a measurement. Number of siblings recorded as 3 is a count.

## 3. Measurement scales
Measurement scales help us understand what comparisons and calculations are appropriate.

- **Nominal:** categories with no natural order, such as state, blood group or payment type.
- **Ordinal:** categories with a meaningful order, but gaps between levels are not necessarily equal, such as low, medium and high satisfaction.
- **Interval:** numerical values where differences are meaningful, but zero does not mean that none of the quantity exists. Temperature in Celsius is a familiar example.
- **Ratio:** numerical values with equal units and a meaningful zero, such as distance, duration, age and number of purchases.

The distinction matters. It is meaningful to say 20 kilometres is twice 10 kilometres. It is not meaningful to say 20°C is twice as hot as 10°C.

## 4. Choosing a useful summary
For nominal categories, counts and percentages are often useful. For ordinal categories, counts, percentages and ordered summaries may help. Numerical variables can often be summarised with measures such as the mean, median and spread, provided the measurement and distribution make those summaries sensible.

Do not calculate an average of category labels simply because a spreadsheet stores them as numbers.

## 5. Worked example
A training centre records:
- Course name: categorical, nominal.
- Learner satisfaction: poor, fair, good, excellent; categorical, ordinal.
- Number of lessons completed: numerical, discrete, ratio.
- Time spent studying: numerical, continuous, ratio.
- Temperature in a classroom in Celsius: numerical, continuous, interval.

The correct classification depends on what the variable represents, not how it happens to be stored.

## Common mistakes
- Treating every number in a dataset as a numerical measurement.
- Assuming category codes can be averaged.
- Confusing a count with a continuous measurement.
- Forgetting to define the unit, such as minutes versus hours or naira versus kobo.

## Check your understanding
1. What is the difference between an observation and a variable?
2. Is satisfaction level nominal or ordinal? Why?
3. Why is a course code not necessarily a numerical variable?
4. What makes a ratio scale different from an interval scale?

## Lesson summary
Before analysing data, identify the observation unit and the variables recorded. Categorical and numerical variables require different treatment. Measurement scales help determine which comparisons and calculations are meaningful.
