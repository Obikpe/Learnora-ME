# Lesson 16 - Introduction to Simple Linear Regression

**Course:** ws_03 | **ID:** ws_03_l16 | **Level:** Beginner | **Estimated time:** 35 minutes | **Prerequisites:** Lessons 01-15

## Learning objectives
You should be able to explain the purpose of simple linear regression, identify predictor and outcome variables, interpret a basic regression line and recognise its limitations.

## 1. From relationship to a simple model
Correlation describes the strength and direction of a linear association. Regression goes a step further by describing how an outcome variable is expected to change in relation to one or more predictor variables.

Simple linear regression uses one predictor and one numerical outcome. For example, a researcher may investigate how distance relates to delivery time. The predictor is often labelled x, and the outcome y. These labels describe roles in the model; they do not automatically prove that x causes y.

## 2. The regression line
A simple linear regression model is often written y = a + bx. Here, a is the intercept, the model's predicted value of y when x equals zero. b is the slope, the expected change in predicted y for a one-unit increase in x.

Suppose a model estimates delivery time as 18 + 4 × distance, where distance is measured in kilometres and time in minutes. For a 5-kilometre journey, predicted time is 18 + (4 × 5) = 38 minutes.

The slope means that the model predicts an increase of four minutes for each additional kilometre within the context of the fitted data. It does not guarantee every delivery takes exactly that amount of time.

## 3. Predictions and residuals
A prediction is the value produced by the model. A residual is the observed value minus the predicted value. If the model predicts 38 minutes and the actual delivery takes 42 minutes, the residual is 42 − 38 = 4 minutes. A positive residual means the observed value is above the prediction; a negative residual is below.

Residuals help us see where the model performs poorly. A good model should not show a systematic pattern in its residuals.

## 4. Fit and R-squared
R-squared is one measure used to describe how much of the variation in the outcome is accounted for by the fitted linear model in the data being analysed. An R-squared of 0.70 is sometimes described as 70% of the observed variation being explained by the model. It does not mean the model is 70% accurate, and it does not prove that the predictor causes the outcome.

## 5. Limits of simple regression
Regression can be misleading when the relationship is not approximately linear, important variables are omitted, data contains influential outliers, the model is used far outside the range of observed x values, or the relationship changes across groups or time. Predictions outside the range of the data are extrapolations and can be especially unreliable.

## 6. Practical interpretation
Always identify the units, population, time period and range of the data. Explain what the slope means in context, inspect residuals and avoid causal language unless the study design supports it.

## Check your understanding
1. What is the predictor variable?
2. In y = 18 + 4x, what does the slope 4 mean?
3. What is a residual?
4. Does R-squared measure the percentage of predictions that are correct?
5. Why can extrapolation be risky?

## Lesson summary
Simple linear regression describes a straight-line relationship between one predictor and one numerical outcome. It can support basic prediction and interpretation, but its assumptions, residuals, context and limitations must be examined.
