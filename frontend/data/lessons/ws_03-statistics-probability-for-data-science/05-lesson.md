# Lesson 05 - Understanding Variation: Range, Quartiles and Standard Deviation

**Course:** ws_03 | **ID:** ws_03_l05 | **Level:** Beginner | **Estimated time:** 35 minutes | **Prerequisites:** None

## Learning objectives
You should be able to explain why variation matters, calculate a range and understand quartiles, interquartile range, variance and standard deviation at an introductory level.

## 1. Why the average is not enough
Two groups can have the same average but very different values. Imagine two delivery teams each complete an average of 20 deliveries per day.

Team A records 19, 20, 21, 20 and 20 deliveries. Team B records 5, 15, 20, 25 and 35. Both have a mean of 20, but Team B varies much more. Planning staffing using only the mean would hide that difference.

Variation, also called spread or dispersion, describes how much observations differ from one another.

## 2. Range
The range is the largest value minus the smallest value.

For 5, 8, 10, 12 and 15, the range is 15 − 5 = 10. The range is simple, but it uses only the two extreme values. One unusual observation can make it much larger.

## 3. Quartiles and the interquartile range
Quartiles divide ordered data into four sections. The first quartile (Q1) is the point below which roughly one-quarter of observations fall. The second quartile (Q2) is the median. The third quartile (Q3) is the point below which roughly three-quarters fall.

The interquartile range (IQR) is Q3 − Q1. It describes the spread of the middle half of the observations and is less influenced by extreme values than the full range.

Different software and textbooks may use slightly different methods to calculate quartiles, especially for small datasets. When exact reproducibility matters, state the method used.

## 4. Variance and standard deviation
Variance summarises the average squared distance of values from the mean. Squaring makes distances positive and gives greater weight to larger differences. Because the distances are squared, variance is expressed in squared units.

Standard deviation is the square root of variance. It expresses spread in the same units as the original data, which often makes it easier to interpret.

You do not need to memorise a complex formula at this stage. Understand the idea: a small standard deviation means values tend to be closer to the mean; a large standard deviation means values tend to be more spread out. The size must be interpreted in the context and units of the variable.

For a population, variance uses the population size in its calculation. When estimating variation from a sample, a sample-variance formula uses a degrees-of-freedom adjustment. Statistical software handles these calculations, but you should know which type of data you are describing.

## 5. Choosing a measure of spread
- Range is quick to calculate but sensitive to extremes.
- IQR describes the middle half and is useful when data is skewed or contains extreme values.
- Standard deviation is useful alongside the mean when the distribution is reasonably balanced and the meaning of the mean is appropriate.

## 6. Worked comparison
Suppose Group A has values 8, 9, 10, 11, 12 and Group B has 2, 6, 10, 14, 18. Both have a mean of 10. Group A is more tightly grouped; Group B is more spread out. The averages alone do not show this.

## Common mistakes
- Treating standard deviation as the average distance in a simple unsquared sense.
- Comparing standard deviations without checking the units or scales.
- Assuming every extreme value is an error.
- Reporting a mean without any indication of spread when variation matters.

## Check your understanding
1. What is the range of 7, 9, 12 and 16?
2. What does the IQR describe?
3. Why is standard deviation expressed in the original unit?
4. Why should an unusual observation be investigated before removal?

## Lesson summary
Variation tells us how consistent or spread out observations are. Range, IQR and standard deviation describe spread in different ways. Use a measure that fits the data and interpret it alongside a suitable measure of centre.
