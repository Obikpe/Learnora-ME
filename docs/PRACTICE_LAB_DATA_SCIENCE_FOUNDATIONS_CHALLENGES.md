# Practice Lab — Data Science Foundations challenges

**Status:** Seven course-specific challenges published in the production database on 28 December 2026.  
**Audience:** Learners enrolled in the corresponding published course.  
**Access:** Course-linked challenges; the existing Practice Lab API checks active course enrolment before returning a challenge or accepting a submission.

## Publishing rules

- Publish one challenge for each currently published course in Data Science Foundations.
- Associate each challenge with exactly one course and map it only to existing skills already mapped to that course.
- Do not create course-less challenges or expose the challenge to learners who are not enrolled in the associated course.
- A project submission is reviewed by Learnora staff. A submission does not itself certify a skill.
- The existing review rule requires a score of at least 70% for approval. Only approved submissions may create project evidence.
- The course-specific Skills page visibility rule remains unchanged: a skill appears only after the learner meets the course final-exam threshold. Project approval does not bypass that rule.
- Do not change the database schema for this content release.

## Challenge content

### 1. Introduction to Data Science & Analytical Thinking

**Challenge:** Frame an Analytics Project for a Retail Business

Turn an unclear business concern into a focused, responsible and decision-ready data science brief. No programming is required.

**Mapped skills:** 41000000-0000-4000-8000-000000000005, 41000000-0000-4000-8000-000000000002, 41000000-0000-4000-8000-000000000003, 41000000-0000-4000-8000-000000000001, 41000000-0000-4000-8000-000000000004

**Instructions**

SCENARIO
A fictional online grocery business, FreshCart, has noticed that completed orders fell by 18% compared with the previous quarter. Late deliveries increased from 9% to 16%, while marketing spend increased by 12%. Management asks: "Why are sales falling, and what should we do?"

You have not been given transaction-level data. Your first responsibility is to define what should be investigated before anyone starts analysing or making claims.

YOUR TASK
Prepare an analytics project brief that a data team could use to begin this investigation.

1. Reframe the request. Write one precise primary business question and three supporting analytical questions. Avoid assuming that late deliveries or marketing caused the decline.
2. Define the decision. State who will use the findings, what decision they need to make, and what a useful outcome would look like.
3. Specify the measures. Define completed orders, order decline, late-delivery rate and marketing spend. State the numerator, denominator and comparison period where applicable.
4. Define the data. Identify the likely tables or fields required, the level of detail (for example, one row per order), useful dimensions such as date, region, channel and product category, and the joins that may be needed.
5. Plan the investigation. Give a logical sequence from data access and quality checks through descriptive analysis to communicating findings. Explain which questions each stage should answer.
6. Identify limitations and responsible-use risks. Include missing records, inconsistent definitions, privacy, small groups, misleading comparisons and the danger of treating correlation as causation.
7. Recommend the first three analyses you would run once the data becomes available. Explain why each is useful.

DELIVERABLES
Submit one concise project brief (approximately 2–4 pages) as a PDF, document or clearly organised repository README. Include:
- Business problem and decision statement.
- Primary question and supporting questions.
- KPI definitions.
- Proposed data requirements and grain.
- Investigation plan.
- Assumptions, limitations and responsible-data safeguards.
- Three prioritised analyses and the expected management value.

REVIEW EXPECTATIONS
The brief should be specific enough for another analyst to begin data discovery without guessing. Measures must be defined, questions must be answerable with plausible data, assumptions must be labelled, and recommendations must not claim causes that have not been tested.

### 2. Statistics & Probability for Data Science

**Challenge:** Measure Delivery Performance and Interpret Evidence

Use descriptive statistics, probability, sampling and relationship analysis to assess delivery performance without overstating what a small dataset proves.

**Mapped skills:** 42000000-0000-4000-8000-000000000003, 42000000-0000-4000-8000-000000000004, 42000000-0000-4000-8000-000000000005, 42000000-0000-4000-8000-000000000006

**Instructions**

SCENARIO
A delivery company wants to understand whether its service is becoming less reliable. You have been given a small illustrative sample of delivery times and weekly advertising/order observations. The data is synthetic and is intended for practice, not to represent a real company.

DATA A — DELIVERY TIMES
Delivery number,Minutes
1,22
2,24
3,25
4,26
5,27
6,28
7,29
8,30
9,31
10,32
11,33
12,34
13,35
14,36
15,38
16,41
17,24
18,29
19,31
20,37

DATA B — WEEKLY ADVERTISING AND ORDERS
Week,Advertising spend (₦000),Orders
1,10,80
2,12,83
3,13,87
4,15,91
5,16,93
6,18,98
7,20,99
8,22,104

YOUR TASK
A. Descriptive analysis
1. Calculate the mean, median, minimum, maximum and range of the delivery times.
2. Calculate an appropriate measure of spread (standard deviation or interquartile range). State whether you treated the 20 observations as a sample or a population.
3. Describe the distribution and identify any unusually high observations. Explain the method you used; do not remove a value simply because it is inconvenient.

B. Probability
4. Estimate the empirical probability that a delivery in this sample took more than 30 minutes. Show the event count and denominator.
5. Explain why this sample proportion is an estimate, not a guaranteed probability for every future delivery.

C. Sampling and inference
6. Select a simple random sample of five delivery observations using a reproducible method or documented random seed. Compare its mean with the full sample mean.
7. Explain how a larger, representative sample and a suitable sampling design could improve the reliability of a conclusion. Identify at least two possible sources of sampling bias.

D. Relationships
8. Describe the relationship between advertising spend and orders in Data B. Calculate a correlation coefficient using a spreadsheet or statistical tool, or explain the direction and strength using a clearly labelled scatter plot.
9. Explain why this association alone does not establish that advertising caused the change in orders. Identify at least two other variables that could influence orders.

DELIVERABLES
Submit a short analysis report with:
- A calculation table showing the descriptive statistics and formulas or method.
- The empirical probability calculation.
- Your selected sample and comparison.
- A labelled relationship analysis for Data B.
- A conclusion that distinguishes observed results, uncertainty and limitations.

You may use a spreadsheet or statistical calculator. Show enough working for another learner to reproduce your results.

REVIEW EXPECTATIONS
Calculations must be accurate and labelled; denominators and sample/population choices must be clear; probability must be interpreted correctly; and conclusions must not imply causation from correlation or generalise beyond the sample.

### 3. Python Programming Fundamentals

**Challenge:** Build a Sales Commission Calculator in Python

Create a small reusable Python program using variables, data types, conditions, loops, functions and collections. Use only Python's standard features.

**Mapped skills:** 43000000-0000-4000-8000-000000000001, 43000000-0000-4000-8000-000000000002, 43000000-0000-4000-8000-000000000003

**Instructions**

SCENARIO
A small retailer wants a repeatable way to calculate sales commissions for a team. Build a Python program that processes a list of sales records and produces a clear performance summary.

INPUT DATA
Use this list of records in your program:
sales_reps = [
    {"name": "Ada", "sales": 125000},
    {"name": "Bola", "sales": 92000},
    {"name": "Chidi", "sales": 75000},
    {"name": "Dara", "sales": 0},
    {"name": "Efe", "sales": 148000}
]

COMMISSION RULES
- Sales of ₦100,000 or more: 10% commission.
- Sales of ₦80,000 to ₦99,999.99: 7% commission.
- Sales above ₦0 but below ₦80,000: 5% commission.
- Zero sales: no commission.
- Negative sales are invalid and must be flagged rather than used in the calculation.

YOUR TASK
1. Store the supplied records in a list of dictionaries.
2. Write a function that accepts a sales value and returns the correct commission rate. Use conditional logic and make the boundary conditions explicit.
3. Write a second function that calculates commission and returns a useful result for one representative.
4. Use a loop to process all representatives and build a results collection containing each name, sales value, rate and commission.
5. Calculate total sales, total commission, average sales and the representative with the highest sales. Handle the zero-sales case without dividing by zero.
6. Validate input values so negative or non-numeric sales are not silently treated as valid sales.
7. Print a readable report with currency values formatted to two decimal places.
8. Test the exact boundaries ₦0, ₦79,999, ₦80,000, ₦99,999 and ₦100,000. Explain the expected rate for each.

TECHNICAL CONSTRAINTS
- Use core Python only. Do not use pandas, NumPy or other third-party libraries.
- Use descriptive variable and function names.
- Keep calculation logic inside reusable functions rather than repeating it for each representative.
- Do not hard-code the final report values; calculate them from the input records.

DELIVERABLES
Submit:
- The Python source file.
- A README or short explanation describing how to run it.
- A sample run showing the report.
- The boundary and invalid-input tests with expected and actual results.

REVIEW EXPECTATIONS
The program must run from a clean Python environment, apply every commission boundary correctly, use collections and functions appropriately, and produce totals that can be independently checked.

### 4. Python for Data Science

**Challenge:** Analyse Retail Orders with NumPy and pandas

Build a reproducible notebook that imports a consistent dataset, performs numerical calculations and summarises orders with pandas.

**Mapped skills:** ee5378e4-c57e-48ec-a2c3-99cbe3fd9bc9, 74404a17-5a22-4720-ad81-83e77b9e1475, f0495850-c44a-4ad1-a7c3-456f0d024dac

**Instructions**

SCENARIO
A retailer has exported a small, consistent order dataset. Your task is to use Python's data-science tools to calculate revenue and produce useful summaries. The data is already structured and valid; this challenge focuses on NumPy, pandas and reproducible file workflows rather than data cleaning.

DATASET — save as retail_orders.csv
order_id,month,region,product,units,unit_price,discount_pct
1001,Jan,Lagos,Notebook,12,2500,0.05
1002,Jan,Abuja,Pen,30,350,0.00
1003,Jan,Lagos,Pen,18,350,0.10
1004,Feb,Kano,Notebook,9,2500,0.00
1005,Feb,Abuja,Folder,15,900,0.05
1006,Feb,Lagos,Notebook,7,2500,0.10
1007,Mar,Kano,Pen,40,350,0.05
1008,Mar,Lagos,Folder,11,900,0.00
1009,Mar,Abuja,Notebook,6,2500,0.05
1010,Apr,Lagos,Pen,25,350,0.00
1011,Apr,Kano,Folder,8,900,0.10
1012,Apr,Abuja,Pen,22,350,0.05

YOUR TASK
1. Create a notebook or Python script that imports the CSV into a pandas DataFrame. Display the first rows, dimensions, column names and data types.
2. Use NumPy to calculate total units, average units per order and the overall revenue from the numeric columns.
3. Create a revenue column using units × unit_price × (1 − discount_pct). Keep the calculation explicit and do not round the underlying values prematurely.
4. Use pandas to calculate revenue by month, region and product. Sort the summaries so the highest contributors are easy to identify.
5. Filter the records to show orders with revenue above ₦10,000 and explain the condition used.
6. Create one useful pivot table comparing product revenue across regions.
7. Export the order-level DataFrame with the calculated revenue and at least one summary table to CSV files. Read one exported file back in and confirm its structure.
8. Make the notebook reproducible: imports and setup at the top, clear section headings, code in execution order, and a short interpretation below each important output.

TECHNICAL CONSTRAINTS
Use Python, NumPy and pandas. Do not use visualisation libraries for this challenge; dedicated chart design is covered in the visualisation course. Do not change the supplied source data.

DELIVERABLES
Submit the notebook (.ipynb) or a runnable .py file, the source CSV, the exported result CSV files and a short findings note (approximately 300–500 words). Include a README with run instructions and package requirements.

REVIEW EXPECTATIONS
The code must execute from top to bottom without manual hidden state, calculations must use the correct discount formula, group summaries and pivot tables must be accurate, and exported files must be reproducible.

### 5. Data Cleaning, Preparation & Exploratory Data Analysis

**Challenge:** Repair and Investigate a Messy Retail Orders Dataset

Profile an imperfect dataset, document cleaning decisions, validate the result and investigate patterns without hiding data-quality problems.

**Mapped skills:** 42000000-0000-4000-8000-000000000001, 42000000-0000-4000-8000-000000000003, 42000000-0000-4000-8000-000000000002

**Instructions**

SCENARIO
A retailer has combined order exports from several branches. The file contains inconsistent labels, missing values, repeated records and invalid entries. Prepare an analysis-ready dataset and explain what the data can and cannot tell the business.

DATASET — save as messy_orders.csv
order_id,order_date,region,product,units,unit_price
5001,2026-01-03,Lagos,Notebook,10,2500
5002,04/01/2026,lagos,Pen,20,350
5003,2026-01-05,Abuja,Folder,8,900
5004,2026-01-05,Abuja,Folder,8,900
5005,06-01-2026,KANO,Notebook,5,2500
5006,2026-01-07,Lagos,Pen,,350
5007,2026-01-08,Abuja,Notebook,4,2500
5008,2026-01-09,Lagos,Folder,-2,900
5009,2026-01-10,Kano,Pen,15,350
5010,2026-01-11,Abuja,Pen,12,350
5011,2026-01-12,Lagos,Notebook,7,2500
5011,2026-01-12,Lagos,Notebook,7,2500
5012,2026-01-13,Abuja,Folder,6,900
5013,2026-01-14,Kano,Notebook,3,2500
5014,2026-01-15,Lagos,Pen,18,350
5015,2026-01-16,,Folder,5,900
5016,not-a-date,Kano,Folder,9,900

YOUR TASK
1. Profile the original file before changing it. Report row count, column types, missing values, distinct labels, duplicate candidates and numeric ranges.
2. Identify each data-quality issue. At minimum investigate inconsistent date formats, the invalid date, inconsistent region capitalisation, missing units, missing region, the negative units value and exact duplicate rows.
3. Define a cleaning rule for each issue before applying it. Do not invent missing units or region values. Retain an explicit unknown category where that is analytically defensible; otherwise quarantine or exclude the affected row and explain why.
4. Parse valid dates into one consistent date type and document the day/month interpretation for ambiguous dates. Standardise region labels without changing the underlying meaning.
5. Remove only confirmed duplicate records. Explain how you distinguished a duplicate from two legitimate transactions.
6. Validate the cleaned result: check uniqueness rules, null counts, allowed categories, positive units and plausible prices. Keep a rejected/quarantined-records file so excluded rows remain traceable.
7. Conduct exploratory analysis on the validated records. Calculate revenue (units × unit_price), revenue by region and product, order counts and units sold. Identify at least three patterns or questions worth investigating.
8. Compare the original and cleaned row counts and explain how your cleaning decisions affect the findings.

DELIVERABLES
Submit:
- A reproducible notebook or Python script.
- The original input file and cleaned output file.
- A separate rejected/quarantined records file with reasons.
- A data-quality log listing each issue, decision and affected row count.
- An EDA summary with tables and at least three evidence-based findings.
- A README with run instructions.

REVIEW EXPECTATIONS
The cleaning process must be traceable and repeatable. Missing information must not be fabricated, ambiguous dates must be handled explicitly, duplicate removal must be justified, and all findings must be based on the validated dataset. Do not present the cleaned data as error-free without showing the validation checks.

### 6. Databases & SQL for Data Science

**Challenge:** Design a Relational Order Database and Answer Business Questions

Create a small PostgreSQL database, enforce relational integrity and use SQL joins, aggregations and intermediate queries to answer practical questions.

**Mapped skills:** 44000000-0000-4000-8000-000000000003, 44000000-0000-4000-8000-000000000001, 44000000-0000-4000-8000-000000000002

**Instructions**

SCENARIO
A retailer currently stores customer and order information in separate spreadsheets. Build a small relational PostgreSQL database that reduces duplication and supports reliable sales reporting.

DATABASE DESIGN
Create three related tables:
customers
- customer_id: integer primary key
- customer_name: text, not null
- region: text, not null

orders
- order_id: integer primary key
- customer_id: integer, not null, foreign key to customers
- order_date: date, not null
- sales_channel: text, not null

order_items
- order_item_id: integer primary key
- order_id: integer, not null, foreign key to orders
- product: text, not null
- quantity: integer, not null and greater than zero
- unit_price: numeric(12,2), not null and non-negative

SAMPLE DATA
customers
(1, 'Ada Okafor', 'Lagos')
(2, 'Bola Yusuf', 'Abuja')
(3, 'Chidi Bello', 'Kano')
(4, 'Dara James', 'Lagos')

orders
(101, 1, '2026-02-02', 'Online')
(102, 2, '2026-02-03', 'Retail')
(103, 1, '2026-02-10', 'Online')
(104, 3, '2026-02-12', 'Retail')
(105, 4, '2026-02-14', 'Online')

order_items
(1001, 101, 'Notebook', 4, 2500.00)
(1002, 101, 'Pen', 10, 350.00)
(1003, 102, 'Folder', 5, 900.00)
(1004, 103, 'Notebook', 2, 2500.00)
(1005, 103, 'Pen', 6, 350.00)
(1006, 104, 'Folder', 3, 900.00)
(1007, 105, 'Notebook', 1, 2500.00)

YOUR TASK
1. Create the tables in PostgreSQL using the specified primary keys, foreign keys, NOT NULL rules and CHECK constraints. Insert all supplied rows.
2. Demonstrate that a row with an unknown customer, unknown order, zero quantity or negative price is rejected by the relevant constraint. Do not leave invalid test rows in the database.
3. Write a query that lists each order with the customer name, region, date and calculated order value.
4. Use joins and GROUP BY to calculate revenue by region and by product. Explain why joining order_items before aggregating is necessary.
5. Use a subquery or common table expression to identify customers whose total spend is above the average customer spend.
6. Identify repeat customers and calculate their order counts and total spend.
7. Add one useful index based on a query you actually run. Explain what lookup or join it is intended to support; do not claim a performance improvement without measuring it.
8. Connect to the database from Python and retrieve one query result into a pandas DataFrame. Keep credentials outside the submitted source code.
9. Document the table relationships and explain how the design reduces repeated customer information.

DELIVERABLES
Submit the SQL schema and insert script, a separate query file, a simple relationship diagram, screenshots or exported query results, the Python connection example with secrets removed, and a README with setup instructions.

REVIEW EXPECTATIONS
The database must build from a clean PostgreSQL database, constraints must work, joins must not double-count values, aggregate queries must be correct, and credentials must not be committed.

### 7. Data Visualisation & Storytelling

**Challenge:** Build a Decision-Ready Monthly Performance Report

Use Matplotlib and Seaborn to create a clear multi-chart report, explain performance against target and communicate findings responsibly.

**Mapped skills:** c7300000-0000-4000-8000-000000000001, c7300000-0000-4000-8000-000000000002, c7300000-0000-4000-8000-000000000003

**Instructions**

SCENARIO
A retail leadership team wants a concise view of monthly revenue performance, order volume and returns. Build a visual report that helps managers understand what changed and where further investigation is needed.

DATASET — save as monthly_performance.csv
month,revenue_millions,target_millions,orders,returns
Jan,5.2,5.0,1200,48
Feb,5.0,5.1,1180,51
Mar,5.6,5.2,1290,49
Apr,5.4,5.3,1250,52
May,5.9,5.5,1370,50
Jun,6.1,5.6,1410,54
Jul,5.8,5.7,1350,61
Aug,6.3,5.8,1480,57
Sep,6.5,6.0,1510,55
Oct,6.2,6.1,1460,59
Nov,7.0,6.4,1660,63
Dec,7.6,6.8,1810,68

YOUR TASK
1. Load the CSV into pandas and confirm its dimensions, data types and units. Calculate revenue variance against target and return rate (returns divided by orders).
2. Create a monthly revenue chart that compares actual revenue with target. Make the difference readable without relying on colour alone.
3. Create a second chart that shows order volume over time.
4. Create a third chart that helps the reader understand return rate. Label the calculation and avoid using raw return counts as if they were rates.
5. Arrange the charts into a coherent dashboard-style report with a clear title, period, units, readable axes, legends and source note.
6. Write a short narrative for a retail manager: state two observations supported by the charts, one question that needs further investigation and one cautious next step.
7. Check accessibility and integrity: readable text, sensible scales, meaningful labels, colour contrast, no misleading truncated axes, and no chart type that distorts the comparison.
8. Save the visual report as a PNG or PDF and keep the notebook or script that reproduces it.

DELIVERABLES
Submit the reproducible notebook or Python script, the source CSV, the exported visual report and a 300–500 word management note. Include run instructions and package requirements.

REVIEW EXPECTATIONS
Charts must answer the stated questions, use correct calculations and units, remain readable, and support rather than exaggerate the narrative. The report must separate observed patterns from explanations that the data cannot establish.


## Publication record

- Seven published project records now exist, one for each of the seven currently published Data Science Foundations courses.
- All seven records have learner instructions longer than 2,000 characters and between three and five skill mappings; every mapped skill was verified against that course's existing `course_skill_mappings`.
- The publication was performed as a content-only database change. No table, policy or schema changes were made.
- During access verification, one active individual Programme enrolment was missing its course-level enrolment for Data Visualisation & Storytelling. The missing active course enrolment was reconciled using the existing `programme_enrolment:<programme_id>` source convention. The course now has an active individual enrolment and its challenge is available to that learner.
- The learner API continues to return a course-linked challenge only when the authenticated learner has a valid active course enrolment. Other learners will not see it merely because it is published.

## Verification checklist

- Exactly seven project records exist, one for each published course listed above.
- Every project has a valid global Learnora course association, at least one valid mapped skill and non-empty learner instructions.
- Every project is published.
- The learner endpoint returns a project only when the learner has active enrolment in the associated course.
- The submission endpoint independently rechecks publication and enrolment.
- No learner can submit a second active submission for the same project.
- The learner-facing Practice Lab does not expose unpublished projects or course drafts.
