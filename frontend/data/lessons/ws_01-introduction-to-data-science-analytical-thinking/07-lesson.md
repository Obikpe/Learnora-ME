# Lesson 07 - Data Roles and Team Structure: Who Does What?

**Course:** ws_01 | **ID:** ws_01_l07 | **Level:** Beginner | **Prerequisites:** None

## Learning objectives
By the end of this lesson, you should be able to describe common data roles, understand how their responsibilities differ, and explain how people collaborate on a data project.

## 1. Why do data teams have different roles?

A data project may require people to understand a business problem, collect information, organise it, analyse it, build software, communicate findings and maintain systems. These tasks need different skills.

A small organisation may ask one person to perform several tasks. A large organisation may have specialists for each. Job titles vary between employers, so focus on responsibilities rather than assuming every company uses the same title.

## 2. Common roles

### Data analyst
A data analyst helps answer questions using available data. Typical activities include clarifying requirements, querying data, checking quality, calculating measures, building reports and explaining findings.

Example: An analyst investigates why monthly sales changed across branches and prepares a report for the sales manager.

### Data scientist
A data scientist uses statistical, computational and analytical methods to investigate problems. Work may include experiments, forecasting, predictive modelling and evaluation, alongside data preparation and communication.

Example: A data scientist tests whether a model can improve demand forecasts compared with a simple historical average.

Not every data scientist spends every day building machine-learning models. The work depends on the organisation and project.

### Data engineer
A data engineer builds and maintains systems that collect, move, store and make data available reliably. This may include pipelines that transfer sales records from several branches into a central data platform.

A pipeline is an automated sequence of steps that moves or transforms data. Engineers consider reliability, security, scale, monitoring and recovery when something fails.

### Analytics engineer
An analytics engineer focuses on transforming data into consistent, well-defined datasets that analysts and business teams can use. They may create reusable data models, apply business definitions and test data transformations.

For example, different teams may calculate net sales differently. An analytics engineer can help define and maintain a shared calculation so reports are consistent.

### Machine-learning engineer
A machine-learning engineer helps turn machine-learning models into reliable software systems. Responsibilities may include deployment, integration, performance monitoring, versioning and retraining workflows.

This role differs from data engineering, although the work can overlap. A data engineer focuses broadly on data infrastructure and movement; an ML engineer focuses on the systems needed to use models in products or operations.

### Other collaborators
Data projects also involve people outside specialist data roles:
- **Domain experts** explain the real-world process and terminology.
- **Managers or decision owners** define priorities and decide what action to take.
- **Product managers** coordinate a product's goals and user needs.
- **Software engineers** build applications and services.
- **Privacy, security and legal specialists** help ensure data is handled appropriately.

## 3. How the roles collaborate

Imagine a retailer wants to forecast product demand.

1. The manager explains the business need and how forecasts will be used.
2. Domain experts explain ordering, promotions, supplier lead times and stock constraints.
3. Data engineers make reliable sales and inventory data available.
4. Analysts examine historical patterns and identify data-quality issues.
5. Data scientists may develop and evaluate a forecasting method.
6. ML engineers or software engineers may integrate a model into an ordering system.
7. The business team monitors whether the forecasts improve decisions.

The sequence is illustrative. In practice, people collaborate throughout the project, and some steps may happen in parallel.

## 4. One person can have more than one role

In a small business, an analyst may collect files, clean records, create dashboards and present recommendations. That does not mean the responsibilities are identical. It means one person is covering several parts of the workflow.

As systems grow, separating responsibilities can improve reliability and allow deeper specialisation. It can also create hand-off problems if teams do not agree on definitions, ownership and communication.

## 5. Common team problems

- No one owns the business question, so technical work has no clear purpose.
- Different teams define the same metric differently.
- Data pipelines fail without anyone noticing.
- A model is built but nobody owns its integration or monitoring.
- Reports are delivered without explaining who should act on them.

A good team agrees on the question, definitions, data ownership, responsibilities, quality checks and how the result will be used.

## 6. Check your understanding
1. What is one main responsibility of a data analyst?
2. How does a data engineer's work differ from an analytics engineer's work?
3. What does an ML engineer help with after a model is developed?
4. Why should you read job descriptions rather than relying only on job titles?
5. Which people outside the data team might need to contribute to a project?

**Practice activity:** Imagine a school wants to understand attendance patterns. Identify the tasks that might be performed by an analyst, a data engineer, a school administrator and a decision owner. A real project may not need every specialist role.

## Lesson summary
Data projects combine different responsibilities. Analysts investigate questions and communicate findings; data scientists apply broader analytical and modelling methods; data engineers build reliable data systems; analytics engineers create trusted analytical datasets; and ML engineers help operate machine-learning systems. Teams collaborate with domain experts and decision owners. Titles vary, but clear responsibilities matter.