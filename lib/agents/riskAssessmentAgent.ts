import type { AgentGraphState, AgentTrace } from "@/types/agent";
import { bucketByMonth } from "@/lib/utils/financeMath";
import { generateJSON } from "@/lib/gemini/client";

interface GeminiRiskResult {
  reasoning: string;
  riskScore: number;       // 0-100
  riskProfile: "conservative" | "moderate" | "aggressive";
  equityPct: number;
  debtPct: number;
  liquidPct: number;
  recommendedInstruments: string[];
  recommendation: string;
}

export async function riskAssessmentAgent(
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

  const dtiRatio = avgMonthlyIncome > 0 ? (totalEMI / avgMonthlyIncome) * 100 : 0;
  const liquidSavings = snapshot.accounts
    .filter((a) => a.type !== "current")
    .reduce((sum, a) => sum + a.balance, 0);
  const hasEmergencyFund = liquidSavings >= avgMonthlyExpenses * 6;
  const hasActiveSIP = snapshot.sips.some((s) => s.status === "active");

  const timeHorizonYears = userContext?.timeHorizon
    ? parseInt(userContext.timeHorizon) * (userContext.timeHorizon.includes("month") ? 1/12 : 1)
    : 10;

  // Risk score computation
  let riskScore = 50;
  if (dtiRatio > 40) riskScore -= 15;
  else if (dtiRatio < 20) riskScore += 10;
  if (timeHorizonYears >= 10) riskScore += 15;
  else if (timeHorizonYears < 3) riskScore -= 10;
  if (hasEmergencyFund) riskScore += 10;
  if (hasActiveSIP) riskScore += 5;
  riskScore = Math.max(0, Math.min(100, riskScore));

  const riskProfile: GeminiRiskResult["riskProfile"] =
    riskScore >= 65 ? "aggressive" :
    riskScore >= 40 ? "moderate" :
    "conservative";

  const allocationMap = {
    aggressive: { equity: 70, debt: 20, liquid: 10 },
    moderate: { equity: 55, debt: 30, liquid: 15 },
    conservative: { equity: 30, debt: 50, liquid: 20 },
  };
  const allocation = allocationMap[riskProfile];

  const instrumentMap = {
    aggressive: ["Nifty 50 Index Fund", "Mid-cap Fund", "NPS Tier-I", "ELSS"],
    moderate: ["Balanced Advantage Fund", "PPF", "NPS Tier-I", "Short Duration FD"],
    conservative: ["FD (7.1%)", "PPF", "Debt Mutual Fund", "Liquid Fund"],
  };

  const fallbackResult: GeminiRiskResult = {
    reasoning: `With DTI of ${Math.round(dtiRatio)}% and a ${timeHorizonYears}-year horizon, ${snapshot.user.name.split(" ")[0]} has a ${riskProfile} risk profile (score: ${riskScore}/100).`,
    riskScore,
    riskProfile,
    equityPct: allocation.equity,
    debtPct: allocation.debt,
    liquidPct: allocation.liquid,
    recommendedInstruments: instrumentMap[riskProfile],
    recommendation: `Allocate ${allocation.equity}% equity / ${allocation.debt}% debt / ${allocation.liquid}% liquid. Primary instruments: ${instrumentMap[riskProfile].slice(0, 2).join(", ")}.`,
  };

  let result = fallbackResult;
  let status: AgentTrace["status"] = "fallback";
  let geminiUsed = false;
  let modelUsed: string | undefined;
  let tokenCount: number | undefined;
  let errorReason: string | undefined;

  try {
    const { result: geminiResult, meta } = await generateJSON<GeminiRiskResult>(
      `You are a risk profiling specialist for SBI customers in India.

Customer profile:
- DTI ratio: ${Math.round(dtiRatio)}%
- Emergency fund: ${hasEmergencyFund ? "Yes (6+ months)" : "No"}
- Active SIP: ${hasActiveSIP}
- Time horizon: ${timeHorizonYears} years
- Risk score: ${riskScore}/100
- Risk profile: ${riskProfile}

Return ONLY valid JSON:
{
  "reasoning": "1 sentence on risk profile rationale",
  "riskScore": ${riskScore},
  "riskProfile": "${riskProfile}",
  "equityPct": ${allocation.equity},
  "debtPct": ${allocation.debt},
  "liquidPct": ${allocation.liquid},
  "recommendedInstruments": ${JSON.stringify(instrumentMap[riskProfile])},
  "recommendation": "specific allocation guidance"
}`
    );
    if (geminiResult.riskProfile) {
      result = { ...fallbackResult, ...geminiResult };
      status = "success";
      geminiUsed = true;
      modelUsed = meta.modelUsed;
      tokenCount = meta.tokenCount;
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    errorReason = message.includes("quota") || message.includes("429")
      ? "Gemini quota exceeded — using computed risk assessment"
      : `Gemini error: ${message.slice(0, 120)}`;
    console.error("RiskAssessmentAgent: Gemini failed:", errorReason);
  }

  const profileEmoji = { aggressive: "🔴", moderate: "🟡", conservative: "🟢" }[result.riskProfile];
  const trace: AgentTrace = {
    agent: "risk_assessment",
    startedAt,
    durationMs: Date.now() - startedAt,
    status,
    reasoning: result.reasoning,
    outputSummary: `${profileEmoji} ${result.riskProfile.charAt(0).toUpperCase() + result.riskProfile.slice(1)} risk • ${result.equityPct}% equity / ${result.debtPct}% debt / ${result.liquidPct}% liquid • ${result.recommendedInstruments[0]}`,
    geminiUsed,
    modelUsed,
    tokenCount,
    errorReason,
  };

  return {
    agentData: { riskProfile: result },
    traces: [trace],
  };
}
