import type { AgentGraphState, AgentTrace } from "@/types/agent";
import { bucketByMonth } from "@/lib/utils/financeMath";
import { generateJSON } from "@/lib/gemini/client";

interface GeminiAffordabilityResult {
  reasoning: string;
  estimatedCost: number;
  budgetCeiling: number;
  canAffordNow: boolean;
  monthsToSave: number;
  verdict: "yes_now" | "yes_with_planning" | "stretch_goal" | "not_recommended";
  verdictReason: string;
}

function estimateItemCost(item: string | undefined, monthlyIncome: number): number {
  if (!item) return Math.round(monthlyIncome * 3);
  const i = item.toLowerCase();
  if (i.includes("iphone") || i.includes("iphone 16") || i.includes("iphone 15")) return 120_000;
  if (i.includes("samsung") && i.includes("ultra")) return 130_000;
  if (i.includes("macbook")) return 150_000;
  if (i.includes("laptop")) return 80_000;
  if (i.includes("tv") || i.includes("television")) return 60_000;
  if (i.includes("washing machine") || i.includes("washer")) return 40_000;
  if (i.includes("fridge") || i.includes("refrigerator")) return 45_000;
  if (i.includes("ac") || i.includes("air conditioner")) return 45_000;
  if (i.includes("vacation") || i.includes("trip") || i.includes("holiday")) return 80_000;
  if (i.includes("jewel") || i.includes("gold")) return 100_000;
  if (i.includes("watch")) return 50_000;
  if (i.includes("phone") || i.includes("smartphone")) return 50_000;
  return Math.round(monthlyIncome * 2);
}

export async function affordabilityAgent(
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
  const freeCash = Math.max(0, avgMonthlyIncome - avgMonthlyExpenses - totalEMI);
  const liquidSavings = snapshot.accounts
    .filter((a) => a.type !== "current")
    .reduce((sum, a) => sum + a.balance, 0);
  const emergencyFundTarget = avgMonthlyExpenses * 6;

  const estimatedCost = userContext?.targetAmount ?? estimateItemCost(userContext?.specificItem, avgMonthlyIncome);
  const budgetCeiling = Math.round(avgMonthlyIncome * 12 * 0.10); // 10% of annual income

  const safeAfterPurchase = liquidSavings - estimatedCost;
  const canAffordNow = safeAfterPurchase >= emergencyFundTarget;

  let verdict: GeminiAffordabilityResult["verdict"];
  let verdictReason: string;
  const monthsToSave = freeCash > 0 ? Math.ceil(Math.max(0, estimatedCost - (liquidSavings - emergencyFundTarget)) / freeCash) : 999;

  if (canAffordNow && estimatedCost <= budgetCeiling) {
    verdict = "yes_now";
    verdictReason = `You can comfortably afford this — your savings cover it and your emergency fund stays intact.`;
  } else if (canAffordNow && estimatedCost > budgetCeiling) {
    verdict = "yes_with_planning";
    verdictReason = `You can technically afford it, but it exceeds your 10% annual income budget (₹${budgetCeiling.toLocaleString()}). Consider spreading the cost.`;
  } else if (monthsToSave <= 12) {
    verdict = "stretch_goal";
    verdictReason = `This purchase will take ${monthsToSave} months of dedicated saving — consider delaying until your savings grow.`;
  } else {
    verdict = "not_recommended";
    verdictReason = `This purchase would deplete your emergency fund. Focus on building savings first.`;
  }

  const fallbackResult: GeminiAffordabilityResult = {
    reasoning: `${snapshot.user.name.split(" ")[0]}'s ${userContext?.specificItem ?? "purchase"} affordability: cost ₹${estimatedCost.toLocaleString()} vs liquid savings ₹${Math.round(liquidSavings).toLocaleString()}.`,
    estimatedCost,
    budgetCeiling,
    canAffordNow,
    monthsToSave: Math.min(monthsToSave, 36),
    verdict,
    verdictReason,
  };

  let result = fallbackResult;
  let status: AgentTrace["status"] = "fallback";
  let geminiUsed = false;
  let modelUsed: string | undefined;
  let tokenCount: number | undefined;
  let errorReason: string | undefined;

  try {
    const { result: geminiResult, meta } = await generateJSON<GeminiAffordabilityResult>(
      `You are an affordability specialist for SBI customers in India.

Purchase details:
- Item: ${userContext?.specificItem ?? "unspecified"}
- Estimated cost: ₹${estimatedCost.toLocaleString("en-IN")}
- Customer liquid savings: ₹${Math.round(liquidSavings).toLocaleString("en-IN")}
- Emergency fund target (6× expenses): ₹${Math.round(emergencyFundTarget).toLocaleString("en-IN")}
- Monthly free cash: ₹${Math.round(freeCash).toLocaleString("en-IN")}
- Budget ceiling (10% annual income): ₹${budgetCeiling.toLocaleString("en-IN")}
- Can afford now: ${canAffordNow}
- Verdict: ${verdict}

Return ONLY valid JSON:
{
  "reasoning": "1 sentence on affordability",
  "estimatedCost": ${estimatedCost},
  "budgetCeiling": ${budgetCeiling},
  "canAffordNow": ${canAffordNow},
  "monthsToSave": ${Math.min(monthsToSave, 36)},
  "verdict": "${verdict}",
  "verdictReason": "specific reason referencing their numbers"
}`
    );
    if (geminiResult.verdict) {
      result = { ...fallbackResult, ...geminiResult };
      status = "success";
      geminiUsed = true;
      modelUsed = meta.modelUsed;
      tokenCount = meta.tokenCount;
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    errorReason = message.includes("quota") || message.includes("429")
      ? "Gemini quota exceeded — using computed affordability check"
      : `Gemini error: ${message.slice(0, 120)}`;
    console.error("AffordabilityAgent: Gemini failed:", errorReason);
  }

  const verdictEmoji = { yes_now: "✅", yes_with_planning: "🟡", stretch_goal: "⚠️", not_recommended: "🔴" }[result.verdict];
  const trace: AgentTrace = {
    agent: "affordability_check",
    startedAt,
    durationMs: Date.now() - startedAt,
    status,
    reasoning: result.reasoning,
    outputSummary: `${verdictEmoji} ${result.verdict.replace(/_/g, " ")} • Cost ₹${result.estimatedCost.toLocaleString()} • Savings ₹${Math.round(liquidSavings).toLocaleString()} • ${result.monthsToSave < 100 ? `${result.monthsToSave} months to save` : "Long timeline"}`,
    geminiUsed,
    modelUsed,
    tokenCount,
    errorReason,
  };

  return {
    agentData: { affordability: result },
    traces: [trace],
  };
}
