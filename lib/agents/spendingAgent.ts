import type { AgentGraphState, AgentTrace, SpendingInsight } from "@/types/agent";
import { bucketByMonth, categoryBreakdown } from "@/lib/utils/financeMath";

export async function spendingAnalysisAgent(
  state: AgentGraphState
): Promise<Partial<AgentGraphState>> {
  const startedAt = Date.now();
  const { snapshot } = state;

  const monthlyBuckets = bucketByMonth(snapshot.transactions, 3);
  const avgMonthlyIncome =
    monthlyBuckets.reduce((s, b) => s + b.income, 0) / Math.max(1, monthlyBuckets.length);

  const breakdown = categoryBreakdown(snapshot.transactions);

  const insights: SpendingInsight[] = breakdown.map((c) => {
    let flag: SpendingInsight["flag"] = "normal";
    if (c.trendPct > 15) flag = "overspend";
    else if (c.trendPct < -15) flag = "underspend";
    return {
      category: c.category,
      amount: Math.round(c.amount),
      pctOfTotal: c.pctOfTotal,
      trendPct: c.trendPct,
      flag,
    };
  });

  const overspendCount = insights.filter((i) => i.flag === "overspend").length;

  const trace: AgentTrace = {
    agent: "spending_analysis",
    startedAt,
    durationMs: Date.now() - startedAt,
    status: "success",
    reasoning: `Analyzed ${insights.length} spending categories from ${snapshot.transactions.length} transactions.`,
    outputSummary: `${insights.length} categories • ${overspendCount} flagged overspend • income ₹${Math.round(avgMonthlyIncome / 1000)}k/mo`,
    geminiUsed: false,
  };

  return { spendingInsights: insights, traces: [trace] };
}
