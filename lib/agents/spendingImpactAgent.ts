import type { AgentGraphState, AgentTrace } from "@/types/agent";
import { bucketByMonth } from "@/lib/utils/financeMath";
import { generateJSON } from "@/lib/gemini/client";

interface GeminiSpendingImpactResult {
  reasoning: string;
  purchaseCost: number;
  newMonthlyEmi: number;
  newSavingsRate: number;
  savingsRateDrop: number;
  impactLevel: "low" | "medium" | "high" | "critical";
  recommendation: string;
}

function estimatePurchaseCost(item: string | undefined, monthlyIncome: number): number {
  if (!item) return Math.round(monthlyIncome * 3);
  const i = item.toLowerCase();
  if (i.includes("iphone") || i.includes("iphone 16") || i.includes("iphone 15")) return 120_000;
  if (i.includes("samsung") && i.includes("ultra")) return 130_000;
  if (i.includes("macbook")) return 150_000;
  if (i.includes("laptop")) return 80_000;
  if (i.includes("tv")) return 60_000;
  if (i.includes("washing machine")) return 40_000;
  if (i.includes("fridge") || i.includes("refrigerator")) return 45_000;
  if (i.includes("ac") || i.includes("air conditioner")) return 45_000;
  if (i.includes("vacation") || i.includes("trip")) return 80_000;
  if (i.includes("phone") || i.includes("smartphone")) return 50_000;
  return Math.round(monthlyIncome * 2);
}

function calculateEMI(principal: number, annualRate: number, months: number): number {
  const r = annualRate / 12 / 100;
  return Math.round((principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1));
}

export async function spendingImpactAgent(
  state: AgentGraphState
): Promise<Partial<AgentGraphState>> {
  const startedAt = Date.now();
  const { snapshot, userContext } = state;

  const monthlyBuckets = bucketByMonth(snapshot.transactions, 3);
  const avgMonthlyIncome =
    monthlyBuckets.reduce((s, b) => s + b.income, 0) / Math.max(1, monthlyBuckets.length);
  const avgMonthlyExpenses =
    monthlyBuckets.reduce((s, b) => s + b.expenses, 0) / Math.max(1, monthlyBuckets.length);
  const totalEMI = snapshot.loans.reduce((sum, l) => sum + l.emi, 0);

  const currentSavingsRate = avgMonthlyIncome > 0
    ? Math.round(((avgMonthlyIncome - avgMonthlyExpenses) / avgMonthlyIncome) * 100)
    : 0;

  const purchaseCost = userContext?.targetAmount ?? estimatePurchaseCost(userContext?.specificItem, avgMonthlyIncome);

  // For large purchases (car, appliance ≥2L), model as EMI loan
  let newMonthlyEmi = 0;
  if (purchaseCost >= 200_000) {
    // 70% loan, 30% down payment, 9% p.a., 5 years
    newMonthlyEmi = calculateEMI(Math.round(purchaseCost * 0.70), 9, 60);
  } else if (purchaseCost >= 10_000) {
    // 18% credit card EMI for 12 months
    newMonthlyEmi = calculateEMI(purchaseCost, 18, 12);
  }

  const newTotalEMI = totalEMI + newMonthlyEmi;
  const newExpenses = avgMonthlyExpenses + newMonthlyEmi;
  const newSavingsRate = avgMonthlyIncome > 0
    ? Math.round(((avgMonthlyIncome - newExpenses) / avgMonthlyIncome) * 100)
    : 0;
  const savingsRateDrop = currentSavingsRate - newSavingsRate;

  const impactLevel: GeminiSpendingImpactResult["impactLevel"] =
    newTotalEMI > avgMonthlyIncome * 0.5 ? "critical" :
    savingsRateDrop >= 15 ? "high" :
    savingsRateDrop >= 8 ? "medium" :
    "low";

  const fallbackResult: GeminiSpendingImpactResult = {
    reasoning: `Buying ${userContext?.specificItem ?? "this item"} (₹${purchaseCost.toLocaleString()}) ${newMonthlyEmi > 0 ? `adds ₹${newMonthlyEmi.toLocaleString()}/month EMI, dropping` : "drops"} savings rate from ${currentSavingsRate}% to ${newSavingsRate}% — ${impactLevel} impact.`,
    purchaseCost,
    newMonthlyEmi,
    newSavingsRate,
    savingsRateDrop,
    impactLevel,
    recommendation: impactLevel === "critical" || impactLevel === "high"
      ? `This purchase significantly impacts your finances. Consider delaying or saving up first.`
      : `Manageable impact. Ensure you maintain your emergency fund after this purchase.`,
  };

  let result = fallbackResult;
  let status: AgentTrace["status"] = "fallback";
  let geminiUsed = false;
  let modelUsed: string | undefined;
  let tokenCount: number | undefined;
  let errorReason: string | undefined;

  try {
    const { result: geminiResult, meta } = await generateJSON<GeminiSpendingImpactResult>(
      `You are a spending impact analyst for SBI customers in India.

Purchase details:
- Item: ${userContext?.specificItem ?? "unspecified"}
- Cost: ₹${purchaseCost.toLocaleString("en-IN")}
- Current savings rate: ${currentSavingsRate}%
- New EMI if financed: ₹${newMonthlyEmi.toLocaleString("en-IN")}/month
- New savings rate after purchase: ${newSavingsRate}%
- Savings rate drop: ${savingsRateDrop} percentage points
- Impact level: ${impactLevel}

Return ONLY valid JSON:
{
  "reasoning": "1 sentence on purchase impact",
  "purchaseCost": ${purchaseCost},
  "newMonthlyEmi": ${newMonthlyEmi},
  "newSavingsRate": ${newSavingsRate},
  "savingsRateDrop": ${savingsRateDrop},
  "impactLevel": "${impactLevel}",
  "recommendation": "specific advice on whether to proceed"
}`
    );
    if (geminiResult.impactLevel) {
      result = { ...fallbackResult, ...geminiResult };
      status = "success";
      geminiUsed = true;
      modelUsed = meta.modelUsed;
      tokenCount = meta.tokenCount;
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    errorReason = message.includes("quota") || message.includes("429")
      ? "Gemini quota exceeded — using computed spending impact"
      : `Gemini error: ${message.slice(0, 120)}`;
    console.error("SpendingImpactAgent: Gemini failed:", errorReason);
  }

  const impactEmoji = { low: "🟢", medium: "🟡", high: "🟠", critical: "🔴" }[result.impactLevel];
  const trace: AgentTrace = {
    agent: "spending_impact",
    startedAt,
    durationMs: Date.now() - startedAt,
    status,
    reasoning: result.reasoning,
    outputSummary: `${impactEmoji} ${result.impactLevel} impact • ${result.newMonthlyEmi > 0 ? `EMI +₹${result.newMonthlyEmi.toLocaleString()}/mo • ` : ""}Savings rate: ${currentSavingsRate}%→${result.newSavingsRate}%`,
    geminiUsed,
    modelUsed,
    tokenCount,
    errorReason,
  };

  return {
    agentData: { spendingImpact: result },
    traces: [trace],
  };
}
