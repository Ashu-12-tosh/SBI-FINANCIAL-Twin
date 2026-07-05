import type { AgentGraphState, AgentTrace } from "@/types/agent";
import { bucketByMonth, categoryBreakdown } from "@/lib/utils/financeMath";
import { generateJSON } from "@/lib/gemini/client";

interface GeminiDebtResult {
  reasoning: string;
  dtiRatio: number;
  dtiHealthLabel: "healthy" | "manageable" | "elevated" | "critical";
  totalOutstanding: number;
  highestRateDebt: string;
  consolidationSavingPerYear: number;
  repaymentMonths: number;
  creditCardSpend: number;
  recommendation: string;
  priorityAction: string;
}

export async function debtAnalysisAgent(
  state: AgentGraphState
): Promise<Partial<AgentGraphState>> {
  const startedAt = Date.now();
  const { snapshot, userContext, userQuery } = state;

  const monthlyBuckets = bucketByMonth(snapshot.transactions, 3);
  const avgMonthlyIncome =
    monthlyBuckets.reduce((s, b) => s + b.income, 0) / Math.max(1, monthlyBuckets.length);
  const avgMonthlyExpenses =
    monthlyBuckets.reduce((s, b) => s + b.expenses, 0) / Math.max(1, monthlyBuckets.length);

  const totalEMI = snapshot.loans.reduce((sum, l) => sum + l.emi, 0);
  const totalOutstanding = snapshot.loans.reduce((sum, l) => sum + l.outstanding, 0);
  const dtiRatio = avgMonthlyIncome > 0 ? Math.round((totalEMI / avgMonthlyIncome) * 100) : 0;

  const dtiHealthLabel: GeminiDebtResult["dtiHealthLabel"] =
    dtiRatio <= 20 ? "healthy" :
    dtiRatio <= 35 ? "manageable" :
    dtiRatio <= 50 ? "elevated" :
    "critical";

  const breakdown = categoryBreakdown(snapshot.transactions);
  const creditCardCategory = breakdown.find((c) => c.category.toLowerCase().includes("credit"));
  const creditCardSpend = creditCardCategory?.amount ?? 0;

  const personalLoans = snapshot.loans.filter((l) =>
    l.type === "personal" || l.type === "auto" || l.type === "education"
  );
  const homeLoan = snapshot.loans.find((l) => l.type === "home");

  let highestRateDebt = "No high-interest debt detected";
  let consolidationSavingPerYear = 0;

  if (creditCardSpend > 0) {
    const estimatedCCDebt = creditCardSpend * 3;
    const ccInterestAnnual = Math.round(estimatedCCDebt * 0.36);
    const plInterestAnnual = Math.round(estimatedCCDebt * 0.14);
    consolidationSavingPerYear = ccInterestAnnual - plInterestAnnual;
    highestRateDebt = `Credit card spend ₹${creditCardSpend.toLocaleString()}/month at ~36% p.a.`;
  } else if (personalLoans.length > 0) {
    const totalPersonal = personalLoans.reduce((s, l) => s + l.outstanding, 0);
    highestRateDebt = `Personal loan ₹${totalPersonal.toLocaleString()} outstanding at ~14% p.a.`;
  } else if (homeLoan) {
    highestRateDebt = `Home loan ₹${homeLoan.outstanding.toLocaleString()} at ~8.5% p.a. (low rate, no action needed)`;
  }

  const savingsCapacity = Math.max(0, avgMonthlyIncome - avgMonthlyExpenses - totalEMI);
  const repaymentMonths = savingsCapacity > 0
    ? Math.ceil(totalOutstanding / savingsCapacity)
    : 999;

  const firstName = snapshot.user.name.split(" ")[0];
  const fallbackResult: GeminiDebtResult = {
    reasoning: dtiRatio <= 20
      ? `${firstName}'s debt load is healthy at ${dtiRatio}% DTI — well under the 40% safe threshold.`
      : `${firstName}'s debt load is ${dtiHealthLabel} at ${dtiRatio}% DTI — ${dtiRatio > 40 ? "exceeds" : "approaching"} the safe 40% limit.`,
    dtiRatio,
    dtiHealthLabel,
    totalOutstanding,
    highestRateDebt,
    consolidationSavingPerYear,
    repaymentMonths: Math.min(repaymentMonths, 360),
    creditCardSpend,
    recommendation: dtiRatio > 40
      ? `Prioritize debt repayment — your EMI burden (${dtiRatio}% of income) is above safe limits.`
      : consolidationSavingPerYear > 0
      ? `Convert CC debt to personal loan at 14% vs 36% — saves ₹${consolidationSavingPerYear.toLocaleString()}/year in interest.`
      : `Debt health is good. Maintain current repayment schedule.`,
    priorityAction: creditCardSpend > avgMonthlyExpenses * 0.20
      ? `Reduce CC usage — currently ₹${creditCardSpend.toLocaleString()}/month (${Math.round((creditCardSpend / avgMonthlyExpenses) * 100)}% of expenses).`
      : `Keep EMI payments on time to maintain credit score.`,
  };

  let result = fallbackResult;
  let status: AgentTrace["status"] = "fallback";
  let geminiUsed = false;
  let modelUsed: string | undefined;
  let tokenCount: number | undefined;
  let errorReason: string | undefined;

  try {
    const { result: geminiResult, meta } = await generateJSON<GeminiDebtResult>(
      `You are a debt management specialist for "${firstName}", an SBI customer in India.
${userQuery ? `Customer's question: "${userQuery}"` : ""}

Customer debt profile:
- Monthly income: ₹${Math.round(avgMonthlyIncome).toLocaleString("en-IN")}
- Total monthly EMIs: ₹${totalEMI.toLocaleString("en-IN")} (${dtiRatio}% of income)
- Total outstanding debt: ₹${totalOutstanding.toLocaleString("en-IN")}
- Monthly credit card spend: ₹${creditCardSpend.toLocaleString("en-IN")}
- Active loans: ${snapshot.loans.map(l => `${l.type} EMI ₹${l.emi.toLocaleString()} outstanding ₹${l.outstanding.toLocaleString()}`).join("; ") || "None"}
- DTI health: ${dtiHealthLabel}
- Highest rate debt: ${highestRateDebt}
- Consolidation potential: ₹${consolidationSavingPerYear.toLocaleString("en-IN")}/year

Return ONLY valid JSON:
{
  "reasoning": "1 sentence on debt health",
  "dtiRatio": ${dtiRatio},
  "dtiHealthLabel": "${dtiHealthLabel}",
  "totalOutstanding": ${totalOutstanding},
  "highestRateDebt": "${highestRateDebt}",
  "consolidationSavingPerYear": ${consolidationSavingPerYear},
  "repaymentMonths": ${Math.min(repaymentMonths, 360)},
  "creditCardSpend": ${creditCardSpend},
  "recommendation": "specific advice",
  "priorityAction": "most important immediate action"
}`
    );
    if (geminiResult.reasoning) {
      result = { ...fallbackResult, ...geminiResult };
      status = "success";
      geminiUsed = true;
      modelUsed = meta.modelUsed;
      tokenCount = meta.tokenCount;
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    errorReason = message.includes("quota") || message.includes("429")
      ? "Gemini quota exceeded — using rule-based debt analysis"
      : `Gemini error: ${message.slice(0, 120)}`;
    console.error("DebtAnalysisAgent: Gemini failed:", errorReason);
  }

  const dtiEmoji = { healthy: "✅", manageable: "🟡", elevated: "🟠", critical: "🔴" }[result.dtiHealthLabel];
  const trace: AgentTrace = {
    agent: "debt_analysis",
    startedAt,
    durationMs: Date.now() - startedAt,
    status,
    reasoning: result.reasoning,
    outputSummary: `${dtiEmoji} DTI ${result.dtiRatio}% (${result.dtiHealthLabel}) • Outstanding ₹${(result.totalOutstanding / 100_000).toFixed(1)}L • ${result.consolidationSavingPerYear > 0 ? `Consolidation saves ₹${result.consolidationSavingPerYear.toLocaleString()}/yr` : "No consolidation needed"}`,
    geminiUsed,
    modelUsed,
    tokenCount,
    errorReason,
  };

  return {
    agentData: { debtAnalysis: result },
    traces: [trace],
  };
}
