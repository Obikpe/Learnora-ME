# Learnora ME Master Curriculum Roadmap

**Status:** Curriculum planning baseline  
**Version:** 1.1  
**Last reviewed:** 18 December 2026  
**Repository:** `Obikpe/Learnora-ME`  
**Canonical path:** `docs/MASTER_CURRICULUM_ROADMAP.md`

> This document is the working source of truth for Learnora's global curriculum. It is a curriculum plan, not a statement that every listed course is already authored or published. The live catalogue status is recorded separately from the intended future catalogue.

## 1. Purpose and authority

Use this roadmap before creating, renaming, moving, splitting, merging, publishing or retiring any global Learnora course. It is intended to prevent curriculum drift and keep course production aligned with a coherent learning architecture.

This document complements, and does not replace, [the approved catalogue hierarchy](./INDIVIDUAL_LEARNER_COURSE_CATALOGUE_AND_TRACK_MODEL.md) and [course authoring standards](./course-authoring/CURRICULUM_AND_LESSON_MEDIA_STANDARDS.md). Where implementation details differ, the approved product architecture and recorded product decisions take precedence; curriculum content decisions should be reconciled into this roadmap.

## 2. Canonical hierarchy

```text
TRACK
  └── PROGRAMME (a Programme may be associated with multiple Tracks)
        └── COURSE (each Course belongs to exactly one Programme)
              └── MODULE
                    └── LESSON
```

- **Track:** broad subject-area grouping and discovery aid. It is not an enrolment product or credential.
- **Programme:** a coherent learning journey that groups ordered Courses around a broader outcome.
- **Course:** an independently enrolable learning unit with its own modules, lessons, assessments, completion and course-level certificate. Each Course belongs to exactly one Programme.
- **Module:** a major section within a Course.
- **Lesson:** an individual teaching unit within a Module.
- A Programme may be associated with more than one Track where the approved catalogue model permits it. Do not duplicate a Programme to make it appear under another Track.
- A Course must not be attached to multiple Programmes. If the same subject needs different outcomes, depth, tools or assessments in different Programmes, create distinct Course curricula.
- Career paths and recommendations are not Tracks, Programmes, enrolments or access permissions.
- Cohort operational tracks and organisation-scoped programme structures are separate from the global catalogue hierarchy.

## 3. Catalogue scale and planning target

The catalogue is intended to grow to approximately **50–60 Programmes across the 8 Tracks**, with no fixed upper limit on the number of Courses. A mature catalogue may contain 150 Courses or more where that is justified by distinct learning outcomes, subject depth, tool specialisation and learner progression.

The 16 Programmes listed in this first planning pass are the initial programme framework, not the final programme count or a cap. We will expand the Programme catalogue deliberately until the 50–60 Programme target is reached. Course counts must emerge from curriculum needs; do not force a subject into an arbitrary three-course or six-course limit merely to preserve an old total.

| Track | Initial programme framework | Initial courses listed |
|---|---|---:|
| Data Science | Data Science Foundations; Advanced Data Science | 16 |
| Data Analytics | Data Analytics Foundations; Advanced Data Analytics | 3 (being expanded) |
| Business Intelligence | Business Intelligence Foundations; Advanced Business Intelligence | 6 |
| Software Development | Software Development Foundations; Advanced Software Development | 6 |
| Web Development | Web Development Foundations; Advanced Web Development | 8 |
| Cybersecurity | Cybersecurity Foundations; Advanced Cybersecurity | 6 |
| Cloud Computing | Cloud Computing Foundations; Advanced Cloud Computing | 6 |
| Artificial Intelligence | Artificial Intelligence Foundations; Advanced Artificial Intelligence | 6 |
| **Initial framework** | **16 programmes across 8 tracks** | **57 listed courses before the Data Analytics expansion** |

The initial framework is a starting point only. Additional Programmes may be introduced within a Track to separate specialist pathways, professional roles, industry domains or levels of mastery. A Programme should represent a coherent learning journey, not simply a renamed collection of unrelated Courses.

Foundational programmes must establish practical entry-level competence. Advanced programmes should build on the foundations, deepen the subject and avoid simply repeating introductory material. Advanced courses may assume the relevant foundational skills, but prerequisites must be explicit and justified.

---

# PART A — MASTER TRACK AND PROGRAMME CATALOGUE

## 4. Data Science Track

### 4.1 Data Science Foundations

1. Introduction to Data Science & Analytical Thinking
2. Statistics & Probability for Data Science
3. Python Programming Fundamentals
4. Python for Data Science
5. Data Cleaning, Preparation & Exploratory Data Analysis
6. Databases & SQL for Data Science
7. Data Visualisation & Storytelling
8. Mathematics for Machine Learning

### 4.2 Advanced Data Science

1. Advanced Statistics, Hypothesis Testing & Statistical Inference
2. Correlation, Regression & Statistical Modelling
3. Python for Machine Learning
4. Supervised & Unsupervised Machine Learning
5. Model Evaluation, Validation & Optimisation
6. Feature Engineering & Model Selection
7. Ensemble Learning & Advanced Predictive Modelling
8. Deep Learning & Neural Networks

## 5. Data Analytics Track

The Data Analytics Track must cover the full analyst workflow: framing business questions, acquiring and preparing data, analysing it with spreadsheets, SQL and Python, visualising results, communicating insights and supporting decisions. Visualisation is a core Data Analytics capability, not an optional topic left only to the Business Intelligence Track.

Power BI appears in both Data Analytics and Business Intelligence for different reasons. In Data Analytics, learners use Power BI as an analyst's tool to transform data, model it, analyse it and communicate findings. The Business Intelligence Track goes further into enterprise BI architecture, governance, deployment and platform-level practices. Avoid duplicating the same course across Programmes; where the learning outcomes differ materially, author distinct courses with clearly defined scope.

### 5.1 Data Analytics Foundations

1. Introduction to Data Analytics & Business Problem Solving
2. Excel for Data Analysis
3. SQL for Data Analysts
4. Python for Data Analytics
5. Data Visualisation & Analytical Storytelling
6. Power BI for Data Analysts: From Data to Interactive Reports

### 5.2 Advanced Data Analytics

1. Advanced Excel for Analytical Modelling
2. Advanced Excel Formulas, Dynamic Arrays & Analytical Functions
3. Power Query for Advanced Data Preparation
4. Power Pivot, Data Models & DAX in Excel
5. Excel Automation with VBA and Office Scripts
6. Advanced SQL for Analytical Workloads
7. Python for Advanced Data Analysis & Automation
8. Statistical Analysis for Business Decisions
9. Advanced Data Visualisation, Dashboard Design & Storytelling
10. Advanced Power BI for Data Analysts: DAX, Modelling & Performance
11. Forecasting, Time-Series Analysis & Scenario Modelling
12. End-to-End Analytics Projects & Decision Support

The advanced Excel sequence is intentionally broader than a single "Advanced Excel" course. It separates advanced formulas and dynamic arrays, repeatable data preparation with Power Query, analytical data models with Power Pivot, and workflow automation. These are substantial areas that deserve dedicated treatment rather than being compressed into one short course. Course boundaries and prerequisites should be checked during detailed outline design to avoid unnecessary overlap.

## 6. Business Intelligence Track

### 6.1 Business Intelligence Foundations

1. Introduction to Business Intelligence & Reporting
2. Power BI Fundamentals: Data Modelling and DAX
3. Dashboard Design, Visualisation & Business Storytelling

### 6.2 Advanced Business Intelligence

1. Advanced Power BI: DAX, Calculation Groups & Performance
2. Enterprise Data Modelling, Warehousing & ETL
3. Advanced BI Solutions, Governance & Deployment

## 7. Software Development Track

### 7.1 Software Development Foundations

1. Programming Logic, Algorithms & Problem Solving
2. Software Development with Python
3. Data Structures, Object-Oriented Programming & Testing

### 7.2 Advanced Software Development

1. Advanced Python Engineering & Design Patterns
2. APIs, Backend Services & System Integration
3. Software Architecture, Testing & Deployment

## 8. Web Development Track

### 8.1 Web Development Foundations

1. Web Foundations: HTML, CSS & the Internet
2. JavaScript Programming for the Web
3. Responsive Front-End Development
4. Web Development with APIs and Browser Storage

### 8.2 Advanced Web Development

1. Advanced JavaScript, Asynchronous Programming & Tooling
2. Full-Stack Web Development
3. Backend Development, Authentication & Databases
4. Web Performance, Security, Testing & Deployment

## 9. Cybersecurity Track

### 9.1 Cybersecurity Foundations

1. Introduction to Cybersecurity & Security Principles
2. Networking, Operating Systems & Security Fundamentals
3. Secure Computing, Identity & Access Management

### 9.2 Advanced Cybersecurity

1. Security Operations, Monitoring & Incident Response
2. Vulnerability Assessment & Penetration Testing
3. Application Security, Threat Modelling & Secure Engineering

## 10. Cloud Computing Track

### 10.1 Cloud Computing Foundations

1. Cloud Computing Concepts & Service Models
2. Cloud Infrastructure, Networking & Storage
3. Deploying and Operating Applications in the Cloud

### 10.2 Advanced Cloud Computing

1. Cloud Architecture, Reliability & Scalability
2. Cloud Security, Identity & Governance
3. DevOps, Infrastructure as Code & Cloud Automation

## 11. Artificial Intelligence Track

### 11.1 Artificial Intelligence Foundations

1. Introduction to Artificial Intelligence & Intelligent Systems
2. Machine Learning Concepts and Practical Workflows
3. Generative AI, Prompting & Responsible AI Use

### 11.2 Advanced Artificial Intelligence

1. Deep Learning Architectures & Representation Learning
2. Natural Language Processing & Large Language Models
3. Applied AI Systems, Evaluation & Deployment

---

# PART B — DETAILED COURSE, MODULE AND LESSON REGISTER

## 12. How to read course status

- **PUBLISHED — verified structure:** the course is published in the live global catalogue; the module and lesson titles below are taken from the live database snapshot.
- **DRAFT — existing structure:** a course record and curriculum structure exist, but it is not published. Do not count it as complete.
- **PLANNED — outline not yet approved:** the course is part of the target catalogue, but its detailed module and lesson structure still needs to be designed and approved before authoring begins.

The detailed module/lesson register below is the verified starting point for Data Science Foundations. Planned courses in other programmes are intentionally not assigned invented module or lesson titles in this version. Their detailed outlines must be added to this document before work begins on those courses. This is a controlled authoring sequence, not permission to create unplanned curricula.

## 13. Data Science Foundations — course sequence and status

The live global catalogue was checked on 18 December 2026. The Programme has eight linked Courses: five published and three drafts.

| Order | Course | Live status | Current structure |
|---:|---|---|---|
| 1 | Introduction to Data Science & Analytical Thinking | Published | 4 modules, 16 lessons |
| 2 | Statistics & Probability for Data Science | Published | 5 modules, 52 lessons |
| 3 | Python Programming Fundamentals | Published | 7 modules, 39 lessons |
| 4 | Python for Data Science | Published | 6 modules, 38 lessons |
| 5 | Data Cleaning, Preparation & Exploratory Data Analysis | Published | 7 modules, 46 lessons |
| 6 | Databases & SQL for Data Science | Draft / in progress | 8 modules, 50 lessons |
| 7 | Data Visualisation & Storytelling | Draft | Detailed structure and content audit required |
| 8 | Mathematics for Machine Learning | Draft | Detailed structure and content audit required |

### 13.1 Introduction to Data Science & Analytical Thinking

**Status: PUBLISHED — verified live structure**

#### Module 1 — Foundations of Data Science
1. Lesson 01 - What is Data Science? The Complete Definition
2. Lesson 02 - Data Science vs Data Analysis vs Machine Learning vs AI
3. Lesson 03 - Types of Data - Structured, Unstructured and Semi-Structured
4. Lesson 04 - Data Science Lifecycle - From Problem to Impact

#### Module 2 — Analytical Problem Solving
1. Lesson 05 - Business Problems to Analytical Questions
2. Lesson 06 - Analytical Thinking Frameworks

#### Module 3 — Working Responsibly and Effectively
1. Lesson 07 - Data Roles and Team Structure - Who Does What
2. Lesson 08 - Tools Landscape - No Tool Worship
3. Lesson 09 - Ethics, Privacy, Bias and Responsible Use
4. Lesson 10 - Success Metrics - How to Know You Succeeded
5. Lesson 11 - Illustrative Case Studies - Wins, Risks and Failures
6. Lesson 12 - From Data to Insight Flow - DIKW Pyramid

#### Module 4 — Applying What You Have Learned
1. Lesson 13 - Portfolio Project Intro - Pick a Real Problem
2. Lesson 14 - Documenting and Presenting Analytical Work
3. Lesson 15 - Deliver Your First End to End Analysis
4. Lesson 16 - Course Wrap Up - Reflection and Next Steps

### 13.2 Statistics & Probability for Data Science

**Status: PUBLISHED — verified live structure**

#### Module 1 — Foundations of Statistics and Data
1. Understanding Statistics
2. Descriptive and Inferential Statistics
3. Population and Sample Foundations
4. Observational Units, Sampling and Statistical Conclusions
5. Types of Data and Variables
6. Measurement Scales and Relationships Between Variables
7. Data Collection Methods and Sources
8. Data Quality Dimensions and Common Problems
9. Bias, Data Quality Assessment and Responsible Data Use
10. Organising and Inspecting Datasets
11. Preparing and Transforming Data
12. Reproducible Data Preparation and Validation
13. Starting an Exploratory Data Analysis
14. Summarising and Visualising Data
15. Interpreting Patterns and Investigating Findings
16. Applying EDA and Communicating Findings

#### Module 2 — Descriptive Statistics
1. Understanding Distributions
2. Frequency Tables and Relative Frequency
3. The Arithmetic Mean
4. Median and Mode
5. Quartiles and the Interquartile Range
6. Variance and Standard Deviation
7. Shape, Skewness and Unusual Values
8. Choosing and Communicating Descriptive Measures

#### Module 3 — Foundations of Probability
1. What Probability Measures
2. Sample Spaces and Events
3. Probability Rules and Complements
4. The Addition Rule and Overlapping Events
5. Conditional Probability
6. Independence and the Multiplication Rule
7. Random Variables and Expected Value
8. The Binomial Distribution
9. The Normal Distribution and Probability in Practice

#### Module 4 — Sampling and Statistical Inference
1. Why We Sample
2. Sampling Methods and Selection Bias
3. Sample Size and Sampling Variability
4. The Sampling Distribution and Central Limit Theorem
5. Standard Error and Confidence Intervals
6. Margin of Error and Choosing an Estimate
7. Introduction to Hypothesis Testing
8. P-values and Statistical Significance
9. Type I and Type II Errors and Statistical Power
10. Putting Statistical Inference into Practice

#### Module 5 — Relationships Between Variables and Practical Application
1. Understanding Relationships Between Variables
2. Scatterplots and Visual Patterns
3. Covariance and Correlation
4. Relationships Involving Categorical Variables
5. Confounding and Simpson’s Paradox
6. Introduction to Simple Linear Regression
7. Least Squares, Residuals and Model Fit
8. Evaluating Regression Models
9. Communicating Relationships and Analytical Recommendations

### 13.3 Python Programming Fundamentals

**Status: PUBLISHED — verified live structure**

#### Module 1 — Getting Started with Python
1. What Python Is and How Programs Work
2. Install Python and Check Your Setup
3. Set Up Visual Studio Code for Python
4. Write and Run Your First Python Program

#### Module 2 — Variables, Values and Data Types
1. Understanding Variables and Assignment
2. Working with Numbers and Boolean Values
3. Understanding Strings and Text
4. Type Conversion and User Input

#### Module 3 — Operators and Expressions
1. Arithmetic Operators in Python
2. Comparison Operators and Boolean Results
3. Logical Operators and Combining Conditions
4. Operator Precedence and Parentheses
5. Updating Values with Assignment Operators

#### Module 4 — Making Decisions with Conditions
1. Writing Your First if Statement
2. Using else for an Alternative Path
3. Checking Several Cases with elif
4. Nested Conditions and Multi-Stage Decisions
5. Designing Clear Conditions and Testing Decision Paths

#### Module 5 — Repeating Work with Loops
1. Understanding Repetition and while Loops
2. Using for Loops to Process a Sequence
3. Controlling Repetition with range
4. Using break and continue
5. Nested Loops and Loop Patterns
6. Choosing the Right Loop and Tracing Its Execution

#### Module 6 — Functions and Reusable Code
1. Why Functions Make Code Reusable
2. Parameters and Arguments
3. Returning Values from Functions
4. Default Parameters and Flexible Calls
5. Local Variables, Scope and Function Design
6. Testing and Combining Functions

#### Module 7 — Collections, Debugging and a First Project
1. Working with Lists
2. Tuples and Choosing Ordered Data
3. Dictionaries and Key-Value Data
4. Sets and Unique Values
5. Selecting the Right Collection
6. Reading Errors and Debugging Python
7. Handling Expected Input Problems
8. Plan a Small Data-Processing Project
9. Build and Review the Sales Summary Project

### 13.4 Python for Data Science

**Status: PUBLISHED — verified live structure**

#### Module 1 — The Python Data Science Environment
1. Why Python Is Used in Data Science
2. Preparing a Python Workspace for Data Work
3. Using Jupyter Notebooks for Interactive Analysis
4. Installing and Importing Data Science Libraries
5. Importing Modules and Keeping Notebook Code Reusable

#### Module 2 — Numerical Computing with NumPy
1. What NumPy Arrays Are and Why They Matter
2. Creating Arrays and Understanding Shape
3. Array Data Types and Type Conversion
4. Indexing, Slicing and Selecting Array Values
5. Vectorised Operations and Element-wise Calculations
6. Aggregations, Axis and Summary Calculations
7. Broadcasting and Combining Array Shapes

#### Module 3 — Working with pandas Series and DataFrames
1. Introducing pandas and Labelled Data
2. Creating and Working with pandas Series
3. Creating DataFrames from Python Data
4. Loading a Dataset into a DataFrame
5. Inspecting DataFrame Structure and Columns
6. Selecting Rows and Columns with loc and iloc

#### Module 4 — Selecting, Transforming and Combining Data
1. Filtering DataFrame Rows with Conditions
2. Sorting Rows and Ordering Results
3. Creating and Updating DataFrame Columns
4. Applying Operations Across Data
5. Grouping Data and Calculating Aggregates
6. Combining DataFrames with Concatenation
7. Merging DataFrames Using Shared Keys

#### Module 5 — Reading and Writing Data Files
1. Understanding Data Files and File Paths
2. Reading CSV Files with pandas
3. Reading Excel Workbooks and Worksheets
4. Reading JSON Data into pandas
5. Writing DataFrames to CSV and Excel
6. Writing JSON and Choosing an Export Format

#### Module 6 — Building a Reproducible Data Analysis
1. Planning a Reproducible Analysis
2. Organising a Notebook from Start to Finish
3. Combining NumPy and pandas in One Workflow
4. Writing Reusable Functions for Analysis
5. Validating Analytical Results
6. Organising Project Files and Dependencies
7. Communicating a Reproducible Analysis

### 13.5 Data Cleaning, Preparation & Exploratory Data Analysis

**Status: PUBLISHED — verified live structure**

#### Module 1 — Data Quality and Analytical Readiness
1. From Raw Data to Analysis-Ready Data
2. Data Quality: The Dimensions That Matter
3. Understanding Dataset Context, Grain and Metadata
4. Planning a Defensible Data Cleaning Workflow
5. Responsible Cleaning Decisions and Data Integrity

#### Module 2 — Profiling and Assessing Real-World Datasets
1. Loading a Dataset for Quality Profiling
2. Inspecting Structure, Types and Memory with pandas
3. Measuring Missingness and Field Completeness
4. Examining Distributions and Unusual Values
5. Checking Uniqueness, Candidate Keys and Repeated Values
6. Creating a Reusable pandas Data Profile

#### Module 3 — Handling Missing, Invalid and Inaccurate Data
1. Understanding Missingness Before Treatment
2. Removing Records and Fields Responsibly
3. Imputing Missing Numerical Values
4. Handling Missing Categories and Text Values
5. Identifying Invalid Values with Python Rules
6. Correcting Errors and Sentinel Values Using Evidence
7. Evaluating and Documenting Missing-Data Decisions

#### Module 4 — Resolving Duplicates and Inconsistent Records
1. Understanding Duplicate Records and Dataset Grain
2. Detecting Exact and Partial Duplicates with pandas
3. Investigating Conflicting and Repeated Records
4. Resolving Duplicates with Explicit pandas Rules
5. Standardising Text, Whitespace and Capitalisation
6. Harmonising Categories with Mapping Tables
7. Auditing Duplicate Resolution and Text Standardisation

#### Module 5 — Transforming and Validating Analytical Data
1. Understanding Data Types and Analytical Meaning
2. Converting Numeric Fields Safely with pandas
3. Working with Dates, Times and Time Zones
4. Applying Consistent Units, Scales and Representations
5. Creating Derived Fields and Safe Calculations
6. Validating Values, Ranges and Business Rules
7. Building a Reproducible Transformation and Validation Pipeline

#### Module 6 — Preparing Analysis-Ready Datasets from Multiple Sources
1. Understanding Multi-Source Data and Dataset Grain
2. Appending Similar Datasets with pandas concat
3. Preparing and Matching Keys for Merging
4. Joining DataFrames with pandas merge
5. Understanding Merge Cardinality and Row Multiplication
6. Auditing Unmatched Records and Reconciling Sources
7. Building and Documenting a Multi-Source Preparation Workflow

#### Module 7 — Exploratory Data Analysis and Analytical Findings
1. Framing Analytical Questions Before Exploring Data
2. Summarising Distributions with pandas
3. Investigating Outliers and Unusual Observations
4. Exploring Relationships Between Variables
5. Analysing Trends and Changes Over Time
6. Segmenting Data to Reveal Patterns
7. Synthesising EDA into Evidence-Based Findings

### 13.6 Databases & SQL for Data Science

**Status: DRAFT / IN PROGRESS — verified live structure; not yet complete or published**

This course must teach learners to work with a real relational database management system as well as access database data from Python. Python libraries do not replace the need to understand an RDBMS, relational design, SQL execution, database access and safe database practices.

#### Module 1 — Relational Databases and the Role of an RDBMS
1. From Files to Databases: Why Data Scientists Need Both
2. The Relational Model: Tables, Rows and Columns
3. Keys and Relationships: How Tables Connect
4. What an RDBMS Does Behind the SQL
5. SQL, PostgreSQL, Python and VS Code: Different Roles
6. Choosing PostgreSQL and Working Safely with Databases

#### Module 2 — Getting Started with PostgreSQL and pgAdmin
1. Preparing Your Computer for PostgreSQL
2. Installing PostgreSQL on Windows
3. Installing PostgreSQL on macOS
4. Installing PostgreSQL on Linux
5. Starting the Server and Connecting with pgAdmin
6. Using psql and Verifying Your Installation
7. Creating a Learning Database and Testing Access
8. Troubleshooting Common Setup Problems and Securing Credentials

#### Module 3 — SQL Fundamentals: Retrieving and Filtering Data
1. Understanding the Structure of a SQL Query
2. Filtering Records with WHERE
3. Sorting, Limiting and Exploring Results
4. Working with NULL and Distinct Values
5. Using Aliases and Expressions in SELECT
6. Writing Readable and Reproducible SQL Scripts

#### Module 4 — Summarising Data with SQL Aggregations
1. Why Analytical Questions Need Aggregation
2. Counting Records and Measuring Completeness
3. Summing, Averaging and Interpreting Numeric Measures
4. Grouping Results with GROUP BY
5. Filtering Groups with HAVING
6. Building Business Summaries with SQL

#### Module 5 — Understanding Relationships and Joining Tables
1. Understanding Relational Joins and Matching Keys
2. INNER JOIN and Matching Records
3. LEFT JOIN and Finding Unmatched Records
4. Joining More Than Two Tables
5. UNION and UNION ALL for Combining Similar Results
6. Auditing Join Results and Preventing Double Counting

#### Module 6 — Intermediate SQL for Analytical Questions
1. Subqueries: Using One Query Inside Another
2. Common Table Expressions with WITH
3. CASE Expressions for Conditional Categories
4. Window Functions: Comparing Rows Without Collapsing Them
5. Ranking, Running Totals and Period Comparisons
6. Building a Multi-Stage Analytical SQL Query

#### Module 7 — Relational Design, Data Integrity and Performance Basics
1. Designing Tables Around Entities and Business Rules
2. Primary Keys, Foreign Keys and Constraints in PostgreSQL
3. Normalisation and Reducing Data Redundancy
4. Data Types, Defaults and Safe Schema Interpretation
5. Indexes and the Basics of Query Performance
6. Transactions, Roles and Read-Only Analytical Access

#### Module 8 — Connecting Python to PostgreSQL: An Analytical Workflow
1. How Python Connects to PostgreSQL
2. Setting Up a Python Environment for Database Work
3. Connecting Securely with SQLAlchemy and psycopg
4. Reading SQL Query Results into pandas
5. Writing Data from pandas to PostgreSQL Safely
6. Building a Reproducible Database-to-Python Analysis

### 13.7 Data Visualisation & Storytelling

**Status: DRAFT — full live module/lesson structure must be audited before authoring continues**

This course should cover visual encoding, chart selection, exploratory versus explanatory visualisation, visual design, dashboard principles, narrative structure, audience needs, accessibility and communicating analytical findings. It must build on the statistics, Python and EDA courses rather than repeat them.

### 13.8 Mathematics for Machine Learning

**Status: DRAFT — full live module/lesson structure must be audited before authoring continues**

This course should establish the mathematical foundations needed for later machine learning: linear algebra, functions and calculus concepts, optimisation, vectors and matrices, and mathematical reasoning used in model training. It must complement Statistics & Probability rather than repeat its statistical content.

---

# PART C — FUTURE COURSE OUTLINE REGISTER

## 14. Planned programmes outside Data Science Foundations

The following courses are approved as the current planning inventory. Their detailed module and lesson outlines are **not yet approved**. Before authoring any one of them, add a course-specific outline here with module titles, lesson titles, learning outcomes, practical work and assessment coverage. Do not create generic placeholder lessons just to fill this document.

### Data Science — Advanced Data Science
- Advanced Statistics, Hypothesis Testing & Statistical Inference
- Correlation, Regression & Statistical Modelling
- Python for Machine Learning
- Supervised & Unsupervised Machine Learning
- Model Evaluation, Validation & Optimisation
- Feature Engineering & Model Selection
- Ensemble Learning & Advanced Predictive Modelling
- Deep Learning & Neural Networks

### Data Analytics — Data Analytics Foundations
- Introduction to Data Analytics & Business Problem Solving
- Excel for Data Analysis
- SQL for Data Analysts
- Python for Data Analytics
- Data Visualisation & Analytical Storytelling
- Power BI for Data Analysts: From Data to Interactive Reports

### Data Analytics — Advanced Data Analytics
- Advanced Excel for Analytical Modelling
- Advanced Excel Formulas, Dynamic Arrays & Analytical Functions
- Power Query for Advanced Data Preparation
- Power Pivot, Data Models & DAX in Excel
- Excel Automation with VBA and Office Scripts
- Advanced SQL for Analytical Workloads
- Python for Advanced Data Analysis & Automation
- Statistical Analysis for Business Decisions
- Advanced Data Visualisation, Dashboard Design & Storytelling
- Advanced Power BI for Data Analysts: DAX, Modelling & Performance
- Forecasting, Time-Series Analysis & Scenario Modelling
- End-to-End Analytics Projects & Decision Support

### Business Intelligence — Business Intelligence Foundations
- Introduction to Business Intelligence & Reporting
- Power BI Fundamentals: Data Modelling and DAX
- Dashboard Design, Visualisation & Business Storytelling

### Business Intelligence — Advanced Business Intelligence
- Advanced Power BI: DAX, Calculation Groups & Performance
- Enterprise Data Modelling, Warehousing & ETL
- Advanced BI Solutions, Governance & Deployment

### Software Development — Software Development Foundations
- Programming Logic, Algorithms & Problem Solving
- Software Development with Python
- Data Structures, Object-Oriented Programming & Testing

### Software Development — Advanced Software Development
- Advanced Python Engineering & Design Patterns
- APIs, Backend Services & System Integration
- Software Architecture, Testing & Deployment

### Web Development — Web Development Foundations
- Web Foundations: HTML, CSS & the Internet
- JavaScript Programming for the Web
- Responsive Front-End Development
- Web Development with APIs and Browser Storage

### Web Development — Advanced Web Development
- Advanced JavaScript, Asynchronous Programming & Tooling
- Full-Stack Web Development
- Backend Development, Authentication & Databases
- Web Performance, Security, Testing & Deployment

### Cybersecurity — Cybersecurity Foundations
- Introduction to Cybersecurity & Security Principles
- Networking, Operating Systems & Security Fundamentals
- Secure Computing, Identity & Access Management

### Cybersecurity — Advanced Cybersecurity
- Security Operations, Monitoring & Incident Response
- Vulnerability Assessment & Penetration Testing
- Application Security, Threat Modelling & Secure Engineering

### Cloud Computing — Cloud Computing Foundations
- Cloud Computing Concepts & Service Models
- Cloud Infrastructure, Networking & Storage
- Deploying and Operating Applications in the Cloud

### Cloud Computing — Advanced Cloud Computing
- Cloud Architecture, Reliability & Scalability
- Cloud Security, Identity & Governance
- DevOps, Infrastructure as Code & Cloud Automation

### Artificial Intelligence — Artificial Intelligence Foundations
- Introduction to Artificial Intelligence & Intelligent Systems
- Machine Learning Concepts and Practical Workflows
- Generative AI, Prompting & Responsible AI Use

### Artificial Intelligence — Advanced Artificial Intelligence
- Deep Learning Architectures & Representation Learning
- Natural Language Processing & Large Language Models
- Applied AI Systems, Evaluation & Deployment

---

# PART D — PRODUCTION GOVERNANCE

## 15. Definition of a completed course

A course counts towards the programme and course completion reporting only when all the following are true:

1. Its Track and owning Programme are confirmed in this roadmap.
2. Its purpose, intended audience, prerequisites and measurable learning outcomes are defined.
3. Every module has a coherent sequence of substantive lessons; there are no empty shells, placeholder lessons or thin summaries presented as full teaching.
4. Every lesson has been reviewed for accuracy, clarity, depth, examples and alignment with its learning outcome.
5. Every module has exactly one module assessment with at least five questions.
6. The course has one final examination with at least ten questions.
7. The course maps to at least three skills.
8. Each mapped skill has at least three final-exam evidence questions.
9. Assessment options, correct answers and explanations are validated; correct answers must match the actual options.
10. Practical work, examples and projects are appropriate to the course level and tools.
11. The course has been reviewed for duplication, gaps, sequencing and consistency with prerequisite courses.
12. Retake behaviour is correct: a new attempt replaces the previous score under the global rule.
13. Certificate issuance is idempotent: a learner receives only one certificate for the same Course.
14. The course has passed a final readiness review and is explicitly approved for publication.

A course that has complete lesson content but missing assessments, skill mappings or quality checks remains **in progress**, not complete. A published course may still be flagged for review if a later audit identifies a substantive issue; publication alone does not exempt it from quality standards.

## 16. Rules for foundational and advanced programmes

- Foundations courses must teach concepts and practical workflows from first principles.
- Do not assume learners already know tools or terminology unless a prerequisite is clearly stated.
- Introduce tools where they solve a learning problem; do not turn a course into a disconnected list of software features.
- Advanced courses should deepen practice, scale, complexity, evaluation and professional judgement.
- Avoid repeating entire foundational modules in advanced courses. A concise diagnostic or prerequisite refresher is acceptable.
- Keep Data Science, Data Analytics, Business Intelligence, Software Development, Web Development and AI distinct while allowing carefully designed overlap.
- For example, a Data Scientist must understand how to work with an actual RDBMS and SQL, and also how to connect to it from Python. A Python workflow is not a substitute for database fundamentals.
- Web Development is its own Track, not merely a subtopic inside Software Development.

## 17. Course production workflow

For each next course:

1. Confirm its Track, Programme and position in this roadmap.
2. Review prerequisite courses and identify what learners should already know.
3. Agree the course learning outcomes and scope.
4. Design the complete module and lesson outline and record it here **before writing lessons**.
5. Check for overlap, missing concepts and incorrect sequencing.
6. Write lessons to the course-authoring standards.
7. Create module assessments and final examination.
8. Map skills and final-exam evidence.
9. Validate content, assessment correctness, course completion and certificate behaviour.
10. Update the status in this roadmap.
11. Publish only after explicit readiness approval.

## 18. Change control and curriculum drift prevention

- Do not start a course that is not listed in this roadmap unless the roadmap is first amended.
- Do not treat a course title visible in Teams, an old draft catalogue or a placeholder record as an approved completed course.
- Do not silently rename, split, merge, move or remove a Course or Programme. Record the reason and update this roadmap.
- Do not create duplicate Courses to make a Programme appear under another Track.
- Keep future and draft courses hidden from learners until approved for publication.
- After each course is completed, update its live status, detailed module/lesson outline, assessment state, skill mapping and completion date.
- If a live database structure differs from this roadmap, stop and reconcile the difference rather than silently assuming one is correct.
- Teams product development is paused while the agreed priority is building the course catalogue. Do not resume unrelated Teams work unless explicitly requested.

## 19. Current production queue

| Priority | Course / workstream | Status | Next action |
|---:|---|---|---|
| 1 | Databases & SQL for Data Science | Draft / in progress | Review lesson content and assessment quality; complete readiness checks |
| 2 | Data Visualisation & Storytelling | Draft | Audit existing structure, then complete the course |
| 3 | Mathematics for Machine Learning | Draft | Audit existing structure, then complete the course |
| 4 | Advanced Data Science programme | Planned | Design detailed outlines after Foundations is coherent |
| 5 | Data Analytics programmes | Planned | Design full module/lesson outlines for the expanded foundations and advanced course sequence |
| 6 | Business Intelligence programmes | Planned | Design programme and course outlines |
| 7 | Software Development programmes | Planned | Design programme and course outlines |
| 8 | Web Development programmes | Planned | Design programme and course outlines |
| 9 | Cybersecurity programmes | Planned | Design programme and course outlines |
| 10 | Cloud Computing programmes | Planned | Design programme and course outlines |
| 11 | Artificial Intelligence programmes | Planned | Design programme and course outlines |

## 20. Status update log

| Date | Change |
|---|---|
| 18 Dec 2026 | Created the initial 8-Track, 16-Programme framework and recorded the verified Data Science Foundations course structures. |
| 18 Dec 2026 | Corrected catalogue scale: 50–60 refers to the intended number of Programmes, not Courses. Removed the course-count ceiling and expanded Data Analytics to include Python, visualisation, Power BI and dedicated advanced Excel subjects. |
| | Future programme course outlines remain planned until detailed modules and lessons are approved and added here. |

---

**Operating instruction:** Before every course-authoring session, read this roadmap and the course-authoring standards. Work only on the next item in the production queue unless the user explicitly changes the priority. Update this file as the curriculum evolves.
