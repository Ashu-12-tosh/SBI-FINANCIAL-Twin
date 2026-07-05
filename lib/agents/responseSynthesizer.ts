import type { AgentGraphState, AgentTrace, IntentCategory } from "@/types/agent";
import { bucketByMonth } from "@/lib/utils/financeMath";
import { generateText } from "@/lib/gemini/client";

export async function responseSynthesizerNode(
  state: AgentGraphState
): Promise<Partial<AgentGraphState>> {
  const startedAt = Date.now();
  const {
    userQuery,
    conversationHistory,
    spendingInsights,
    recommendations,
    goalPlans,
    adoptionGaps,
    snapshot,
    userContext,
    agentData,
  } = state;

  if (!userQuery) {
    const trace: AgentTrace = {
      agent: "response_synthesizer",
      startedAt,
      durationMs: Date.now() - startedAt,
      status: "skipped",
      reasoning: "No user query — synthesis skipped for non-chat invocation.",
      outputSummary: "Skipped",
      geminiUsed: false,
    };
    return { traces: [trace] };
  }

  const firstName = snapshot.user.name.split(" ")[0];

  const monthlyBuckets = bucketByMonth(snapshot.transactions, 3);
  const avgMonthlyIncome =
    monthlyBuckets.reduce((s, b) => s + b.income, 0) / Math.max(1, monthlyBuckets.length);
  const avgMonthlyExpenses =
    monthlyBuckets.reduce((s, b) => s + b.expenses, 0) / Math.max(1, monthlyBuckets.length);
  const totalEMI = snapshot.loans.reduce((sum, l) => sum + l.emi, 0);
  const savingsCapacity = Math.max(0, avgMonthlyIncome - avgMonthlyExpenses);
  const freeCashAfterEMI = Math.max(0, savingsCapacity - totalEMI);
  const totalBalance = snapshot.accounts.reduce((sum, a) => sum + a.balance, 0);
  const idleSavings = snapshot.accounts
    .filter((a) => a.type !== "current")
    .reduce((sum, a) => sum + a.balance, 0);
  const hasActiveSIP = snapshot.sips.some((s) => s.status === "active");
  const hasActiveFD = snapshot.fds.some((fd) => fd.status === "active");
  const savingsRatePct = avgMonthlyIncome > 0
    ? Math.round((savingsCapacity / avgMonthlyIncome) * 100)
    : 0;

  const financialProfile: FinancialProfile = {
    monthlyIncome: Math.round(avgMonthlyIncome),
    monthlyExpenses: Math.round(avgMonthlyExpenses),
    savingsCapacity: Math.round(savingsCapacity),
    savingsRatePct,
    totalMonthlyEMI: totalEMI,
    freeCashAfterEMI: Math.round(freeCashAfterEMI),
    totalAccountBalance: Math.round(totalBalance),
    idleSavings: Math.round(idleSavings),
    hasActiveSIP,
    hasActiveFD,
    activeLoans: snapshot.loans.map((l) => ({
      type: l.type, emi: l.emi, outstanding: l.outstanding,
    })),
    activeGoals: snapshot.goals.map((g) => ({
      name: g.name, target: g.target_amount, progress: g.current_progress,
    })),
  };

  const agentOutputs = {
    spendingAnalysis: spendingInsights?.slice(0, 6).map((s) => ({
      category: s.category,
      amount: s.amount,
      pctOfIncome: avgMonthlyIncome > 0 ? Math.round((s.amount / avgMonthlyIncome) * 100) : 0,
      trendPct: Math.round(s.trendPct),
      flag: s.flag,
    })),
    productRecommendations: recommendations?.slice(0, 4),
    goalPlans: goalPlans?.map((p) => ({
      goalId: p.goalId, monthlyRequired: p.monthlyRequired,
      monthsRemaining: p.monthsRemaining, probability: p.probability,
    })),
    goalNames: snapshot.goals.map((g) => ({ id: g.id, name: g.name })),
    adoptionGaps: adoptionGaps?.slice(0, 3),
    homeLoan: agentData?.homeLoan,
    investmentPlan: agentData?.investmentPlan,
    budgetOptimization: agentData?.budgetOptimization,
    retirement: agentData?.retirement,
    riskProfile: agentData?.riskProfile,
    affordability: agentData?.affordability,
    spendingImpact: agentData?.spendingImpact,
    debtAnalysis: agentData?.debtAnalysis,
  };

  const recentHistory = (conversationHistory ?? []).slice(-4);
  const historyBlock = recentHistory.length > 0
    ? `Recent conversation:\n${recentHistory.map((t) =>
        `${t.role === "user" ? firstName : "Twin"}: ${t.content}`
      ).join("\n")}\n`
    : "";

  const intentCategory = userContext?.intentCategory ?? "general_financial";
  const agentsUsed = state.intent ?? [];
  const isMultiGoal = intentCategory === "multi_goal_planning";

  let finalResponse: string;
  let status: AgentTrace["status"] = "fallback";
  let geminiUsed = false;
  let modelUsed: string | undefined;
  let tokenCount: number | undefined;
  let errorReason: string | undefined;

  try {
    const result = await generateText(
      buildSynthesizerPrompt(
        firstName,
        userQuery,
        intentCategory,
        historyBlock,
        financialProfile,
        agentOutputs,
        userContext?.timeHorizon,
        userContext?.targetAmount,
        userContext?.specificItem,
        isMultiGoal
      )
    );

    finalResponse = result.text.trim();
    status = "success";
    geminiUsed = true;
    modelUsed = result.modelUsed;
    tokenCount = result.tokenCount;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    errorReason = message.includes("quota") || message.includes("429")
      ? "Gemini API quota exceeded — falling back to computed response"
      : `Gemini error: ${message.slice(0, 120)}`;
    console.error("ResponseSynthesizer: Gemini call failed:", errorReason);

    finalResponse = buildSmartFallback(
      firstName,
      intentCategory,
      financialProfile,
      agentOutputs,
      userContext?.timeHorizon,
      userContext?.specificItem
    );
  }

  const trace: AgentTrace = {
    agent: "response_synthesizer",
    startedAt,
    durationMs: Date.now() - startedAt,
    status,
    reasoning: `Generated ${intentCategory.replace(/_/g, " ")} response from ${agentsUsed.length} specialized agent${agentsUsed.length !== 1 ? "s" : ""}.`,
    outputSummary: `${finalResponse.split(" ").length}-word advisor response • intent: ${intentCategory}`,
    geminiUsed,
    modelUsed,
    tokenCount,
    errorReason,
  };

  return { finalResponse, traces: [trace] };
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface FinancialProfile {
  monthlyIncome: number;
  monthlyExpenses: number;
  savingsCapacity: number;
  savingsRatePct: number;
  totalMonthlyEMI: number;
  freeCashAfterEMI: number;
  totalAccountBalance: number;
  idleSavings: number;
  hasActiveSIP: boolean;
  hasActiveFD: boolean;
  activeLoans: Array<{ type: string; emi: number; outstanding: number }>;
  activeGoals: Array<{ name: string; target: number; progress: number }>;
}

// ─── Synthesizer Prompt ───────────────────────────────────────────────────────

function buildSynthesizerPrompt(
  firstName: string,
  userQuery: string,
  intentCategory: IntentCategory,
  historyBlock: string,
  profile: FinancialProfile,
  agentOutputs: Record<string, unknown>,
  timeHorizon?: string,
  targetAmount?: number,
  specificItem?: string,
  isMultiGoal?: boolean
): string {
  const intentInstructions = buildIntentInstructions(intentCategory, profile, timeHorizon, targetAmount, specificItem);

  return `You are "Financial Twin" — ${firstName}'s personal AI financial advisor at SBI.
You speak like a senior, empathetic financial advisor: specific, calculated, and warm.
Always justify recommendations with EXACT numbers from the customer profile.

${historyBlock}
━━━ CUSTOMER'S QUESTION ━━━
"${userQuery}"
Intent: ${intentCategory.replace(/_/g, " ")}

━━━ CUSTOMER FINANCIAL PROFILE ━━━
Monthly salary: ₹${profile.monthlyIncome.toLocaleString()}
Monthly expenses: ₹${profile.monthlyExpenses.toLocaleString()} (${100 - profile.savingsRatePct}% of income)
Monthly savings: ₹${profile.savingsCapacity.toLocaleString()} (${profile.savingsRatePct}% savings rate)
Loan EMIs: ₹${profile.totalMonthlyEMI.toLocaleString()}/month
Free cash after all EMIs: ₹${profile.freeCashAfterEMI.toLocaleString()}/month
Total account balance: ₹${profile.totalAccountBalance.toLocaleString()}
Idle savings (non-current): ₹${profile.idleSavings.toLocaleString()}
Active SIP: ${profile.hasActiveSIP ? "Yes" : "No"} | Active FD: ${profile.hasActiveFD ? "Yes" : "No"}
${profile.activeLoans.length > 0 ? `Active loans: ${profile.activeLoans.map((l) => `${l.type} loan (EMI ₹${l.emi.toLocaleString()}, ₹${(l.outstanding / 100_000).toFixed(1)}L outstanding)`).join(", ")}` : "No active loans"}

━━━ SPECIALIZED AGENT ANALYSIS ━━━
${JSON.stringify(agentOutputs, null, 2)}

━━━ RESPONSE FORMAT ━━━
${intentInstructions}

━━━ NON-NEGOTIABLE RULES ━━━
1. Address ${firstName} by name in the FIRST sentence only — then use "you"
2. Use EXACT INR amounts from the profile — never vague statements like "some savings"
3. Show calculations: "20% of ₹${profile.monthlyIncome.toLocaleString()} = ₹${Math.round(profile.monthlyIncome * 0.2).toLocaleString()}/month"
4. Every recommendation must cite a specific number: "Since your X is Y, you can Z"
5. Sound warm and direct — like a trusted advisor who knows the customer personally
6. NEVER mention "agents", "analysis pipeline", "AI" or internal systems
7. NEVER give generic advice — every sentence must reference ${firstName}'s actual numbers
8. FORMAT: Use markdown. Use ## for section headers, **text** for key numbers/actions, - for bullet points.${isMultiGoal ? "\n9. This is a MULTI-GOAL query. Prioritize goals by urgency and create a phased roadmap." : ""}

Write the complete advisor response now:`;
}

// ─── Intent Instructions ──────────────────────────────────────────────────────

function buildIntentInstructions(
  intentCategory: IntentCategory,
  profile: FinancialProfile,
  timeHorizon?: string,
  targetAmount?: number,
  specificItem?: string
): string {
  const fmt = (n: number) => `₹${Math.round(n).toLocaleString()}`;

  switch (intentCategory) {
    case "saving_money":
      return `Use these EXACT section headers (##):
## Understanding
One sentence acknowledging they want to save more.

## Financial Summary
Current: savings ${fmt(profile.savingsCapacity)}/month (${profile.savingsRatePct}%) — benchmark is 20-30%. 2-3 lines with key numbers.

## Key Insights
From budget optimization data: list top 3 spending categories to cut with EXACT INR amounts. Format: "- Since your [category] expenses are ₹X/month (Y% of income), cutting 25% saves ₹Z/month"

## Recommended Actions
Numbered list: (1) which SIP to start and how much, (2) where to park idle savings, (3) top expense to cut.

## SBI Recommendations
SIP product + amount. FD if idle savings > ₹50k.

## Next Best Action
**Within 7 days:** [exact action with INR amount]`;

    case "house_purchase":
      return `Use these EXACT section headers (##):
## Understanding
One sentence acknowledging the ${timeHorizon ?? "3-year"} house goal.

## Financial Summary
Salary, savings capacity, existing EMIs — 2-3 lines.

## Home Loan Analysis
From home loan data: eligibility (5× income), target property value, 20% down payment required, gap from current savings, EMI at 8.5%.

## Investment Plan
Monthly SIP needed to build down payment in ${timeHorizon ?? "3 years"}, recommended instrument, projected corpus.

## SBI Recommendations
SBI Home Loan at 8.5%, eligibility amount, SBI SIP for down payment building.

## Next Best Action
**Start today:** "₹X/month SIP in [fund] to reach ₹Y down payment by [estimated month/year]"`;

    case "car_purchase":
      return `Use these EXACT section headers (##):
## Understanding
One sentence on the car purchase.

## Financial Summary
Income, savings rate, current EMI burden — 2 lines.

## Affordability Check
Budget ceiling = 10% annual income = ${fmt(profile.monthlyIncome * 1.2)}. From affordability data: verdict, months to save if waiting.

## Budget Impact
From spending impact data: new EMI, new total EMI, new savings rate. Classify as low/medium/high/critical impact.

## SBI Recommendations
SBI Car Loan at 9% p.a. — down payment %, EMI calculation.

## Next Best Action
Clear verdict: "Buy now with ₹X down" OR "Save ₹Y/month for Z months first"`;

    case "retirement_planning":
      return `Use these EXACT section headers (##):
## Understanding
Acknowledge retirement goal (include target age if mentioned).

## Retirement Picture
Required corpus (25× annual expenses), current trajectory from retirement advisor data, monthly SIP needed.

## Gap Analysis
Current savings capacity vs required SIP — specific gap in ₹/month. On track / behind / significantly behind.

## Investment Strategy
From risk assessment and investment data: equity/debt/liquid split with exact monthly amounts per instrument (Nifty 50, NPS, PPF).

## SBI Recommendations
NPS via SBI (80CCD(1B) benefit), SBI Equity SIP, PPF account.

## Next Best Action
**Start this month:** "₹X NPS + ₹Y Nifty Index SIP = ₹Z total monthly for ${timeHorizon ?? "20-year"} plan"`;

    case "investment_advice":
      return `Use these EXACT section headers (##):
## Understanding
One sentence on the investment question.

## Current Position
Idle savings: ${fmt(profile.idleSavings)} | Free cash/month: ${fmt(profile.freeCashAfterEMI)}.

## Investment Recommendations
From investment planning data: SIP amount and instrument, FD allocation, equity/debt/liquid %. Show 3yr and 5yr projections with numbers.

## SBI Recommendations
FD at 7.1% p.a., SBI SIP fund options with expected returns.

## Next Best Action
**This week:** "Invest ₹X in FD + ₹Y/month SIP in [fund]"`;

    case "expense_analysis":
    case "budget_planning":
      return `Use these EXACT section headers (##):
## Understanding
One sentence acknowledging they want to understand/plan their spending.

## Financial Summary
Income: ${fmt(profile.monthlyIncome)} | Expenses: ${fmt(profile.monthlyExpenses)} (${100 - profile.savingsRatePct}%) | Savings: ${fmt(profile.savingsCapacity)} (${profile.savingsRatePct}%) | EMIs: ${fmt(profile.totalMonthlyEMI)}

## Spending Analysis
From spending analysis data: top 5 categories with ₹ amounts and % of income. Flag overspend with benchmark comparison.

## Optimization Plan
From budget optimization data: which categories to cut, by how much, savings rate improvement from X% to Y%.

## Next Best Action
**This week:** "Reduce [top category] from ₹X to ₹Y by [specific practical tip]"`;

    case "loan_advice":
      return `Use these EXACT section headers (##):
## Understanding
One sentence on the loan query.

## Current Debt Picture
Existing EMIs: ${fmt(profile.totalMonthlyEMI)} (${Math.round((profile.totalMonthlyEMI / Math.max(1, profile.monthlyIncome)) * 100)}% of income) — safe limit is 40%.

## Loan Eligibility
From home loan and debt analysis data: how much they can borrow, EMI at what rate, impact on savings.

## Risk Assessment
DTI ratio, remaining borrowing capacity, caution flags if any.

## SBI Recommendations
Specific loan product, current rate, recommended tenure.

## Next Best Action
"Apply for ₹X loan" OR "Pay off [existing loan] first, then apply in X months"`;

    case "credit_card_advice":
      return `Use these EXACT section headers (##):
## Understanding
One sentence acknowledging the credit card concern.

## Debt Picture
From debt analysis: credit card spend, DTI ratio (X%), health label.

## Root Cause Analysis
From spending analysis: which categories are driving up the bill. Top 3 with amounts.

## Repayment Strategy
If consolidation saves money — show exact saving: "Convert to personal loan at 14% vs 36% CC rate = saves ₹X/year." Steps to pay down.

## SBI Recommendations
SBI Personal Loan for consolidation at 14% — EMI vs current CC interest.

## Next Best Action
**This month:** "Pay ₹X extra on CC + reduce [category] by ₹Y"`;

    case "insurance":
      return `Use these EXACT section headers (##):
## Understanding
One sentence on the insurance question.

## Why You Need It
Coverage needed = 10-12× annual income = ${fmt(profile.monthlyIncome * 12 * 10)}. Current status.

## Recommendations
Term insurance: cover amount, estimated annual premium. Health insurance: cover recommendation.

## SBI Recommendations
SBI Life term plan, health insurance — premium vs income ratio.

## Next Best Action
**Apply now:** ₹1 crore term plan, premium ~₹10,000-₹15,000/year at your income level`;

    case "emergency_fund":
      return `Use these EXACT section headers (##):
## Understanding
One sentence on the emergency fund goal.

## Current Status
Target (6× monthly expenses): ${fmt(profile.monthlyExpenses * 6)} | Current liquid: ${fmt(profile.idleSavings)} | Gap: **${fmt(Math.max(0, profile.monthlyExpenses * 6 - profile.idleSavings))}**

## Plan
Months to fill at current savings rate. Where to park it (SBI Sweep FD, liquid FD at 7.1%).

## SBI Recommendations
SBI Sweep FD — earns 7.1% while accessible within 24 hours.

## Next Best Action
**Transfer today:** "Move ₹X to SBI liquid FD as emergency fund seed"`;

    case "tax_saving":
      return `Use these EXACT section headers (##):
## Understanding
One sentence on the tax saving goal.

## Tax Saving Opportunities
80C limit: ₹1,50,000/year (₹12,500/month). 80CCD(1B) NPS: ₹50,000 additional. Total deduction potential: ₹2,00,000.

## Recommended Strategy
ELSS (80C): ₹12,500/month → saves ₹${Math.round(150000 * 0.20).toLocaleString()} in tax. NPS (80CCD(1B)): ₹4,167/month → saves ₹10,000 more. PPF: safe 7.1% returns.

## SBI Recommendations
SBI ELSS fund, NPS account, PPF account — with specific monthly amounts.

## Next Best Action
**This week:** "Start ₹12,500/month SBI ELSS SIP to exhaust 80C limit by March"`;

    case "purchase_advice":
      return `Use these EXACT section headers (##):
## Understanding
One sentence, friendly and non-judgmental about the ${specificItem ?? "item"} purchase.

## Affordability Check
From affordability data: cost, liquid savings, budget ceiling (10% annual income = ${fmt(profile.monthlyIncome * 1.2)}). Can afford now or timeline?

## Budget Impact
From spending impact data: if EMI needed, show new savings rate and impact level (low/medium/high/critical).

## Recommendation
Clear verdict: **yes now / yes with planning / stretch goal / not recommended** with specific reasoning.

## Next Best Action
If buying: "Pay ₹X from savings, rebuild over 3 months @ ₹Y/month"
If waiting: "Save ₹Y/month in liquid FD, ready in Z months"`;

    case "goal_planning":
      return `Use these EXACT section headers (##):
## Understanding
One sentence acknowledging they want to review financial goals.

## Goals Assessment
From goal plans data: for each goal — probability%, monthly required, months remaining. Flag at-risk goals.

## Investment Plan
From investment planning data: SIP needed, instrument, projected impact on goal probability.

## Key Risks
Which goals are most at risk and why.

## Next Best Action
**Increase SIP by ₹X today** to bring [most at-risk goal] probability from Y% to 90%+`;

    case "multi_goal_planning":
      return `This is a MULTI-GOAL planning request. Use these EXACT section headers (##):
## Financial Summary
2-3 sentences: income, savings rate, free cash, overall financial health score (good/moderate/needs work).

## Goals Assessment
For each detected goal, one bullet:
- **[Goal Name]**: Priority — High/Medium/Low | Timeline: X years | Monthly required: ₹X | Feasibility: Achievable/Challenging/Needs restructuring

## Prioritized Roadmap
Create 3 phases with specific actions and INR amounts:
**Phase 1 — Foundation (Month 1-3):** List 2-3 immediate actions with amounts
**Phase 2 — Growth (Month 4-12):** List 2-3 medium-term actions
**Phase 3 — Acceleration (Year 2+):** List 2-3 long-term actions

## Key Risks
2-3 risks with specific mitigation for this customer's situation.

## SBI Recommendations
Products mapped to each goal: [Goal] → [SBI Product] at [rate/amount].

## Next Best Action
**Do this within 7 days:** The single highest-impact action with exact INR amount.`;

    default:
      return `Use these EXACT section headers (##):
## Understanding
One sentence on the question.

## Financial Summary
Key metrics: income ${fmt(profile.monthlyIncome)}, savings ${profile.savingsRatePct}%, idle savings ${fmt(profile.idleSavings)}.

## Key Insights
Top 2-3 observations with specific numbers.

## Recommended Actions
2-3 specific, numbered, justified recommendations.

## Next Best Action
One clear immediate action with a specific INR amount.`;
  }
}

// ─── Smart Fallback ───────────────────────────────────────────────────────────

function buildSmartFallback(
  firstName: string,
  intentCategory: IntentCategory,
  profile: FinancialProfile,
  agentOutputs: {
    spendingAnalysis?: Array<{ category: string; amount: number; pctOfIncome: number; flag?: string }>;
    productRecommendations?: Array<{ product: string; title: string; rationale: string; priority: string }>;
    goalPlans?: Array<{ goalId: string; probability: number; monthlyRequired: number; monthsRemaining: number }>;
    homeLoan?: unknown;
    investmentPlan?: unknown;
    budgetOptimization?: unknown;
    retirement?: unknown;
    riskProfile?: unknown;
    affordability?: unknown;
    spendingImpact?: unknown;
    debtAnalysis?: unknown;
  },
  timeHorizon?: string,
  specificItem?: string
): string {
  const fmt = (n: number) => `₹${Math.round(n).toLocaleString()}`;

  switch (intentCategory) {
    case "saving_money": {
      const bo = agentOutputs.budgetOptimization as Record<string, unknown> | undefined;
      const totalSaving = typeof bo?.totalMonthlySavingsOpportunity === "number" ? bo.totalMonthlySavingsOpportunity : 0;
      const topCuts = Array.isArray(bo?.topCuts) ? (bo.topCuts as Array<{ category: string; savingsPerMonth: number; tip?: string }>) : [];
      const overspend = agentOutputs.spendingAnalysis?.filter((s) => s.flag === "overspend") ?? [];

      let r = `${firstName}, here's a concrete savings plan based on your actual spending.\n\n`;
      r += `## Financial Summary\n`;
      r += `- **Monthly income:** ${fmt(profile.monthlyIncome)} | **Savings:** ${fmt(profile.savingsCapacity)}/month (${profile.savingsRatePct}% — target is 20-30%)\n`;
      r += `- **Free cash after EMIs:** ${fmt(profile.freeCashAfterEMI)}/month | **Idle savings:** ${fmt(profile.idleSavings)}\n\n`;
      r += `## Key Insights\n`;
      if (topCuts.length > 0) {
        r += `Total monthly savings opportunity: **${fmt(totalSaving)}**\n`;
        topCuts.slice(0, 3).forEach((c) => {
          r += `- Since your **${c.category}** expenses are high, cutting them saves **${fmt(c.savingsPerMonth)}/month**${c.tip ? ` — ${c.tip}` : ""}\n`;
        });
      } else if (overspend.length > 0) {
        overspend.slice(0, 3).forEach((s) => {
          r += `- **${s.category}**: ${fmt(s.amount)}/month (${s.pctOfIncome}% of income) — cutting 25% saves **${fmt(Math.round(s.amount * 0.25))}/month**\n`;
        });
      }
      r += `\n## Recommended Actions\n`;
      r += `1. ${!profile.hasActiveSIP ? `Start **${fmt(Math.round(profile.savingsCapacity * 0.50))}/month SIP** in Nifty 50 Index Fund` : `Increase your existing SIP by ${fmt(Math.round(profile.savingsCapacity * 0.20))}/month`}\n`;
      if (profile.idleSavings > 50_000 && !profile.hasActiveFD) {
        r += `2. Move **${fmt(profile.idleSavings)} idle savings to FD** → earns **${fmt(Math.round(profile.idleSavings * 0.071))}/year** at 7.1%\n`;
      }
      r += `\n## SBI Recommendations\n`;
      r += `- **SBI SIP**: ${fmt(Math.round(profile.savingsCapacity * 0.5))}/month in SBI Nifty 50 Index Fund\n`;
      if (profile.idleSavings > 50_000) r += `- **SBI FD**: ${fmt(profile.idleSavings)} at 7.1% p.a. earns ${fmt(Math.round(profile.idleSavings * 0.071))}/year\n`;
      r += `\n## Next Best Action\n**Within 7 days:** Set up auto-debit for **${fmt(Math.round(profile.savingsCapacity * 0.5))} SIP** on your salary date.`;
      return r;
    }

    case "house_purchase": {
      const hl = agentOutputs.homeLoan as Record<string, unknown> | undefined;
      const ip = agentOutputs.investmentPlan as Record<string, unknown> | undefined;
      const eligibility = typeof hl?.eligibility === "number" ? hl.eligibility : Math.round(profile.monthlyIncome * 12 * 5);
      const downPayment = typeof hl?.downPayment === "number" ? hl.downPayment : Math.round(eligibility * 0.25);
      const emi = typeof hl?.emi === "number" ? hl.emi : Math.round((eligibility * 0.0075 * Math.pow(1.0075, 240)) / (Math.pow(1.0075, 240) - 1));
      const sipNeeded = typeof ip?.recommendedMonthlySIP === "number" ? ip.recommendedMonthlySIP : Math.round(downPayment / 36);
      const gap = Math.max(0, downPayment - profile.idleSavings);

      let r = `${firstName}, buying a house in ${timeHorizon ?? "3 years"} is achievable with the right plan.\n\n`;
      r += `## Financial Summary\n- **Salary:** ${fmt(profile.monthlyIncome)}/month | **Savings:** ${fmt(profile.savingsCapacity)}/month | **Existing savings:** ${fmt(profile.idleSavings)}\n\n`;
      r += `## Home Loan Analysis\n`;
      r += `- **Loan eligibility** (5× annual income): **${fmt(eligibility)}**\n`;
      r += `- **Down payment required** (20%): **${fmt(downPayment)}**\n`;
      r += `- Gap from current savings: **${fmt(gap)}**\n`;
      r += `- **EMI** (8.5% p.a., 20 years): **${fmt(emi)}/month**\n\n`;
      r += `## Investment Plan\n- Start **${fmt(sipNeeded)}/month SIP** in Balanced Advantage Fund\n\n`;
      r += `## SBI Recommendations\n- **SBI Home Loan**: 8.5% p.a., up to 30-year tenure\n- **SBI SIP**: ${fmt(sipNeeded)}/month for down payment\n\n`;
      r += `## Next Best Action\n**Start today:** Set up **${fmt(sipNeeded)}/month SIP** to build the down payment in ${timeHorizon ?? "3 years"}.`;
      return r;
    }

    case "retirement_planning": {
      const ret = agentOutputs.retirement as Record<string, unknown> | undefined;
      const risk = agentOutputs.riskProfile as Record<string, unknown> | undefined;
      const corpus = typeof ret?.requiredCorpus === "number" ? ret.requiredCorpus : Math.round(profile.monthlyExpenses * 12 * 25);
      const sipNeeded = typeof ret?.monthlySIPNeeded === "number" ? ret.monthlySIPNeeded : Math.round(corpus / (20 * 12));
      const gap = typeof ret?.monthlySIPGap === "number" ? ret.monthlySIPGap : Math.max(0, sipNeeded - profile.savingsCapacity);
      const years = typeof ret?.yearsToTarget === "number" ? ret.yearsToTarget : 20;
      const profileType = typeof risk?.riskProfile === "string" ? risk.riskProfile : "moderate";

      let r = `${firstName}, here's your complete retirement roadmap.\n\n`;
      r += `## Financial Summary\n- **Savings capacity:** ${fmt(profile.savingsCapacity)}/month | **Risk profile:** ${profileType} | **Years to retirement:** ${years}\n\n`;
      r += `## Retirement Picture\n`;
      r += `- **Required corpus** (25× annual expenses): **${fmt(corpus)}**\n`;
      r += `- **Monthly SIP needed** (12% p.a.): **${fmt(sipNeeded)}/month**\n`;
      r += gap > 0 ? `- **Gap to bridge:** ${fmt(gap)}/month\n\n` : `- Status: ✓ You're on track\n\n`;
      r += `## Investment Strategy (${profileType} profile)\n`;
      r += `- **Equity SIP** (Nifty 50): **${fmt(Math.round(sipNeeded * 0.60))}/month**\n`;
      r += `- **NPS** (80CCD(1B) benefit): **${fmt(Math.round(Math.min(sipNeeded * 0.20, 4167)))}/month**\n`;
      r += `- **PPF** (7.1% guaranteed): **${fmt(Math.round(Math.min(sipNeeded * 0.20, 12500)))}/month**\n\n`;
      r += `## SBI Recommendations\n- **SBI NPS Account**: Opens in-branch, tax benefit up to ₹50,000/year\n- **SBI Nifty 50 Index SIP**: ${fmt(Math.round(sipNeeded * 0.60))}/month\n\n`;
      r += `## Next Best Action\n**Start this month:** Open NPS account at SBI + set up **${fmt(Math.round(sipNeeded * 0.60))}/month equity SIP**.`;
      return r;
    }

    case "car_purchase": {
      const aff = agentOutputs.affordability as Record<string, unknown> | undefined;
      const imp = agentOutputs.spendingImpact as Record<string, unknown> | undefined;
      const cost = typeof aff?.estimatedCost === "number" ? aff.estimatedCost : Math.round(profile.monthlyIncome * 6);
      const verdict = typeof aff?.verdict === "string" ? aff.verdict : "yes_with_planning";
      const newEmi = typeof imp?.newMonthlyEmi === "number" ? imp.newMonthlyEmi : 0;
      const newRate = typeof imp?.newSavingsRate === "number" ? imp.newSavingsRate : profile.savingsRatePct;
      const impactLevel = typeof imp?.impactLevel === "string" ? imp.impactLevel : "medium";
      const months = typeof aff?.monthsToSave === "number" ? aff.monthsToSave : 12;

      let r = `${firstName}, here's my assessment on buying the car.\n\n`;
      r += `## Financial Summary\n- **Income:** ${fmt(profile.monthlyIncome)} | **Current EMIs:** ${fmt(profile.totalMonthlyEMI)}/month | **Free cash:** ${fmt(profile.freeCashAfterEMI)}/month\n\n`;
      r += `## Affordability Check\n`;
      r += `- **Estimated car cost:** ${fmt(cost)}\n`;
      r += `- **Verdict:** ${verdict === "yes_now" ? "✓ You can buy now" : verdict === "yes_with_planning" ? "⚠ Manageable with planning" : "✗ Not recommended yet"}\n\n`;
      r += `## Budget Impact (${impactLevel} impact)\n`;
      if (newEmi > 0) {
        r += `- **New car EMI:** ${fmt(newEmi)}/month\n`;
        r += `- **Savings rate after purchase:** ${newRate}% (currently ${profile.savingsRatePct}%)\n`;
      }
      r += `\n## SBI Recommendations\n- **SBI Car Loan**: 9% p.a., up to 7-year tenure\n\n`;
      r += `## Next Best Action\n`;
      r += verdict === "yes_now"
        ? `**Proceed:** Use **${fmt(Math.round(cost * 0.30))} from savings** as down payment and apply for SBI Car Loan.`
        : `**Save first:** Accumulate **${fmt(Math.round(profile.savingsCapacity * 0.70))}/month** in a dedicated liquid FD — ready in **${months} months**.`;
      return r;
    }

    case "purchase_advice": {
      const aff = agentOutputs.affordability as Record<string, unknown> | undefined;
      const imp = agentOutputs.spendingImpact as Record<string, unknown> | undefined;
      const item = specificItem ?? "this item";
      const cost = typeof aff?.estimatedCost === "number" ? aff.estimatedCost : 0;
      const verdict = typeof aff?.verdict === "string" ? aff.verdict : "yes_with_planning";
      const verdictReason = typeof aff?.verdictReason === "string" ? aff.verdictReason : "";
      const impactLevel = typeof imp?.impactLevel === "string" ? imp.impactLevel : "medium";
      const monthsToSave = typeof aff?.monthsToSave === "number" ? aff.monthsToSave : 3;

      let r = `${firstName}, here's my honest take on buying the ${item}.\n\n`;
      r += `## Affordability Check\n`;
      r += `- **Cost:** ${fmt(cost)} | **Your liquid savings:** ${fmt(profile.idleSavings)}\n`;
      r += `- **Budget ceiling** (10% of annual income): ${fmt(profile.monthlyIncome * 1.2)}\n`;
      r += `- **Verdict:** **${verdict.replace(/_/g, " ").toUpperCase()}** — ${verdictReason || (verdict === "yes_now" ? "You can comfortably afford this" : "Possible but will impact your savings")}\n\n`;
      r += `## Budget Impact\n- **Impact level:** ${impactLevel.charAt(0).toUpperCase() + impactLevel.slice(1)}\n\n`;
      r += `## Next Best Action\n`;
      r += verdict === "yes_now"
        ? `**Go ahead:** Pay ${fmt(cost)} from savings, then rebuild by setting aside **${fmt(Math.round(cost / 3))}/month** for the next 3 months.`
        : `**Save first:** Set aside **${fmt(Math.round(profile.freeCashAfterEMI * 0.5))}/month** in a dedicated liquid FD — you'll be ready in **${monthsToSave} months**.`;
      return r;
    }

    case "credit_card_advice": {
      const debt = agentOutputs.debtAnalysis as Record<string, unknown> | undefined;
      const dtiRatio = typeof debt?.dtiRatio === "number" ? debt.dtiRatio : 0;
      const saving = typeof debt?.consolidationSavingPerYear === "number" ? debt.consolidationSavingPerYear : 0;
      const highRateDebt = typeof debt?.highestRateDebt === "string" ? debt.highestRateDebt : "";
      const topCats = agentOutputs.spendingAnalysis?.slice(0, 3) ?? [];

      let r = `${firstName}, let's address your rising credit card bill.\n\n`;
      r += `## Financial Summary\n- **Total EMIs:** ${fmt(profile.totalMonthlyEMI)}/month (DTI: ${dtiRatio}%)\n`;
      if (highRateDebt) r += `- **Highest-rate debt:** ${highRateDebt}\n`;
      r += `\n## Key Insights\n`;
      if (saving > 0) r += `- **Consolidation saves ${fmt(saving)}/year:** Convert CC debt (36% p.a.) to SBI Personal Loan (14% p.a.)\n`;
      topCats.forEach((c) => {
        r += `- **${c.category}**: ${fmt(c.amount)}/month (${c.pctOfIncome}% of income)${c.flag === "overspend" ? " — overspending ⚠" : ""}\n`;
      });
      r += `\n## SBI Recommendations\n`;
      if (saving > 0) r += `- **SBI Personal Loan** at 14% vs CC's 36% — saves ${fmt(saving)}/year\n`;
      r += `\n## Next Best Action\n**This month:** Pay **${fmt(Math.round(profile.savingsCapacity * 0.60))}/month** extra on your credit card outstanding while cutting your top spending category by 20%.`;
      return r;
    }

    case "expense_analysis":
    case "budget_planning": {
      const bo = agentOutputs.budgetOptimization as Record<string, unknown> | undefined;
      const totalSaving = typeof bo?.totalMonthlySavingsOpportunity === "number" ? bo.totalMonthlySavingsOpportunity : 0;
      const topSpend = agentOutputs.spendingAnalysis?.slice(0, 5) ?? [];

      let r = `${firstName}, here's your complete budget breakdown.\n\n`;
      r += `## Financial Summary\n`;
      r += `- **Income:** ${fmt(profile.monthlyIncome)} | **Expenses:** ${fmt(profile.monthlyExpenses)} (${100 - profile.savingsRatePct}%) | **Savings:** ${fmt(profile.savingsCapacity)} (${profile.savingsRatePct}%)\n`;
      r += `- **Loan EMIs:** ${fmt(profile.totalMonthlyEMI)}/month | **Free cash after EMIs:** ${fmt(profile.freeCashAfterEMI)}\n\n`;
      if (topSpend.length > 0) {
        r += `## Spending Analysis\n`;
        topSpend.forEach((s) => {
          r += `- **${s.category}**: ${fmt(s.amount)}/month (${s.pctOfIncome}% of income)${s.flag === "overspend" ? " — **overspend ⚠**" : " — on track ✓"}\n`;
        });
        r += `\n`;
      }
      if (totalSaving > 0) {
        r += `## Key Insights\n- Total optimization potential: **${fmt(totalSaving)}/month** — savings rate improves from ${profile.savingsRatePct}% to ~${profile.savingsRatePct + Math.round((totalSaving / profile.monthlyIncome) * 100)}%\n\n`;
      }
      r += `## Next Best Action\n**This week:** Set a monthly spending cap on your top 2 categories and track weekly via your SBI app.`;
      return r;
    }

    case "emergency_fund": {
      const target = profile.monthlyExpenses * 6;
      const gap = Math.max(0, target - profile.idleSavings);
      const months = profile.savingsCapacity > 0 ? Math.ceil(gap / (profile.savingsCapacity * 0.5)) : 999;

      let r = `${firstName}, let's build your financial safety net.\n\n`;
      r += `## Financial Summary\n- **Target** (6× monthly expenses): **${fmt(target)}**\n- **Current liquid savings:** ${fmt(profile.idleSavings)}\n- **Gap to fill:** **${fmt(gap)}**\n- **Time to complete:** **${months < 100 ? `${months} months` : "Requires savings increase"}**\n\n`;
      r += `## Recommended Actions\n1. Allocate **${fmt(Math.round(profile.savingsCapacity * 0.5))}/month** to emergency fund\n2. Park in **SBI Sweep FD** at 7.1% — accessible within 24 hours\n\n`;
      r += `## SBI Recommendations\n- **SBI Sweep FD**: 7.1% p.a., instant liquidity\n\n`;
      r += `## Next Best Action\n**Transfer today:** Move **${fmt(Math.round(Math.min(profile.idleSavings, target * 0.5)))}** to SBI liquid FD as your emergency fund foundation.`;
      return r;
    }

    case "tax_saving": {
      const monthly80C = 12_500;
      const tax20pct = Math.round(150_000 * 0.20);

      let r = `${firstName}, here's how to maximize your legal tax savings.\n\n`;
      r += `## Financial Summary\n- **80C deduction limit:** ₹1,50,000/year (₹12,500/month)\n- **80CCD(1B) NPS bonus:** ₹50,000 additional\n- **Total potential deduction:** ₹2,00,000/year\n\n`;
      r += `## Recommended Actions\n1. **ELSS (80C):** ${fmt(monthly80C)}/month → saves **₹${tax20pct.toLocaleString()} in tax**\n2. **NPS (80CCD(1B)):** ${fmt(4_167)}/month → saves **₹10,000 more** in tax\n3. **PPF:** Safe 7.1% guaranteed return — EEE tax status\n\n`;
      r += `## SBI Recommendations\n- **SBI ELSS Fund**: ${fmt(monthly80C)}/month, 3-year lock-in\n- **SBI NPS Account**: Opens in-branch, ₹50,000 extra deduction\n- **SBI PPF Account**: ₹4,167/month, 7.1% guaranteed\n\n`;
      r += `## Next Best Action\n**This week:** Open SBI ELSS account and start **₹12,500/month SIP** — saves **₹${tax20pct.toLocaleString()}** in taxes this financial year.`;
      return r;
    }

    case "multi_goal_planning": {
      const bo = agentOutputs.budgetOptimization as Record<string, unknown> | undefined;
      const ret = agentOutputs.retirement as Record<string, unknown> | undefined;
      const ip = agentOutputs.investmentPlan as Record<string, unknown> | undefined;
      const risk = agentOutputs.riskProfile as Record<string, unknown> | undefined;

      const retCorpus = typeof ret?.requiredCorpus === "number" ? ret.requiredCorpus : Math.round(profile.monthlyExpenses * 12 * 25);
      const retSIP = typeof ret?.monthlySIPNeeded === "number" ? ret.monthlySIPNeeded : Math.round(retCorpus / (20 * 12));
      const emergTarget = profile.monthlyExpenses * 6;
      const emergGap = Math.max(0, emergTarget - profile.idleSavings);
      const totalSaving = typeof bo?.totalMonthlySavingsOpportunity === "number" ? bo.totalMonthlySavingsOpportunity : 0;
      const sipAmount = typeof ip?.recommendedMonthlySIP === "number" ? ip.recommendedMonthlySIP : Math.round(profile.freeCashAfterEMI * 0.5);
      const profileType = typeof risk?.riskProfile === "string" ? risk.riskProfile : "moderate";
      const freeCash = profile.freeCashAfterEMI;

      const phase1SIP = Math.round(Math.min(freeCash * 0.30, retSIP * 0.50));
      const phase1Emerg = Math.round(Math.min(freeCash * 0.30, emergGap / 3));
      const phase2SIP = Math.round(Math.min(freeCash * 0.50, retSIP));

      let r = `${firstName}, here's your comprehensive financial roadmap covering all your goals.\n\n`;
      r += `## Financial Summary\n`;
      r += `- **Monthly income:** ${fmt(profile.monthlyIncome)} | **Savings capacity:** ${fmt(profile.savingsCapacity)}/month (${profile.savingsRatePct}%)\n`;
      r += `- **Free cash after EMIs:** **${fmt(freeCash)}/month** — this is your monthly investment budget\n`;
      r += `- **Risk profile:** ${profileType} | **Overall health:** ${profile.savingsRatePct >= 20 ? "Good" : profile.savingsRatePct >= 10 ? "Moderate" : "Needs attention"}\n\n`;
      r += `## Goals Assessment\n`;
      r += `- **Emergency Fund** — Priority: High | Target: ${fmt(emergTarget)} | Gap: ${fmt(emergGap)} | Timeline: ${emergGap > 0 ? `${Math.ceil(emergGap / (freeCash * 0.3))} months` : "Complete ✓"}\n`;
      r += `- **Investments/Wealth** — Priority: High | SIP needed: ${fmt(sipAmount)}/month | 5yr projection: ${fmt(Math.round(sipAmount * 82))}\n`;
      r += `- **Retirement** — Priority: Medium | Corpus needed: ${fmt(retCorpus)} | Monthly SIP: ${fmt(retSIP)} | Gap: ${fmt(Math.max(0, retSIP - profile.savingsCapacity))}/month\n\n`;
      r += `## Prioritized Roadmap\n`;
      r += `**Phase 1 — Foundation (Month 1-3)**\n`;
      r += `- Build emergency fund: allocate **${fmt(phase1Emerg)}/month** to SBI liquid FD\n`;
      r += `- Start first SIP: **${fmt(phase1SIP)}/month** in Nifty 50 Index Fund\n`;
      if (totalSaving > 0) r += `- Reduce discretionary spending to free up **${fmt(totalSaving)}/month** more\n`;
      r += `\n**Phase 2 — Growth (Month 4-12)**\n`;
      r += `- Increase SIP to **${fmt(phase2SIP)}/month** once emergency fund is built\n`;
      r += `- Open NPS account: **${fmt(Math.min(4167, Math.round(freeCash * 0.10)))}/month** for 80CCD(1B) tax benefit\n`;
      r += `- Start PPF: **${fmt(Math.min(12500, Math.round(freeCash * 0.10)))}/month** for guaranteed 7.1% returns\n\n`;
      r += `**Phase 3 — Acceleration (Year 2+)**\n`;
      r += `- Scale SIP to **${fmt(retSIP)}/month** to fully fund retirement target\n`;
      r += `- Review and increase investment allocation annually with salary increments\n\n`;
      r += `## Key Risks\n`;
      r += `- **Over-committing early:** Start with Phase 1 amounts; don't stretch to Phase 3 allocations until Phase 1 is complete\n`;
      r += `- **Missing emergency fund:** Without ${fmt(emergTarget)} in liquid savings, any crisis forces you to break investments\n`;
      r += `- **Single asset class:** Diversify across equity (SIP), debt (PPF/FD), and tax-advantaged (NPS) instruments\n\n`;
      r += `## SBI Recommendations\n`;
      r += `- **SBI Sweep FD**: Emergency fund at 7.1% p.a. — instant access\n`;
      r += `- **SBI Nifty 50 SIP**: ${fmt(phase1SIP)}/month, growing to ${fmt(phase2SIP)}/month\n`;
      r += `- **SBI NPS Account**: ${fmt(Math.min(4167, Math.round(freeCash * 0.10)))}/month — tax savings + retirement\n\n`;
      r += `## Next Best Action\n**Do this within 7 days:** Open an SBI Sweep FD and start a **${fmt(phase1SIP)}/month SIP** in Nifty 50 — these two actions alone put you on the path to all your goals simultaneously.`;
      return r;
    }

    default: {
      const topRec = agentOutputs.productRecommendations?.[0];
      let r = `${firstName}, here's a summary of your financial health.\n\n`;
      r += `## Financial Summary\n- **Monthly savings:** ${fmt(profile.savingsCapacity)}/month (${profile.savingsRatePct}% rate)\n- **Idle savings:** ${fmt(profile.idleSavings)} | **Free cash after EMIs:** ${fmt(profile.freeCashAfterEMI)}\n\n`;
      if (topRec) {
        r += `## Key Insights\n- ${topRec.title} — ${topRec.rationale}\n\n`;
      }
      r += `## Next Best Action\n**Ask me about a specific goal** — saving more, buying a house/car, retirement, or investments — for a detailed personalized plan.`;
      return r;
    }
  }
}
