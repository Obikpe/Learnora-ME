# Lesson 01 - What Is Data Science? A Beginner's Introduction

**Course:** ws_01 | **ID:** ws_01_l01 | **Level:** Beginner | **Prerequisites:** None

## Learning objectives
By the end of this lesson, you should be able to define data and data science, explain the main capabilities involved, and give an example of how data can support an investigation or decision.

## 1. What is data?

You encounter data every day. A receipt records what someone bought, how much they paid and when the purchase happened. A school register records attendance. A hospital appointment book records appointment dates. A phone stores contacts, photographs, messages and call records.

**Data is a recorded representation of facts, observations, measurements or events.** It may consist of numbers, words, dates, images, audio, video or other forms. A single record rarely tells the whole story; patterns and context often become clearer when related records are examined together.

Imagine a shop owner records three sales:

| Date | Item | Quantity | Amount |
|---|---|---:|---:|
| Monday | Rice | 2 | ₦8,000 |
| Tuesday | Rice | 1 | ₦4,000 |
| Wednesday | Rice | 4 | ₦16,000 |

Each row records a sale. Together, the rows can help answer questions such as how much rice was sold or which day had the highest recorded sales. But the amount ₦16,000 is not meaningful until we know whether it represents revenue, cost or profit, and what period it covers.

A collection of related records is called a **dataset**. A **field** is a named piece of information, such as date or quantity. A **value** is the information recorded in a field, such as 2 in the quantity column.

## 2. What is data science?

**Data science is an interdisciplinary way of using data, analytical reasoning and computing to investigate questions, develop understanding and support decisions or useful actions.**

Interdisciplinary means drawing on more than one area of knowledge. Data science may involve:
- Understanding the subject being studied, such as retail, agriculture, education, health or transport.
- Collecting, organising and checking data.
- Using mathematics and statistics to describe patterns and reason under uncertainty.
- Using computing to process data and make work repeatable.
- Communicating findings, limitations and possible actions.

Data science is not limited to business. Researchers use it to study climate, disease, language, astronomy and many other subjects. A project may improve a decision, create scientific knowledge, test an explanation or reveal that an assumption is wrong. Not every project must produce financial savings.

Imagine a farmer wants to understand why harvest quantities vary. The farmer may record rainfall, planting dates, seed varieties, soil conditions and harvest weights. These records can be compared to investigate patterns. A statistician may help quantify uncertainty; a programmer may help process many records. The findings may guide another experiment or a future farming decision. No machine-learning model is automatically required.

## 3. Three capabilities that work together

### Subject or domain knowledge
A **domain** is the area in which a problem exists. Retail, banking, medicine, education and agriculture are examples. Domain knowledge helps you understand what the data represents and which questions make sense.

A person analysing hospital waiting times should understand what counts as arrival, triage, consultation and discharge. If those events are confused, the calculation may be wrong even when the spreadsheet formula is correct. You do not need to be an expert in every industry, but you should ask questions and work with people who understand the subject.

### Analytical reasoning, mathematics and statistics
Analysis means examining information carefully. Mathematics helps represent quantities and relationships. Statistics helps describe data, compare groups, estimate quantities and reason when observations are incomplete or affected by chance.

Suppose a shop sells more umbrellas during one week. That does not prove rainfall caused the increase. The shop may also have run a promotion, received new stock or had more customers. Statistical thinking encourages us to consider alternative explanations and examine the evidence.

You do not need advanced mathematics to begin this course. We will introduce concepts gradually.

### Computing and implementation
Computing allows us to store, retrieve, transform and analyse data. A small table may be handled with a calculator or spreadsheet. A larger collection may require a database or programming language.

Excel, SQL, Python and Power BI are examples of tools used in data work. Knowing a tool is useful, but choosing the right question and interpreting the result are equally important. The three capabilities reinforce one another; one person does not need to master all of them equally. Real projects often involve teams.

## 4. What data science is not

- It is not only coding. A program can run perfectly and still answer the wrong question.
- It is not only statistics. Data work also involves context, data management, computing and communication.
- It is not the same as machine learning. Many useful projects use summaries, comparisons, visualisations or experiments without a predictive model.
- It is not automatic truth. Data can be incomplete, inaccurate, outdated, biased or unrepresentative.
- It does not guarantee impact. A finding is useful when it is relevant, understood and used appropriately. Sometimes the correct conclusion is that no change is justified.

## 5. A simple investigation from beginning to end

Imagine a supermarket owner believes one branch is selling less than another.

1. **Define the question:** Are the branches actually different in sales, and over what period?
2. **Find the data:** Obtain comparable sales records, dates, branch names and product information.
3. **Check the records:** Confirm that dates, currencies, refunds and missing records are treated consistently.
4. **Analyse:** Calculate sales by branch and compare equivalent periods. Consider branch size, opening days and product availability.
5. **Interpret:** Explain what the comparison shows and what it cannot establish. Lower sales do not automatically mean poor staff performance.
6. **Communicate:** Present the result in clear language and explain possible next steps.
7. **Review:** If the owner changes stock allocation or opening hours, measure what happens afterwards.

A spreadsheet may be enough. A complex model is justified only if the question and evidence require one.

## 6. Key terms
- **Observation:** A recorded measurement or event, such as one sale.
- **Dataset:** A collection of related records.
- **Analysis:** Examining data to answer a question.
- **Model:** A simplified representation of a process or relationship. It may be a formula, statistical method or computer-based method.
- **Evidence:** Information that supports or challenges a claim.
- **Impact:** A meaningful consequence, such as improved understanding, reduced waste or a better decision.

## 7. Check your understanding
1. A shop records each sale in a notebook. Is that data? Explain.
2. Why might a correct calculation still lead to a wrong conclusion?
3. Does every data science project require Python or machine learning? Why?
4. Name one question data could help a school, farm, shop or transport business investigate.

**Practice activity:** Choose an organisation or activity you know. Write one decision it makes, what information might help with that decision, and one limitation of that information. Do not collect private information or assume data is available without permission.

## Lesson summary
Data is a recorded representation of facts, observations or events. Data science combines subject understanding, analytical reasoning and computing to investigate questions and create knowledge or support useful action. It is broader than coding or machine learning, and it requires careful interpretation because data does not speak for itself.

**Looking ahead:** The next lesson distinguishes data science from data analysis, machine learning and artificial intelligence.