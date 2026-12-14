# Lesson 15 - Deliver Your First End to End Analysis

**Course:** ws_01 | **ID:** ws_01_l15 | **Duration:** 25 min | **Level:** Beginner - Capstone

## Learning Objectives
- Deliver full cycle from L05 to L14 in 1 week.
- Ship something MD can use, not just a notebook.
- Document portfolio story that gets interview.

---

## 1. The Full Flow - From L01 to L14

This is your capstone. You will use everything you learned:

<svg width="100%" height="210" viewBox="0 0 700 210" xmlns="http://www.w3.org/2000/svg">
  <rect x="0" y="0" width="700" height="210" rx="16" fill="#FFFFFF"/>
  <rect x="20" y="20" width="90" height="60" rx="8" fill="#FEF3C7" stroke="#92400E" stroke-width="1.5"/>
  <text x="65" y="42" text-anchor="middle" font-family="Arial" font-size="8" font-weight="800" fill="#78350F">L05</text>
  <text x="65" y="55" text-anchor="middle" font-family="Arial" font-size="7" fill="#78350F">Business Q</text>
  <rect x="125" y="20" width="90" height="60" rx="8" fill="#DBEAFE" stroke="#1E40AF" stroke-width="1.5"/>
  <text x="170" y="42" text-anchor="middle" font-family="Arial" font-size="8" font-weight="800" fill="#1E3A8A">L06</text>
  <text x="170" y="55" text-anchor="middle" font-family="Arial" font-size="7" fill="#1E3A8A">MECE + Hypo</text>
  <rect x="230" y="20" width="90" height="60" rx="8" fill="#D1FAE5" stroke="#065F46" stroke-width="1.5"/>
  <text x="275" y="42" text-anchor="middle" font-family="Arial" font-size="8" font-weight="800" fill="#064E3B">L07-L08</text>
  <text x="275" y="55" text-anchor="middle" font-family="Arial" font-size="7" fill="#064E3B">Roles + Tools</text>
  <rect x="335" y="20" width="90" height="60" rx="8" fill="#FEE2E2" stroke="#991B1B" stroke-width="1.5"/>
  <text x="380" y="42" text-anchor="middle" font-family="Arial" font-size="8" font-weight="800" fill="#7F1D1D">L09-L10</text>
  <text x="380" y="55" text-anchor="middle" font-family="Arial" font-size="7" fill="#7F1D1D">Ethics + KPI</text>
  <rect x="440" y="20" width="90" height="60" rx="8" fill="#EDE9FE" stroke="#5B21B6" stroke-width="1.5"/>
  <text x="485" y="42" text-anchor="middle" font-family="Arial" font-size="8" font-weight="800" fill="#4C1D95">L12-L14</text>
  <text x="485" y="55" text-anchor="middle" font-family="Arial" font-size="7" fill="#4C1D95">DIKW + Docs</text>
  <rect x="545" y="20" width="135" height="60" rx="8" fill="#111827" stroke="#111827" stroke-width="1.5"/>
  <text x="612" y="42" text-anchor="middle" font-family="Arial" font-size="8" font-weight="800" fill="#FFFFFF">L15 DELIVER</text>
  <text x="612" y="55" text-anchor="middle" font-family="Arial" font-size="7" fill="#FFFFFF">Ship in 1 week</text>
  <text x="20" y="110" font-family="Arial" font-size="9" fill="#111827">Day 1: Pick problem + scope (L13 template) + KPI definition + ethics check (NDPA)</text>
  <text x="20" y="130" font-family="Arial" font-size="9" fill="#111827">Day 2: Get data Excel/CSV + build data dictionary + clean in SQL/Excel Power Query</text>
  <text x="20" y="150" font-family="Arial" font-size="9" fill="#111827">Day 3: Descriptive - What happened + 80/20 + MECE charts + Information layer</text>
  <text x="20" y="170" font-family="Arial" font-size="9" fill="#111827">Day 4: Diagnostic - Why + test 3 hypotheses + correlation + Knowledge layer</text>
  <text x="20" y="190" font-family="Arial" font-size="9" fill="#111827">Day 5: Wisdom - What to do + 1-page summary Pyramid + README + portfolio post</text>
</svg>

## 2. Day-by-Day Plan - Simulated Pharmacy Inventory Example

**Teaching-data notice:** The pharmacy scenario and all supplier names, dates, quantities, correlations, costs, percentages and projected savings below are simulated for learning. They are not findings from a real pharmacy or a verified business case. Learners should replace them with evidence from an authorised dataset for their own projects.

**Day 1 - Scope (L05, L06, L09, L10):**
- Business Pain: In this simulated example, a pharmacy is investigating whether stock expiry is reducing its margin. The starting monthly expiry value is set at ₦200,000 for the exercise.
- Analytical Questions:
  - Descriptive: What value of drugs expired in last 6 months by category and supplier? Source: purchases Excel.
  - Diagnostic: Which supplier has highest expiry rate and does late delivery correlate with expiry?
  - Predictive: Which stock will expire in next 30 days if we do not act? Source: expiry_date column.
- MECE: Expiry by Supplier (A,B,C) + by Category (Antibiotics, Analgesics, etc) + by Reason (Late delivery, Over-order, Low demand). No overlap, covers 100 percent.
- Hypotheses:
  - H1: Supplier A has a longer average delivery lead time than other suppliers, and stock from that supplier has a higher expiry value. Compare the groups and inspect the timeline. An association does not by itself prove that lead time caused expiry.
  - H2: 20 percent of drugs cause 80 percent of waste (Pareto). If true, top 5 drugs by expired value equals 80 percent.
  - H3: Drugs with less than 45 days to expiry at purchase expire most. If true, expiry rate greater than 60 percent vs 15 percent for greater than 90 days.
- KPI: Success equals expiry value from N200k per month to N80k per month within 60 days as measured by purchases sheet value column.
- Ethics: No customer names. Only drug names and suppliers. Check NDPA 2023.
- Roles: You are Analyst plus Analytics Engineer. Stakeholder is pharmacy owner.
- Tools: Excel plus Power BI. Keep boring tools that ship.

**Day 2 - Get Data and Clean:**
- Get Excel: Sheet1 purchases (order_date, delivery_date, supplier, drug_name, qty, unit_cost, expiry_date, lead_time_days). Sheet2 sales (date, drug_name, qty_sold).
- Data Dictionary: expiry_date is date printed on pack, delivery_date is when stock arrived, lead_time_days is delivery minus order.
- Clean: Remove duplicates, fix date formats DD/MM/YYYY, calculate days_to_expiry equals expiry_date minus TODAY, flag expired where expiry_date less than TODAY, calculate value equals qty times unit_cost.

**Day 3 - Descriptive (Information layer L12):**
- Total expired value last 6 months: SUM(value where expiry_date less than TODAY)
- Bar chart: expired value by supplier. Finding: Supplier A 70 percent of waste.
- Pareto chart: Top 5 drugs equal 80 percent of expiry value.
- Line chart: expired value trend by month increasing.
- Illustrative information message: ₦1.2 million in stock expired over the six-month period; Supplier A accounts for 70% of the simulated expiry value.

**Day 4 - Diagnostic (Knowledge layer L12, using L06):**
- Test H1: In the simulated dataset, Supplier A has a 14-day average lead time compared with 3 days for other suppliers. The data also shows an association between lead time and expiry value. This supports further investigation but does not prove causation.
- Test H2: Top 5 equals 80 percent. True, supports 80/20. Focus on those 5, not all 500 SKUs.
- Test H3: Expiry rate for short-dated purchases less than 45 days equals 65 percent vs 15 percent for greater than 90 days. True.
- Knowledge hypothesis: late replenishment and purchases with short remaining shelf life may both contribute to expiry. The simulated evidence suggests investigating these factors; it does not establish causation.

**Day 5 - Wisdom plus Ship (L12, L14, L10):**
- Recommendation:
  1. Review order frequency with Supplier A and compare smaller, more frequent orders against the current approach. Agree a service-level target only after checking operational feasibility and total cost.
  2. Set a minimum remaining-shelf-life policy based on product-specific demand, regulatory requirements and supplier terms. Do not apply one threshold to every medicine.
  3. Set Excel alert: alert equals IF days_to_expiry less than 45 then SELL FAST else if less than 90 then Watch else OK. Check daily.
- Illustrative target: reduce monthly expiry value from ₦200,000 to ₦80,000 within 60 days. This is a proposed target in the simulated scenario, not a forecast or guaranteed saving.
- Deliverables:
  - README.md with question, KPI, source, method, finding, recommendation, limitations.
  - Data dictionary with column meanings.
  - 1-page PDF summary Pyramid: Answer first - The proposed target is to reduce expiry value from ₦200,000 to ₦80,000 per month; the intervention must be tested and measured before claiming success.
  - 2 to 3 charts with titles that are messages.
  - Clean Excel with alert column owner can use daily on phone.
  - 2-minute Loom video.

## 3. What To Submit and How You Will Be Graded

Self-check:
- Did you define business pain in Naira or hours?
- Did you write 3 analytical questions with source and time window?
- Did you use MECE and hypothesis tree from L06 with If true we will see Z?
- Did you name roles L07 and justify tool choice L08?
- Did you check ethics L09 and define KPI L10 with baseline X to target Y within Z?
- Did you show win pattern vs fail pattern from L11?
- Did you move from Data to Wisdom L12 with evidence at each layer?
- Did you ship docs L14 that MD understands without you?
- Did you ship in 1 week as planned in L13?

If yes to all, you did end-to-end data science, even without ML. That is L01 definition.

## 4. Common Failures in L15 Capstone

- Picking too big problem: Predict stock market. No data, no owner, no KPI. Fail.
- Spending 3 days cleaning 100 percent perfect. Ship 80 percent clean and note limitation.
- Building 10 charts. Build 2 charts with message titles.
- No KPI: If you cannot say Naira saved, you did not succeed (L10).
- No ethics check: Posting raw data with customer phone numbers violates NDPA.

Checklist: Ready to present in interview with 30-sec pitch.
