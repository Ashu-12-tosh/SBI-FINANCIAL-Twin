import type { AgentGraphState, AgentTrace } from "@/types/agent";
import { bucketByMonth } from "@/lib/utils/financeMath";
import { generateJSON } from "@/lib/gemini/client";

interface GeminiInvestmentResult {
  reasoning: string;
  recommendedMonthlySIP: number;
  sipInstrument: string;
  fdAllocation: number;
  equityPct: number;
  debtPct: number;
  liquidPct: number;
  projection3yr: number;
  projection5yr: number;
  recommendation: string;
}

function sipProjection(monthly: number, months: number, annualRate = 12): number {
  const r = annualRate / 12 / 100;
  return Math.round(monthly * ((Math.pow(1 + r, months) - 1) / r));
}

export async function investmentPlanningAgent(
  state: AgentGraphState
): Promise<Partial<AgentGraphState>> {
  const startedAt = Date.now();
  const { snapshot, userContext, agentData } = state;

  const monthlyBuckets = bucketByMonth(snapshot.transactions, 3);
  const avgMonthlyIncome =
    monthlyBuckets.reduce((s, b) => s + b.income, 0) / Math.max(1, monthlyBuckets.length);
  const avgMonthlyExpenses =
    monthlyBuckets.reduce((s, b) => s + b.expenses, 0) / Math.max(1, monthlyBuckets.length);
  const totalEMI = snapshot.loans.reduce((sum, l) => sum + l.emi, 0);
  const freeCash = Math.max(0, avgMonthlyIncome - avgMonthlyExpenses - totalEMI);
  const idleSavings = snapshot.accounts
    .filter((a) => a.type !== "current")
    .reduce((sum, a) => sum + a.balance, 0);
  const hasActiveFD = snapshot.fds.some((fd) => fd.status === "active");

  // Determine SIP amount based on intent
  let recommendedMonthlySIP: number;
  const intent = userContext?.intentCategory;

  if (intent === "house_purchase" || intent === "multi_goal_planning") {
    const hl = agentData?.homeLoan as Record<string, unknown> | undefined;
    const sipNeededFromHomeLoan = typeof hl?.sipNeeded === "number" ? hl.sipNeeded : 0;
    recommendedMonthlySIP = sipNeededFromHomeLoan > 0 ? sipNeededFromHomeLoan : Math.round(freeCash * 0.5);
  } else if (intent === "retirement_planning") {
    recommendedMonthlySIP = Math.round(freeCash * 0.6);
  } else {
    recommendedMonthlySIP = Math.min(
      Math.round(avgMonthlyIncome * 0.20),
      Math.round(freeCash * 0.5)
    );
  }
  recommendedMonthlySIP = Math.max(500, recommendedMonthlySIP);

  // Allocation based on time horizon
  const timeHorizon = userContext?.timeHorizon ?? "5 years";
  const years = parseInt(timeHorizon) || 5;
  let equityPct: number, debtPct: number, liquidPct: number, sipInstrument: string;
  if (years >= 7) {
    equityPct = 70; debtPct = 20; liquidPct = 10;
    sipInstrument = "Nifty 50 Index Fund";
  } else if (years >= 3) {
    equityPct = 55; debtPct = 30; liquidPct = 15;
    sipInstrument = "Balanced Advantage Fund";
  } else {
    equityPct = 30; debtPct = 50; liquidPct = 20;
    sipInstrument = "Debt Fund / Short Duration Fund";
  }

  const fdAllocation = !hasActiveFD && idleSavings > 50_000 ? Math.round(idleSavings * 0.8) : 0;

  const fallbackResult: GeminiInvestmentResult = {
    reasoning: `Based on ${freeCash > 0 ? `₹${Math.round(freeCash).toLocaleString()} free cash` : "income profile"}, a ${years}-year investment horizon, and ${userContext?.intentCategory?.replace(/_/g, " ")} goal.`,
    recommendedMonthlySIP,
    sipInstrument,
    fdAllocation,
    equityPct,
    debtPct,
    liquidPct,
    projection3yr: sipProjection(recommendedMonthlySIP, 36),
    projection5yr: sipProjection(recommendedMonthlySIP, 60),
    recommendation: `Start ₹${recommendedMonthlySIP.toLocaleString()}/month SIP in ${sipInstrument}${fdAllocation > 0 ? ` and park ₹${fdAllocation.toLocaleString()} idle savings in FD` : ""}.`,
  };

  let result = fallbackResult;
  let status: AgentTrace["status"] = "fallback";
  let geminiUsed = false;
  let modelUsed: string | undefined;
  let tokenCount: number | undefined;
  let errorReason: string | undefined;

  try {
    const { result: geminiResult, meta } = await generateJSON<GeminiInvestmentResult>(
      `You are an investment planning specialist for an SBI customer in India.

Customer profile:
- Monthly income: ₹${Math.round(avgMonthlyIncome).toLocaleString("en-IN")}
- Free cash/month: ₹${Math.round(freeCash).toLocaleString("en-IN")}
- Idle savings: ₹${Math.round(idleSavings).toLocaleString("en-IN")}
- Has active FD: ${hasActiveFD}
- Investment goal: ${intent?.replace(/_/g, " ") ?? "wealth creation"}
- Time horizon: ${timeHorizon}
- Recommended SIP amount: ₹${recommendedMonthlySIP.toLocaleString("en-IN")}

Return ONLY valid JSON:
{
  "reasoning": "1 sentence on investment rationale",
  "recommendedMonthlySIP": ${recommendedMonthlySIP},
  "sipInstrument": "${sipInstrument}",
  "fdAllocation": ${fdAllocation},
  "equityPct": ${equityPct},
  "debtPct": ${debtPct},
  "liquidPct": ${liquidPct},
  "projection3yr": ${fallbackResult.projection3yr},
  "projection5yr": ${fallbackResult.projection5yr},
  "recommendation": "specific action"
}`
    );
    if (geminiResult.recommendedMonthlySIP > 0) {
      result = { ...fallbackResult, ...geminiResult };
      status = "success";
      geminiUsed = true;
      modelUsed = meta.modelUsed;
      tokenCount = meta.tokenCount;
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    errorReason = message.includes("quota") || message.includes("429")
      ? "Gemini quota exceeded — using computed investment plan"
      : `Gemini error: ${message.slice(0, 120)}`;
    console.error("InvestmentPlanningAgent: Gemini failed:", errorReason);
  }

  const trace: AgentTrace = {
    agent: "investment_planning",
    startedAt,
    durationMs: Date.now() - startedAt,
    status,
    reasoning: result.reasoning,
    outputSummary: `SIP ₹${result.recommendedMonthlySIP.toLocaleString()}/mo • ${result.equityPct}% equity / ${result.debtPct}% debt • ₹${(result.projection3yr / 100_000).toFixed(1)}L in 3 years`,
    geminiUsed,
    modelUsed,
    tokenCount,
    errorReason,
  };

  return {
    agentData: { investmentPlan: result },
    traces: [trace],
  };
}
