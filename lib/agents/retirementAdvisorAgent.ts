import type { AgentGraphState, AgentTrace } from "@/types/agent";
import { bucketByMonth } from "@/lib/utils/financeMath";
import { generateJSON } from "@/lib/gemini/client";

interface GeminiRetirementResult {
  reasoning: string;
  requiredCorpus: number;
  monthlySIPNeeded: number;
  monthlySIPGap: number;
  yearsToTarget: number;
  trajectory: "on_track" | "behind" | "significantly_behind";
  equitySIP: number;
  npsSIP: number;
  ppfSIP: number;
  recommendation: string;
}

function monthlySIPForCorpus(corpus: number, months: number, annualRate = 12): number {
  const r = annualRate / 12 / 100;
  return Math.round((corpus * r) / (Math.pow(1 + r, months) - 1));
}

export async function retirementAdvisorAgent(
  state: AgentGraphState
): Promise<Partial<AgentGraphState>> {
  const startedAt = Date.now();
  const { snapshot, userQuery, userContext } = state;

  const monthlyBuckets = bucketByMonth(snapshot.transactions, 3);
  const avgMonthlyIncome =
    monthlyBuckets.reduce((s, b) => s + b.income, 0) / Math.max(1, monthlyBuckets.length);
  const avgMonthlyExpenses =
    monthlyBuckets.reduce((s, b) => s + b.expenses, 0) / Math.max(1, monthlyBuckets.length);
  const totalEMI = snapshot.loans.reduce((sum, l) => sum + l.emi, 0);
  const freeCash = Math.max(0, avgMonthlyIncome - avgMonthlyExpenses - totalEMI);

  // Parse retirement age from query
  let retireAge = 60;
  if (userQuery) {
    const match = userQuery.match(/retire\s+(?:at\s+)?(\d+)/i) ?? userQuery.match(/(\d+)\s+(?:years?\s+old|age)/i);
    if (match) retireAge = parseInt(match[1]);
  }

  const currentAge = 30; // User profile doesn't include age; default to working-age assumption
  const yearsToTarget = Math.max(1, retireAge - currentAge);
  const months = yearsToTarget * 12;

  // Corpus = 25× annual post-retirement expenses
  const postRetirementExpenses = avgMonthlyExpenses * 0.80; // 80% of current
  const requiredCorpus = Math.round(postRetirementExpenses * 12 * 25);
  const monthlySIPNeeded = monthlySIPForCorpus(requiredCorpus, months);
  const monthlySIPGap = Math.max(0, monthlySIPNeeded - freeCash);

  const trajectory: GeminiRetirementResult["trajectory"] =
    monthlySIPGap <= 0 ? "on_track" :
    monthlySIPGap <= monthlySIPNeeded * 0.30 ? "behind" :
    "significantly_behind";

  const equitySIP = Math.round(monthlySIPNeeded * 0.60);
  const npsSIP = Math.round(Math.min(monthlySIPNeeded * 0.20, 4167)); // Max ₹50k/year NPS
  const ppfSIP = Math.round(Math.min(monthlySIPNeeded * 0.20, 12500)); // Max ₹1.5L/year PPF

  const fallbackResult: GeminiRetirementResult = {
    reasoning: `To retire at ${retireAge} in ${yearsToTarget} years, ${snapshot.user.name.split(" ")[0]} needs a corpus of ₹${(requiredCorpus / 10_000_000).toFixed(2)} crore (25× annual expenses). Monthly SIP needed: ₹${monthlySIPNeeded.toLocaleString()}.`,
    requiredCorpus,
    monthlySIPNeeded,
    monthlySIPGap,
    yearsToTarget,
    trajectory,
    equitySIP,
    npsSIP,
    ppfSIP,
    recommendation: trajectory === "on_track"
      ? `You're on track. Maintain your investments and review annually.`
      : `Start ₹${equitySIP.toLocaleString()}/month equity SIP + ₹${npsSIP.toLocaleString()}/month NPS to close the gap of ₹${monthlySIPGap.toLocaleString()}/month.`,
  };

  let result = fallbackResult;
  let status: AgentTrace["status"] = "fallback";
  let geminiUsed = false;
  let modelUsed: string | undefined;
  let tokenCount: number | undefined;
  let errorReason: string | undefined;

  try {
    const { result: geminiResult, meta } = await generateJSON<GeminiRetirementResult>(
      `You are a retirement planning specialist for SBI customers in India.

Customer profile:
- Current age: ${currentAge} | Target retirement age: ${retireAge}
- Years to retirement: ${yearsToTarget}
- Monthly income: ₹${Math.round(avgMonthlyIncome).toLocaleString("en-IN")}
- Monthly expenses: ₹${Math.round(avgMonthlyExpenses).toLocaleString("en-IN")}
- Free cash/month: ₹${Math.round(freeCash).toLocaleString("en-IN")}
- Required corpus (25× annual post-retirement expenses): ₹${requiredCorpus.toLocaleString("en-IN")}
- Monthly SIP needed: ₹${monthlySIPNeeded.toLocaleString("en-IN")}

Return ONLY valid JSON:
{
  "reasoning": "1 sentence on retirement feasibility",
  "requiredCorpus": ${requiredCorpus},
  "monthlySIPNeeded": ${monthlySIPNeeded},
  "monthlySIPGap": ${monthlySIPGap},
  "yearsToTarget": ${yearsToTarget},
  "trajectory": "${trajectory}",
  "equitySIP": ${equitySIP},
  "npsSIP": ${npsSIP},
  "ppfSIP": ${ppfSIP},
  "recommendation": "specific action with amounts"
}`
    );
    if (geminiResult.requiredCorpus > 0) {
      result = { ...fallbackResult, ...geminiResult };
      status = "success";
      geminiUsed = true;
      modelUsed = meta.modelUsed;
      tokenCount = meta.tokenCount;
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    errorReason = message.includes("quota") || message.includes("429")
      ? "Gemini quota exceeded — using computed retirement analysis"
      : `Gemini error: ${message.slice(0, 120)}`;
    console.error("RetirementAdvisorAgent: Gemini failed:", errorReason);
  }

  const trajectoryLabel = { on_track: "On track", behind: "Behind schedule", significantly_behind: "Behind schedule" }[result.trajectory];
  const trace: AgentTrace = {
    agent: "retirement_advisor",
    startedAt,
    durationMs: Date.now() - startedAt,
    status,
    reasoning: result.reasoning,
    outputSummary: `Corpus ₹${(result.requiredCorpus / 10_000_000).toFixed(2)}Cr • SIP needed ₹${result.monthlySIPNeeded.toLocaleString()}/mo • Gap ₹${result.monthlySIPGap.toLocaleString()}/mo • ${trajectoryLabel}`,
    geminiUsed,
    modelUsed,
    tokenCount,
    errorReason,
  };

  return {
    agentData: { retirement: result },
    traces: [trace],
  };
}
