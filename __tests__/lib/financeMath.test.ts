import { describe, it, expect } from "vitest";
import {
  bucketByMonth,
  categoryBreakdown,
  computeFinancialHealth,
} from "../../lib/utils/financeMath";
import type { Transaction } from "../../types/db";

function txn(overrides: Partial<Transaction>): Transaction {
  return {
    id: Math.random().toString(36),
    user_id: "u1",
    account_id: "a1",
    date: new Date().toISOString().split("T")[0],
    amount: 100,
    type: "debit",
    category: "other",
    merchant: "Test",
    description: "",
    ...overrides,
  };
}

function isoMonthsAgo(n: number, day = 15): string {
  const d = new Date();
  d.setMonth(d.getMonth() - n);
  d.setDate(day);
  return d.toISOString().split("T")[0];
}

describe("bucketByMonth", () => {
  it("buckets credits as income and debits as expenses for the current month", () => {
    const txns = [
      txn({ amount: 1000, type: "credit", date: isoMonthsAgo(0) }),
      txn({ amount: 300, type: "debit", date: isoMonthsAgo(0) }),
    ];
    const buckets = bucketByMonth(txns, 3);
    const current = buckets[buckets.length - 1];
    expect(current.income).toBe(1000);
    expect(current.expenses).toBe(300);
  });

  it("ignores transactions older than the requested window", () => {
    const txns = [txn({ amount: 500, type: "debit", date: isoMonthsAgo(12) })];
    const buckets = bucketByMonth(txns, 3);
    const total = buckets.reduce((sum, b) => sum + b.expenses, 0);
    expect(total).toBe(0);
  });

  it("returns buckets ordered oldest to newest", () => {
    const buckets = bucketByMonth([], 6);
    expect(buckets[0].monthsAgo).toBe(5);
    expect(buckets[buckets.length - 1].monthsAgo).toBe(0);
  });
});

describe("categoryBreakdown", () => {
  it("computes month-over-month trend correctly", () => {
    const txns = [
      txn({ category: "food", amount: 1220, type: "debit", date: isoMonthsAgo(0) }),
      txn({ category: "food", amount: 1000, type: "debit", date: isoMonthsAgo(1) }),
    ];
    const breakdown = categoryBreakdown(txns);
    const food = breakdown.find((c) => c.category === "food");
    expect(food).toBeDefined();
    expect(food!.trendPct).toBeCloseTo(22, 0);
  });

  it("excludes EMI from category spend (handled separately as a bill)", () => {
    const txns = [txn({ category: "emi", amount: 8200, type: "debit", date: isoMonthsAgo(0) })];
    const breakdown = categoryBreakdown(txns);
    expect(breakdown.find((c) => c.category === "emi")).toBeUndefined();
  });

  it("treats a brand-new category this month as a 100% increase", () => {
    const txns = [txn({ category: "travel", amount: 500, type: "debit", date: isoMonthsAgo(0) })];
    const breakdown = categoryBreakdown(txns);
    expect(breakdown[0].trendPct).toBe(100);
  });
});

describe("computeFinancialHealth", () => {
  it("scores a high-savings, low-debt, buffered profile as excellent or good", () => {
    const result = computeFinancialHealth({
      monthlyIncome: 100000,
      monthlyExpenses: 60000,
      totalSavingsBalance: 300000,
      totalDebtEmi: 5000,
      hasEmergencyBuffer: true,
      hasInvestments: true,
    });
    expect(result.score).toBeGreaterThanOrEqual(60);
    expect(["excellent", "good"]).toContain(result.band);
  });

  it("scores a zero-savings, high-debt profile as needs_attention", () => {
    const result = computeFinancialHealth({
      monthlyIncome: 50000,
      monthlyExpenses: 49000,
      totalSavingsBalance: 5000,
      totalDebtEmi: 20000,
      hasEmergencyBuffer: false,
      hasInvestments: false,
    });
    expect(result.band).toBe("needs_attention");
  });

  it("handles zero income without throwing or producing NaN", () => {
    const result = computeFinancialHealth({
      monthlyIncome: 0,
      monthlyExpenses: 0,
      totalSavingsBalance: 0,
      totalDebtEmi: 0,
      hasEmergencyBuffer: false,
      hasInvestments: false,
    });
    expect(Number.isNaN(result.score)).toBe(false);
    expect(result.savingsRate).toBe(0);
  });

  it("keeps score within the 0-100 bounds for extreme inputs", () => {
    const result = computeFinancialHealth({
      monthlyIncome: 100000,
      monthlyExpenses: 1000,
      totalSavingsBalance: 10000000,
      totalDebtEmi: 0,
      hasEmergencyBuffer: true,
      hasInvestments: true,
    });
    expect(result.score).toBeLessThanOrEqual(100);
    expect(result.score).toBeGreaterThanOrEqual(0);
  });
});
