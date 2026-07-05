import type { AgentGraphState, AgentTrace, ProductRecommendation } from "@/types/agent";
import { generateJSON } from "@/lib/gemini/client";

export async function productRecommendationAgent(
  state: AgentGraphState
): Promise<Partial<AgentGraphState>> {
  const startedAt = Date.now();
  const { snapshot, spendingInsights } = state;

  const totalSavings = snapshot.accounts
    .filter((a) => a.type !== "current")
    .reduce((sum, a) => sum + a.balance, 0);
  const hasActiveFD = snapshot.fds.some((fd) => fd.status === "active");
  const hasActiveSIP = snapshot.sips.some((s) => s.status === "active");
  const hasInsurance = snapshot.transactions.some((t) => t.category === "insurance");
  const monthlyIncome = snapshot.transactions
    .filter((t) => t.category === "salary")
    .slice(0, 1)
    .reduce((sum, t) => sum + t.amount, 0);

  const facts = {
    totalIdleSavings: totalSavings,
    hasActiveFD,
    hasActiveSIP,
    hasInsurance,
    monthlyIncome,
    topOverspendCategory: spendingInsights?.find((s) => s.flag === "overspend")?.category,
    existingLoans: snapshot.loans.map((l) => ({ type: l.type, emi: l.emi })),
  };

  let recommendations: ProductRecommendation[];
  let status: AgentTrace["status"] = "fallback";
  let geminiUsed = false;
  let modelUsed: string | undefined;
  let tokenCount: number | undefined;
  let errorReason: string | undefined;

  try {
    const { result, meta } = await generateJSON<ProductRecommendation[]>(buildPrompt(facts));
    recommendations = result.slice(0, 4);
    status = "success";
    geminiUsed = true;
    modelUsed = meta.modelUsed;
    tokenCount = meta.tokenCount;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    errorReason = message.includes("quota") || message.includes("429")
      ? "Gemini quota exceeded — using rule-based recommendations"
      : `Gemini error: ${message.slice(0, 120)}`;
    console.error("ProductRecommendationAgent: Gemini failed:", errorReason);
    recommendations = fallbackRecommendations(facts);
  }

  const topRec = recommendations[0];
  const trace: AgentTrace = {
    agent: "product_recommendation",
    startedAt,
    durationMs: Date.now() - startedAt,
    status,
    reasoning: `Generated ${recommendations.length} product recommendation${recommendations.length !== 1 ? "s" : ""} based on customer profile.`,
    outputSummary: `${recommendations.length} products • ${topRec ? `Top: ${topRec.product} (${topRec.priority} priority)` : "No products"}`,
    geminiUsed,
    modelUsed,
    tokenCount,
    errorReason,
  };

  return { recommendations, traces: [trace] };
}

function buildPrompt(facts: Record<string, unknown>): string {
  return `You are a banking product recommendation engine for SBI customers in India.
Given these facts about a customer, recommend up to 4 banking products from this set:
FD, SIP, Insurance, Loan.

Customer facts (JSON):
${JSON.stringify(facts, null, 2)}

Rules:
- If totalIdleSavings is over 50000 and hasActiveFD is false, recommend FD.
- If hasActiveSIP is false and monthlyIncome > 0, recommend SIP for long-term wealth building.
- If hasInsurance is false, recommend Insurance.
- Only recommend a Loan if there's a clear signal (skip if no evidence).
- Each recommendation needs a short, specific rationale grounded in the facts given.

Respond with ONLY a JSON array, no markdown, no preamble:
[
  {
    "product": "FD" | "SIP" | "Insurance" | "Loan",
    "title": "short action title",
    "rationale": "1-2 sentence specific reason",
    "estimatedBenefit": "short benefit string (optional)",
    "priority": "high" | "medium" | "low"
  }
]`;
}

function fallbackRecommendations(facts: Record<string, unknown>): ProductRecommendation[] {
  const recs: ProductRecommendation[] = [];
  if ((facts.totalIdleSavings as number) > 50000 && !facts.hasActiveFD) {
    recs.push({
      product: "FD",
      title: "Open a Fixed Deposit",
      rationale: `You have idle savings earning at savings-account rates. Move them to a Fixed Deposit at 7.1% p.a.`,
      estimatedBenefit: "7.1% p.a.",
      priority: "high",
    });
  }
  if (!facts.hasActiveSIP && (facts.monthlyIncome as number) > 0) {
    recs.push({
      product: "SIP",
      title: "Start a monthly SIP",
      rationale: "Steady salary credit but no active SIP — start one to build long-term wealth automatically.",
      estimatedBenefit: "12%+ long-term returns",
      priority: "medium",
    });
  }
  if (!facts.hasInsurance) {
    recs.push({
      product: "Insurance",
      title: "Consider a term insurance plan",
      rationale: "No active insurance premium detected. A term plan gives 10× income coverage at low premium.",
      priority: "low",
    });
  }
  return recs;
}
