# Lesson 11 - Illustrative Case Studies - Wins, Risks and Failures

**Course:** ws_01 | **ID:** ws_01_l11 | **Duration:** 20 min | **Level:** Beginner

## Learning Objectives
- Extract pattern from wins and failures.
- Explain why most projects fail before model.
- Apply lessons to your first project.

## 1. Illustrative Payment-Fraud Scenario (Hypothetical)

A payment provider wants to reduce fraudulent transactions without blocking legitimate customers. Possible data includes transaction amount, time, device signals and a customer's previous activity, subject to lawful collection and use.

A team might begin with transparent risk rules, evaluate their false-positive rate and compare them with a carefully validated model. The team should monitor fraud losses, legitimate transactions incorrectly blocked, customer complaints and operational costs.

No particular company, performance figure or implementation sequence is being reported here. The lesson is to establish a baseline, test a proportionate intervention and measure both benefit and harm.

<svg width="100%" height="160" viewBox="0 0 700 160" xmlns="http://www.w3.org/2000/svg">
  <rect x="0" y="0" width="700" height="160" rx="16" fill="#FFFFFF"/>
  <rect x="20" y="20" width="200" height="120" rx="10" fill="#D1FAE5" stroke="#065F46" stroke-width="1.5"/>
  <text x="120" y="45" text-anchor="middle" font-family="Arial" font-size="11" font-weight="800" fill="#064E3B">WIN PATTERN</text>
  <text x="35" y="70" font-family="Arial" font-size="10" fill="#064E3B">• Rule first, ships day 1</text>
  <text x="35" y="88" font-family="Arial" font-size="10" fill="#064E3B">• Measure Naira / time</text>
  <text x="35" y="106" font-family="Arial" font-size="10" fill="#064E3B">• Then improve with ML</text>
  <rect x="250" y="20" width="200" height="120" rx="10" fill="#FEE2E2" stroke="#991B1B" stroke-width="1.5"/>
  <text x="350" y="45" text-anchor="middle" font-family="Arial" font-size="11" font-weight="800" fill="#7F1D1D">FAIL PATTERN</text>
  <text x="265" y="70" font-family="Arial" font-size="10" fill="#7F1D1D">• Start with complex ML</text>
  <text x="265" y="88" font-family="Arial" font-size="10" fill="#7F1D1D">• No business question</text>
  <text x="265" y="106" font-family="Arial" font-size="10" fill="#7F1D1D">• Never ships</text>
  <rect x="480" y="20" width="200" height="120" rx="10" fill="#DBEAFE" stroke="#1E40AF" stroke-width="1.5"/>
  <text x="580" y="45" text-anchor="middle" font-family="Arial" font-size="11" font-weight="800" fill="#1E3A8A">YOUR CHECK</text>
  <text x="495" y="70" font-family="Arial" font-size="10" fill="#1E3A8A">• Did I define KPI first?</text>
  <text x="495" y="88" font-family="Arial" font-size="10" fill="#1E3A8A">• Can it ship in 1 week?</text>
  <text x="495" y="106" font-family="Arial" font-size="10" fill="#1E3A8A">• Who will use it daily?</text>
</svg>

## 2. Illustrative Retail-Inventory Scenario (Hypothetical)

A retailer sees repeated stock-outs in one region while excess stock sits elsewhere. The team compares demand, inventory, replenishment lead times and delivery costs by product and region. A simple summary may reveal opportunities to adjust replenishment or stock placement without building a predictive model.

The team should test a small operational change and measure availability, delivery time, cost and customer outcomes. No company result or numerical improvement is claimed in this example.

## 3. Failure Pattern - A Dashboard Without an Owner

Hypothetical project: a team builds many dashboards without first agreeing on the decisions they should support.
What went wrong:
- Never asked L05: What decision will you make with this?
- No KPI tree. 100 metrics, no owner.
- Data refreshed manually, always late.
- Executives already used Excel, not Power BI.

Possible outcome: the dashboards are rarely used, refresh work is wasted and no decision owner acts on the information. This is an illustrative failure pattern, not a documented company case.

Lesson: If you don't define user, decision, and refresh plan before building, you build shelfware.

## 4. Failure Pattern - A Model Learns Historical Bias

Imagine a lender trains a model on historical approval decisions. If those decisions reflected unequal access or inconsistent judgement, the model may reproduce that pattern rather than learn who can repay. The team should examine label quality, representation, outcomes across relevant groups, and the consequences of errors. This is a hypothetical illustration.

Lesson from L09: Label bias. Check who is in training data vs who you will score. Test on different segments.

## 5. Pattern for Your First Project

Wins have:
1. Clear business question (L05)
2. MECE + hypothesis (L06)
3. Simple first solution that ships
4. KPI defined before (L10)
5. Ethics check (L09)

Failures have: Starts with tool, no question, complex model, no owner, never ships.

Apply to your L15 project: Choose problem where you can get data in 1 day and ship insight in 1 week.