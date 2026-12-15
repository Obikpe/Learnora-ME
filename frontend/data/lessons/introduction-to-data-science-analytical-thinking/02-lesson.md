# Lesson 02 - Data Science, Data Analysis, Machine Learning and Artificial Intelligence

**Course:** ws_01 | **ID:** ws_01_l02 | **Level:** Beginner | **Prerequisites:** None

## Learning objectives
By the end of this lesson, you should be able to explain four related fields, describe how they overlap, recognise tasks that need straightforward analysis, and explain why complexity is not automatically better.

## 1. Why the terms are confusing

People sometimes use data science, data analysis, artificial intelligence and machine learning as if they mean the same thing. They are related, but describe different ideas.

- Data analysis focuses on examining data to answer questions.
- Data science is a broader, interdisciplinary approach to investigating problems with data.
- Artificial intelligence (AI) concerns computer systems designed to perform tasks commonly associated with human intelligence.
- Machine learning (ML) is a family of methods through which a computer system learns patterns from examples or data.

The boundaries are not identical in every organisation or academic discipline. These explanations provide a practical foundation, not a claim that every professional uses the terms in exactly the same way.

## 2. Data analysis

**Data analysis is the process of inspecting, cleaning, transforming and examining data to answer a question or support understanding.**

Suppose a shop owner asks, “How much did we sell last month, and which products contributed most?” You might obtain the sales records, check dates and amounts, calculate total sales, group results by product, compare with an earlier month and explain the findings.

This is data analysis. It may use a spreadsheet, SQL, a statistical package or a visualisation tool. Analysis can be descriptive (what happened), diagnostic (what may explain it), or more advanced depending on the question.

A chart is not the analysis by itself. The analyst must check the data, choose an appropriate comparison and explain what the chart does and does not show.

## 3. Data science

Data science includes data analysis but can extend beyond it. It combines subject knowledge, analytical methods, statistics and computing to investigate a problem. Depending on the project, it may describe what happened, investigate explanations, forecast future values, test interventions, build predictive models or design a repeatable data product.

For example, a delivery company may analyse historical delivery times, investigate which factors are associated with delays and, if there is a genuine need and enough suitable data, develop a model to estimate delivery times for new orders. The model is one possible part of the wider work, not the definition of the entire discipline.

## 4. Artificial intelligence

**Artificial intelligence is a broad area of computing concerned with creating systems that perform tasks often associated with human capabilities**, such as understanding language, recognising images, interpreting speech, planning or generating content.

AI systems are not all built in the same way. Some use hand-written rules, search or optimisation. Others use machine learning. Generative AI systems can produce text, images, audio or code based on patterns learned during training.

A system does not become AI simply because it is automated. A spreadsheet formula that adds two numbers is automation, but it is not normally described as artificial intelligence.

## 5. Machine learning

**Machine learning is a set of methods that allow a computer system to learn patterns from data and use those patterns to make predictions, classifications, recommendations or other outputs.**

Consider historical house-rental records containing location, number of rooms, property condition and rent. A machine-learning method can use examples to estimate rent for a property it has not seen before.

A machine-learning model does not understand the world as a person does. Its output depends on the examples, variables, assumptions and training process. It can make errors, reproduce bias or perform poorly when conditions change.

A model should be evaluated on data that was not used to train it. The evaluation method must match the intended use. A high score on one test does not guarantee that the model will work safely or effectively in practice.

## 6. How the fields relate

There is no single nesting diagram that captures every relationship:
- AI is a broad field.
- Machine learning is one major approach within AI.
- Data science overlaps with data analysis, statistics, computing, domain knowledge and machine learning.
- Data analysis is a core activity in many data science projects, but it also exists independently.

A data scientist may use machine learning, but does not have to use it in every project. A data analyst may use statistical methods without building a predictive model. An AI product may require machine learning, data analysis, engineering, design and evaluation.

## 7. Choosing the right approach

| Task | Sensible starting point | Reason |
|---|---|---|
| What were sales by branch last month? | Data analysis | Summarise recorded transactions. |
| Why did sales change? | Analysis and investigation | Compare relevant factors and test explanations. |
| What might next month's demand be? | Forecasting | Begin with a simple baseline; assess whether advanced methods improve it. |
| Which incoming messages discuss delivery complaints? | Rules, text analysis or ML | Depends on volume, language and acceptable error. |
| Can a system answer questions in natural language? | An AI application | It may use a language model, retrieval, rules and other components. |

Start with the simplest method that answers the question adequately. If a grouped table and chart are enough, a machine-learning model may add cost and complexity without improving the decision.

## 8. Worked example: estimating delivery delays

A logistics business says, “We want AI to solve late deliveries.” This is not yet a well-defined problem.

Ask what counts as late, which deliveries are affected, whether the problem is concentrated in certain routes or times, and whether reliable order, dispatch and delivery timestamps exist.

A first analysis might compare the percentage of late deliveries by route and day of week. If the business later needs an estimate of delivery time for each new order, forecasting or machine learning may be worth testing. A simple average or route-based estimate should be the baseline. A more complex model is useful only if it performs better in a meaningful way and can be maintained.

Even an accurate estimate does not fix traffic, vehicle breakdowns or poor dispatch processes. The organisation must decide how to use the estimate and measure whether the action helps.

## 9. Common misunderstandings
- “Every data scientist builds AI.” No. Many projects use analysis and statistics without AI.
- “A dashboard is machine learning.” No. A dashboard usually presents information; it may display model predictions, but is not itself necessarily ML.
- “A rule is always AI.” A simple rule-based process is automation. Some AI systems use rules, but not every rule-based process is AI.
- “Machine learning discovers truth.” It learns patterns from data; those patterns may be misleading or fail outside the training context.
- “More complex means more accurate.” Complexity does not guarantee better performance or better decisions.

## 10. Check your understanding
1. A manager asks for total monthly sales by branch. Which approach would you start with and why?
2. Explain the difference between AI and machine learning.
3. Can a data science project be completed without machine learning? Give an example.
4. Why should a predictive model be compared with a simple baseline?
5. A company asks for AI but cannot explain the problem. What questions would you ask first?

**Practice activity:** Write down three tasks: one that needs data analysis, one that might benefit from machine learning, and one that could involve AI. Explain what evidence would help you choose the method.

## Lesson summary
Data analysis examines data to answer questions. Data science is a broader problem-solving discipline drawing on analysis, statistics, computing and subject knowledge. AI is a broad field of intelligent computer systems, and machine learning is one approach within AI. These fields overlap but are not interchangeable. Define the problem before choosing a method.