import type { AgentGraphState, AgentTrace } from "@/types/agent";
import { bucketByMonth, categoryBreakdown } from "@/lib/utils/financeMath";
import { generateJSON } from "@/lib/gemini/client";

interface BudgetCut {
  category: string;
  currentSpend: number;
  targetSpend: number;
  savingsPerMonth: number;
  tip?: string;
}

interface GeminiBudgetResult {
  reasoning: string;
  topCuts: BudgetCut[];
  totalMonthlySavingsOpportunity: number;
  optimizedSavingsRate: number;
}

export async function budgetOptimizationAgent(
  state: AgentGraphState
): Promise<Partial<AgentGraphState>> {
  const startedAt = Date.now();
  const { snapshot } = state;

  const monthlyBuckets = bucketByMonth(snapshot.transactions, 3);
  const avgMonthlyIncome =
    monthlyBuckets.reduce((s, b) => s + b.income, 0) / Math.max(1, monthlyBuckets.length);
  const avgMonthlyExpenses =
    monthlyBuckets.reduce((s, b) => s + b.expenses, 0) / Math.max(1, monthlyBuckets.length);

  const breakdown = categoryBreakdown(snapshot.transactions);
  const discretionary = breakdown.filter((c) =>
    ["food", "shopping", "entertainment", "subscriptions", "dining", "travel", "clothing", "leisure"].includes(
      c.category.toLowerCase()
    )
  );

  const totalEMI = snapshot.loans.reduce((sum, l) => sum + l.emi, 0);
  const currentSavings = avgMonthlyIncome - avgMonthlyExpenses;
  const currentSavingsRate = avgMonthlyIncome > 0 ? Math.round((currentSavings / avgMonthlyIncome) * 100) : 0;

  // Compute cuts: 20-30% reduction on discretionary categories
  const topCuts: BudgetCut[] = discretionary
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 4)
    .map((c) => {
      const cutPct = c.amount > 5000 ? 0.25 : 0.20;
      const savingsPerMonth = Math.round(c.amount * cutPct);
      return {
        category: c.category,
        currentSpend: Math.round(c.amount),
        targetSpend: Math.round(c.amount * (1 - cutPct)),
        savingsPerMonth,
        tip: c.category.toLowerCase().includes("food")
          ? "Cook at home 3x more per week"
          : c.category.toLowerCase().includes("shopping")
          ? "Set a monthly shopping budget cap"
          : c.category.toLowerCase().includes("entertainment")
          ? "Use streaming bundles instead of individual subscriptions"
          : undefined,
      };
    });

  const totalMonthlySavingsOpportunity = topCuts.reduce((s, c) => s + c.savingsPerMonth, 0);
  const optimizedSavingsRate = avgMonthlyIncome > 0
    ? Math.round(((currentSavings + totalMonthlySavingsOpportunity) / avgMonthlyIncome) * 100)
    : 0;

  const fallbackResult: GeminiBudgetResult = {
    reasoning: `${snapshot.user.name.split(" ")[0]} can save ${totalMonthlySavingsOpportunity.toLocaleString("en-IN")} more per month by cutting discretionary spending.`,
    topCuts,
    totalMonthlySavingsOpportunity,
    optimizedSavingsRate,
  };

  let result = fallbackResult;
  let status: AgentTrace["status"] = "fallback";
  let geminiUsed = false;
  let modelUsed: string | undefined;
  let tokenCount: number | undefined;
  let errorReason: string | undefined;

  try {
    const { result: geminiResult, meta } = await generateJSON<GeminiBudgetResult>(
      `You are a budget optimization specialist for an SBI banking customer in India.

Customer budget:
- Monthly income: ₹${Math.round(avgMonthlyIncome).toLocaleString("en-IN")}
- Monthly expenses: ₹${Math.round(avgMonthlyExpenses).toLocaleString("en-IN")}
- Current savings rate: ${currentSavingsRate}%
- Monthly EMIs: ₹${totalEMI.toLocaleString("en-IN")}
- Discretionary categories: ${JSON.stringify(discretionary.slice(0, 6))}

Identify top 3-4 categories to cut and compute realistic savings.

Return ONLY valid JSON:
{
  "reasoning": "1 sentence on biggest opportunity",
  "topCuts": [
    { "category": "food", "currentSpend": 12000, "targetSpend": 9000, "savingsPerMonth": 3000, "tip": "Cook at home more" }
  ],
  "totalMonthlySavingsOpportunity": 5000,
  "optimizedSavingsRate": 40
}`
    );
    if (geminiResult.topCuts?.length > 0) {
      result = { ...fallbackResult, ...geminiResult };
      status = "success";
      geminiUsed = true;
      modelUsed = meta.modelUsed;
      tokenCount = meta.tokenCount;
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    errorReason = message.includes("quota") || message.includes("429")
      ? "Gemini quota exceeded — using rule-based budget optimization"
      : `Gemini error: ${message.slice(0, 120)}`;
    console.error("BudgetOptimizationAgent: Gemini failed:", errorReason);
  }

  const trace: AgentTrace = {
    agent: "budget_optimization",
    startedAt,
    durationMs: Date.now() - startedAt,
    status,
    reasoning: result.reasoning,
    outputSummary: `₹${result.totalMonthlySavingsOpportunity.toLocaleString()}/mo savings opportunity • ${result.topCuts.length} cuts identified • rate: ${currentSavingsRate}%→${result.optimizedSavingsRate}%`,
    geminiUsed,
    modelUsed,
    tokenCount,
    errorReason,
  };

  return {
    agentData: { budgetOptimization: result },
    traces: [trace],
  };
}
