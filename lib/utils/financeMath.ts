import type { Transaction } from "@/types/db";

export interface MonthlyBucket {
  monthsAgo: number;
  income: number;
  expenses: number;
}

/** Buckets transactions into the trailing N months, most recent = monthsAgo 0. */
export function bucketByMonth(
  transactions: Transaction[],
  monthsBack = 6
): MonthlyBucket[] {
  const now = new Date();
  const buckets: MonthlyBucket[] = Array.from({ length: monthsBack }, (_, i) => ({
    monthsAgo: i,
    income: 0,
    expenses: 0,
  }));

  for (const txn of transactions) {
    const txnDate = new Date(txn.date);
    const monthsAgo =
      (now.getFullYear() - txnDate.getFullYear()) * 12 +
      (now.getMonth() - txnDate.getMonth());
    if (monthsAgo < 0 || monthsAgo >= monthsBack) continue;
    const bucket = buckets[monthsAgo];
    if (txn.type === "credit") bucket.income += txn.amount;
    else bucket.expenses += txn.amount;
  }

  return buckets.reverse(); // oldest -> newest, chart-ready
}

export interface CategoryBreakdown {
  category: string;
  amount: number;
  pctOfTotal: number;
  trendPct: number; // vs previous month
}

/** Current-month spend by category, with month-over-month trend. */
export function categoryBreakdown(transactions: Transaction[]): CategoryBreakdown[] {
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();
  const prevDate = new Date(now);
  prevDate.setMonth(prevDate.getMonth() - 1);

  const current: Record<string, number> = {};
  const previous: Record<string, number> = {};

  for (const txn of transactions) {
    if (txn.type !== "debit" || txn.category === "emi") continue;
    const d = new Date(txn.date);
    if (d.getFullYear() === currentYear && d.getMonth() === currentMonth) {
      current[txn.category] = (current[txn.category] ?? 0) + txn.amount;
    } else if (
      d.getFullYear() === prevDate.getFullYear() &&
      d.getMonth() === prevDate.getMonth()
    ) {
      previous[txn.category] = (previous[txn.category] ?? 0) + txn.amount;
    }
  }

  const total = Object.values(current).reduce((a, b) => a + b, 0) || 1;

  return Object.entries(current)
    .map(([category, amount]) => {
      const prevAmount = previous[category] ?? 0;
      const trendPct =
        prevAmount > 0 ? ((amount - prevAmount) / prevAmount) * 100 : amount > 0 ? 100 : 0;
      return {
        category,
        amount,
        pctOfTotal: (amount / total) * 100,
        trendPct,
      };
    })
    .sort((a, b) => b.amount - a.amount);
}

export interface FinancialHealthInputs {
  monthlyIncome: number;
  monthlyExpenses: number;
  totalSavingsBalance: number;
  totalDebtEmi: number;
  hasEmergencyBuffer: boolean; // savings >= 3x monthly expenses
  hasInvestments: boolean; // any active SIP or FD
}

export interface FinancialHealthResult {
  score: number; // 0-100
  band: "excellent" | "good" | "fair" | "needs_attention";
  savingsRate: number;
  debtToIncomeRatio: number;
  verdict: string;
}

/**
 * Composite score across 4 weighted pillars, each 0-25:
 *  - Savings rate (income - expenses) / income
 *  - Debt-to-income ratio (lower is better)
 *  - Emergency buffer (3x monthly expenses in liquid savings)
 *  - Investment activity (SIP/FD presence — proxy for digital adoption)
 * This mirrors how a relationship manager would actually triage a
 * customer, and keeps each pillar legible enough to explain in a demo.
 */
export function computeFinancialHealth(
  inputs: FinancialHealthInputs
): FinancialHealthResult {
  const savingsRate =
    inputs.monthlyIncome > 0
      ? ((inputs.monthlyIncome - inputs.monthlyExpenses) / inputs.monthlyIncome) * 100
      : 0;
  const debtToIncomeRatio =
    inputs.monthlyIncome > 0 ? (inputs.totalDebtEmi / inputs.monthlyIncome) * 100 : 0;

  const savingsScore = Math.max(0, Math.min(25, (savingsRate / 30) * 25));
  const debtScore = Math.max(0, Math.min(25, 25 - (debtToIncomeRatio / 40) * 25));
  const bufferScore = inputs.hasEmergencyBuffer ? 25 : 10;
  const investmentScore = inputs.hasInvestments ? 25 : 12;

  const score = Math.round(savingsScore + debtScore + bufferScore + investmentScore);

  let band: FinancialHealthResult["band"];
  let verdict: string;
  if (score >= 80) {
    band = "excellent";
    verdict = "You're in great shape. Let's put idle cash to work.";
  } else if (score >= 60) {
    band = "good";
    verdict = "Solid foundation — a few tweaks could boost this further.";
  } else if (score >= 40) {
    band = "fair";
    verdict = "There's room to improve your savings rate and buffer.";
  } else {
    band = "needs_attention";
    verdict = "Let's prioritize building your emergency buffer first.";
  }

  return { score, band, savingsRate, debtToIncomeRatio, verdict };
}
