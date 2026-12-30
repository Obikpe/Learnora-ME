# Lesson 15 - Deliver Your First End-to-End Analysis

**Course:** ws_01 | **ID:** ws_01_l15 | **Level:** Beginner | **Prerequisites:** Lessons 01-14

## Learning objectives
By the end of this lesson, you should be able to plan and complete a small analysis from problem definition to communication, explain the choices made at each stage, and identify what remains uncertain.

## 1. What does end-to-end mean?

An end-to-end analysis follows the work from the original question through data, preparation, analysis, evaluation and communication. It does not mean that one person must build every possible technical component or that every project needs machine learning.

The aim of this capstone is to demonstrate the reasoning developed throughout the course. The example below uses a simulated pharmacy inventory scenario. All names, records, dates, quantities, costs and results in this exercise are invented for teaching. They are not evidence from a real pharmacy and must never be presented as real business findings.

## 2. The scenario

A pharmacy owner is concerned that some inventory is expiring before it can be sold. The owner wants to understand the scale of recorded expiry write-offs and identify operational questions worth investigating.

The analyst must not assume that a particular supplier, employee or ordering practice is responsible. The first task is to define what is being measured and inspect the available records.

**Important safety boundary:** Expired medicines must not be sold, distributed or returned to circulation. NAFDAC identifies expired medicines as unwholesome products and prohibits their sale and distribution. This exercise concerns inventory analysis and safe escalation or disposal under applicable professional and regulatory procedures. It does not teach learners to sell, discount or otherwise distribute expired medicines. Consult the [NAFDAC laws and regulatory information](https://nafdac.gov.ng/about-nafdac/nafdac-laws/) and its current guidance on handling and disposal of unwholesome medicines for applicable requirements.

## 3. Day 1 - Define the problem and scope

Business concern: Some stock may be expiring before it is sold.

A more precise project question is:

**What quantity and recorded acquisition cost of medicine batches reached their expiry date during the selected six-month period, and how does the result vary by product category and supplier?**

Before analysis, clarify:
- Which six-month period is included?
- Does the business have batch-level inventory records?
- Is the cost recorded per unit, pack or another unit?
- Are disposal and write-off records available?
- Who is authorised to access the records?
- Who will review any operational recommendation?

Define a KPI carefully. For this exercise, the primary historical measure is the recorded acquisition cost of remaining stock written off at expiry during the reporting period. This is not automatically the same as lost profit, retail value or total financial impact.

A proposed future measure might be monthly expiry write-off cost, calculated consistently. A separate balancing measure should track product availability or stock-outs so that reducing expiry does not create unsafe shortages.

## 4. Day 2 - Understand and prepare the data

A suitable teaching dataset may contain these fields:

| Field | Meaning |
|---|---|
| batch_id | Unique identifier for an inventory batch |
| product_code | Product identifier |
| product_category | Defined category for the product |
| supplier_id | Supplier identifier |
| order_date | Date the order was placed |
| received_date | Date the batch was received |
| expiry_date | Expiry date recorded for the batch |
| received_quantity | Quantity received, in a stated unit |
| sold_before_expiry | Quantity sold before expiry, in the same unit |
| other_valid_adjustments | Documented returns or adjustments, if applicable |
| unit_acquisition_cost | Recorded acquisition cost per unit |
| write_off_date | Date the remaining expired stock was formally written off |

This is a teaching schema, not a claim that every pharmacy stores records in this format. Real records may require additional fields and professional review.

### Check the records

- Confirm one row represents a batch or a clearly defined batch event.
- Check that batch identifiers are unique where expected.
- Confirm dates are valid and use a consistent interpretation.
- Confirm quantities use the same unit.
- Check for negative quantities, impossible dates and missing costs.
- Reconcile recorded quantities with stock cards or approved inventory records.
- Investigate duplicates rather than deleting them automatically.
- Keep a record of corrections and exclusions.

### Calculate remaining quantity

For a simplified batch with no other adjustments:

**Remaining quantity at expiry = Received quantity - Quantity sold before expiry.**

If there are returns, transfers, damage, samples or other adjustments, include them using a documented stock-movement method. Do not rely on the simplified formula where it would misstate the quantity.

**Recorded write-off cost = Remaining quantity at expiry × Unit acquisition cost.**

The formula is only valid when the units and cost basis match. For example, if the quantity is recorded in packs, the unit cost must also be per pack.

Do not calculate historical expired stock by simply checking whether an expiry date is earlier than today's date. The analysis needs the selected reporting period and evidence of the quantity remaining when the batch expired or was written off.

## 5. Day 3 - Describe what happened

Start with descriptive analysis:
- Total quantity written off during the period.
- Total recorded acquisition cost of write-offs.
- Write-off cost by month.
- Write-off cost by product category.
- Write-off cost by supplier, where supplier attribution is reliable.
- Number of batches affected.

Use a bar chart to compare categories or suppliers and a line chart to examine monthly changes. Label the reporting period, currency and calculation.

A result such as “Supplier A accounts for 40% of recorded write-off cost in this simulated dataset” is a descriptive finding only if the underlying simulated records actually produce that result. It does not prove that Supplier A caused the expiry. Differences in product mix, order quantities, demand, shelf life at receipt and record completeness may affect the comparison.

Do not invent a result because it makes the story more interesting. Calculate it from the dataset.

## 6. Day 4 - Investigate possible explanations

Create hypotheses before choosing a conclusion.

**Hypothesis A:** Batches received with less remaining shelf life may have a higher probability of expiring before sale.

Evidence to examine: remaining shelf life at receipt, quantity received, sales rate, expiry outcomes and product type.

**Hypothesis B:** Ordering quantities may be high relative to observed demand for some products.

Evidence to examine: order quantities, sales over comparable periods, stock on hand and replenishment frequency.

**Hypothesis C:** Longer replenishment lead times may affect ordering decisions or stock availability.

Evidence to examine: order date, receipt date, stock levels, demand and stock-out periods.

For each hypothesis:
1. Define the measure.
2. Compare relevant groups fairly.
3. Check the time sequence.
4. Consider other explanations.
5. State what the evidence supports and what it cannot prove.

An association between supplier lead time and write-off cost does not by itself establish that the supplier caused the loss. Product type and order size may differ between suppliers. Stronger causal claims require an appropriate design and evidence.

## 7. Day 5 - Consider responsible actions

Possible actions for the pharmacy's authorised management and qualified professionals to consider may include:
- Reviewing ordering quantities against observed demand and replenishment lead times.
- Improving batch-level stock visibility and record accuracy.
- Reviewing stock rotation procedures so batches are handled according to applicable professional requirements.
- Discussing delivery and remaining-shelf-life terms with suppliers.
- Escalating expired stock for segregation, documentation and disposal under applicable NAFDAC and professional procedures.

Do not create a universal “sell fast” rule based on days remaining. Medicine handling depends on product, storage, regulatory and professional requirements. Never recommend selling or distributing expired products.

Any proposed change should be tested and monitored. Track expiry write-off cost alongside stock-outs, product availability, emergency purchases and other relevant measures. Reducing write-offs by simply ordering too little may harm patients and the business.

A target should be set only after the real baseline and operational constraints are understood. If you use a simulated target in a portfolio, label it as a proposed teaching target, not a forecast or achieved saving.

## 8. Evaluate the analysis

Before presenting:
- Reconcile totals with source records.
- Confirm formulas and units.
- Check the reporting period.
- Review missing and excluded records.
- Confirm charts use the same definitions.
- Check that findings match calculated results.
- Separate observations, explanations and recommendations.
- State that the dataset is simulated.

A useful analysis may conclude that the records are insufficient to identify the cause. That is a valid finding and may lead to better data collection.

## 9. Deliver the project

Prepare:
1. A README explaining the question, dataset origin, method, findings and limitations.
2. A data dictionary defining each field and unit.
3. A clean analysis file or reproducible code.
4. Two or three charts with meaningful titles.
5. A one-page report with the main message, evidence, limitations and next steps.
6. An optional short slide presentation that summarises the question, method, findings and limitations.

If the data is simulated, state that prominently in the README, report and presentation. Do not use real supplier or customer names in a public portfolio unless you have explicit permission and a lawful reason.

## 10. Suggested presentation structure

- **Question:** What were you investigating?
- **Data:** What records did you use, and were they simulated or real?
- **Method:** How did you check and calculate the measures?
- **Findings:** What did the records show?
- **Limitations:** What could not be established?
- **Recommendation:** What action could be considered?
- **Measurement:** How should the outcome and possible side effects be monitored?

## 11. Check your understanding
1. Why is the recorded acquisition cost of expired stock not automatically the same as lost profit?
2. Why is expiry_date earlier than today not enough to calculate historical write-off cost?
3. What information is needed to estimate the remaining quantity in an expired batch?
4. Why does a supplier having a high share of write-off cost not prove that the supplier caused the expiry?
5. Why should stock-outs be monitored alongside expiry write-offs?
6. How should simulated results be presented in a portfolio?

**Capstone submission:** Complete a small end-to-end analysis using an authorised public, approved or simulated dataset. Submit the project scope, data dictionary, analysis, charts, README and one-page report. Explain one limitation and one conclusion you cannot make from the evidence.

## Lesson summary
An end-to-end analysis connects a well-defined question to appropriate data, careful preparation, transparent calculations, evaluation and communication. The pharmacy example teaches inventory analysis without making unsupported causal claims or unsafe recommendations. A credible analyst reports what the evidence supports, what remains uncertain and how a proposed action should be evaluated.