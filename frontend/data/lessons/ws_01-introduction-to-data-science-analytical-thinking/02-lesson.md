# Lesson 02 - Data Science vs Data Analysis vs Machine Learning vs AI

**Course:** ws_01 | **ID:** ws_01_l02 | **Duration:** 14 min | **Level:** Beginner

## Learning Objectives
- Explain how Data Analysis, Data Science, ML and AI relate.
- Explain when you need analysis vs when you need ML.
- Stop using AI as buzzword for everything.

---

## 1. How the Fields Relate

AI is a broad field concerned with systems that perform tasks associated with human intelligence. Machine learning (ML) is one approach within AI: systems learn patterns from data rather than relying only on hand-written rules.

Data science is an interdisciplinary practice that combines domain knowledge, data analysis, statistics, computing and, where useful, machine learning. It is not a smaller circle inside AI or ML. Data analysis is a closely related practice and an important part of many data science workflows.

```text
Artificial Intelligence
└── Machine Learning (one approach within AI)

Data Science overlaps with:
- Data analysis and statistics
- Computing and data engineering
- Domain knowledge
- Machine learning, when the problem calls for it
```

The relationship is better understood as overlapping disciplines rather than nested boxes. AI contains ML as one approach; data science draws on ML where appropriate, alongside statistics, analysis, computing and domain expertise.


- **Data Analysis:** What happened? Why? Descriptive + diagnostic. Tools: Excel, SQL, Power BI. Example: Why did sales drop in Surulere last month?
- **Data Science:** A problem-solving discipline that uses data, analytical methods and computing to answer questions and support decisions. It may be descriptive, diagnostic, predictive or prescriptive; it does not always require machine learning.
- **Machine Learning:** A set of algorithms that learn patterns from data to predict. Example: Fraud detection model learns from past fraud labels.
- **AI:** Any technique that mimics human intelligence. ML is one way to build AI, but rule-based systems are also AI (e.g., if amount > 1M and new device then block).

## 2. When to Use What?

| Problem | You Need | Why |
|---|---|---|
| Sales dropped, find why | Data Analysis | Past data, no prediction needed |
| Predict delivery time | Data Science + ML | Need model + deployment |
| Chatbot that answers in Pidgin | AI (NLP + ML + rules) | Mimic human conversation |
| Monthly report for MD | Data Analysis | No ML, just clarity |

If you can solve it with a SQL query and a bar chart, do not build an ML model. That is over-engineering.

## 3. Nigerian Clarification

- **Jumia product recommendation "You may like"** = ML inside Data Science product.
- **Bank monthly profit report in Excel** = Data Analysis, still valuable.
- **CCTV that detects car plate numbers in Lagos** = AI using Computer Vision (ML).
- **Paystack Dashboard showing transaction trends** = Data Analysis + Data Science.

## 4. Building Skills in a Sensible Order

Job titles vary across employers and markets, so read role descriptions rather than assuming that every organisation uses titles consistently. Strong foundations in data handling, analysis, statistics and communication make later machine-learning study more meaningful. Learn to use the simplest method that answers the question responsibly.

Checklist:
- I can explain how AI, ML, Data Science and Data Analysis relate without treating them as one strict hierarchy
- I can give 1 Nigerian example for each
- I know when NOT to use ML
