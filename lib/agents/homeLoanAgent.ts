import type { AgentGraphState, AgentTrace } from "@/types/agent";
import { bucketByMonth } from "@/lib/utils/financeMath";
import { generateJSON } from "@/lib/gemini/client";

interface GeminiHomeLoanResult {
  reasoning: string;
  eligibility: number;
  downPayment: number;
  emi: number;
  sipNeeded: number;
  affordabilityVerdict: "comfortable" | "manageable" | "tight" | "not_recommended";
  recommendation: string;
}

function calculateEMI(principal: number, annualRate: number, months: number): number {
  const r = annualRate / 12 / 100;
  return Math.round((principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1));
}

export async function homeLoanAgent(
  state: AgentGraphState
): Promise<Partial<AgentGraphState>> {
  const startedAt = Date.now();
  const { snapshot, userContext } = state;

  const monthlyBuckets = bucketByMonth(snapshot.transactions, 3);
  const avgMonthlyIncome =
    monthlyBuckets.reduce((s, b) => s + b.income, 0) / Math.max(1, monthlyBuckets.length);
  const totalEMI = snapshot.loans.reduce((sum, l) => sum + l.emi, 0);
  const freeCashAfterEMIs = Math.max(
    0,
    avgMonthlyIncome - monthlyBuckets.reduce((s, b) => s + b.expenses, 0) / Math.max(1, monthlyBuckets.length) - totalEMI
  );
  const liquidSavings = snapshot.accounts
    .filter((a) => a.type !== "current")
    .reduce((sum, a) => sum + a.balance, 0);

  const annualIncome = avgMonthlyIncome * 12;
  const eligibility = Math.round(annualIncome * 5); // 5× annual income
  const targetProperty = Math.round(eligibility * 1.25);
  const downPayment = Math.round(targetProperty * 0.20);
  const loanAmount = targetProperty - downPayment;
  const emi = calculateEMI(loanAmount, 8.5, 240); // 8.5% p.a., 20 years

  const timeHorizonMonths = userContext?.timeHorizon
    ? parseInt(userContext.timeHorizon) * (userContext.timeHorizon.includes("year") ? 12 : 1)
    : 36;
  const savingsGap = Math.max(0, downPayment - liquidSavings);
  const sipNeeded = timeHorizonMonths > 0 ? Math.round(savingsGap / timeHorizonMonths) : savingsGap;

  const affordabilityVerdict: GeminiHomeLoanResult["affordabilityVerdict"] =
    emi <= freeCashAfterEMIs * 0.6 ? "comfortable" :
    emi <= freeCashAfterEMIs ? "manageable" :
    emi <= freeCashAfterEMIs * 1.3 ? "tight" :
    "not_recommended";

  const fallbackResult: GeminiHomeLoanResult = {
    reasoning: `${snapshot.user.name.split(" ")[0]} is eligible for a ₹${(eligibility / 100_000).toFixed(0)}L home loan (5× annual income). The EMI of ₹${emi.toLocaleString()} is ${affordabilityVerdict}.`,
    eligibility,
    downPayment,
    emi,
    sipNeeded,
    affordabilityVerdict,
    recommendation: `Start a SIP of ₹${sipNeeded.toLocaleString()}/month to build the ₹${(downPayment / 100_000).toFixed(1)}L down payment in ${timeHorizonMonths} months. Apply for SBI Home Loan pre-approval at 8.5% p.a.`,
  };

  let result = fallbackResult;
  let status: AgentTrace["status"] = "fallback";
  let geminiUsed = false;
  let modelUsed: string | undefined;
  let tokenCount: number | undefined;
  let errorReason: string | undefined;

  try {
    const { result: geminiResult, meta } = await generateJSON<GeminiHomeLoanResult>(
      `You are a home loan specialist for SBI in India.

Customer profile:
- Monthly income: ₹${Math.round(avgMonthlyIncome).toLocaleString("en-IN")}
- Annual income: ₹${Math.round(annualIncome).toLocaleString("en-IN")}
- Existing EMIs: ₹${totalEMI.toLocaleString("en-IN")}/month
- Free cash after EMIs: ₹${Math.round(freeCashAfterEMIs).toLocaleString("en-IN")}/month
- Liquid savings: ₹${Math.round(liquidSavings).toLocaleString("en-IN")}
- Time horizon: ${userContext?.timeHorizon ?? "3 years"}
- Loan eligibility (5× annual income): ₹${eligibility.toLocaleString("en-IN")}
- Down payment (20% of ₹${targetProperty.toLocaleString()}): ₹${downPayment.toLocaleString("en-IN")}
- EMI at 8.5% for 20 years: ₹${emi.toLocaleString("en-IN")}/month

Return ONLY valid JSON:
{
  "reasoning": "1 sentence on home buying feasibility",
  "eligibility": ${eligibility},
  "downPayment": ${downPayment},
  "emi": ${emi},
  "sipNeeded": ${sipNeeded},
  "affordabilityVerdict": "${affordabilityVerdict}",
  "recommendation": "specific action with INR amounts"
}`
    );
    if (geminiResult.eligibility > 0) {
      result = { ...fallbackResult, ...geminiResult };
      status = "success";
      geminiUsed = true;
      modelUsed = meta.modelUsed;
      tokenCount = meta.tokenCount;
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    errorReason = message.includes("quota") || message.includes("429")
      ? "Gemini quota exceeded — using computed home loan analysis"
      : `Gemini error: ${message.slice(0, 120)}`;
    console.error("HomeLoanAgent: Gemini failed:", errorReason);
  }

  const verdictEmoji = { comfortable: "✅", manageable: "🟡", tight: "🟠", not_recommended: "🔴" }[result.affordabilityVerdict];
  const trace: AgentTrace = {
    agent: "home_loan_eligibility",
    startedAt,
    durationMs: Date.now() - startedAt,
    status,
    reasoning: result.reasoning,
    outputSummary: `Eligible ₹${(result.eligibility / 100_000).toFixed(0)}L • Down payment ₹${(result.downPayment / 100_000).toFixed(1)}L • EMI ₹${result.emi.toLocaleString()}/mo • SIP needed ₹${result.sipNeeded.toLocaleString()}/mo ${verdictEmoji}`,
    geminiUsed,
    modelUsed,
    tokenCount,
    errorReason,
  };

  return {
    agentData: { homeLoan: result },
    traces: [trace],
  };
}
