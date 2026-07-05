import { NextResponse } from "next/server";
import { getCustomerSnapshot } from "@/lib/supabase/queries";
import { supabaseServer, DEMO_USER_ID } from "@/lib/supabase/server";
import {
  bucketByMonth,
  categoryBreakdown,
  computeFinancialHealth,
} from "@/lib/utils/financeMath";

export async function GET() {
  try {
    const snapshot = await getCustomerSnapshot(DEMO_USER_ID);

    const monthlyBuckets = bucketByMonth(snapshot.transactions, 6);
    const currentMonth = monthlyBuckets[monthlyBuckets.length - 1];
    const categories = categoryBreakdown(snapshot.transactions);

    const totalSavingsBalance = snapshot.accounts
      .filter((a) => a.type !== "current")
      .reduce((sum, a) => sum + a.balance, 0);
    const totalDebtEmi = snapshot.loans.reduce((sum, l) => sum + l.emi, 0);
    const hasEmergencyBuffer =
      currentMonth.expenses > 0 && totalSavingsBalance >= currentMonth.expenses * 3;
    const hasInvestments = snapshot.sips.length > 0 || snapshot.fds.length > 0;

    const health = computeFinancialHealth({
      monthlyIncome: currentMonth.income,
      monthlyExpenses: currentMonth.expenses,
      totalSavingsBalance,
      totalDebtEmi,
      hasEmergencyBuffer,
      hasInvestments,
    });

    // Fetch existing alerts; generate fresh ones if none exist yet today.
    const { data: existingAlerts } = await supabaseServer
      .from("alerts")
      .select("*")
      .eq("user_id", DEMO_USER_ID)
      .order("created_at", { ascending: false })
      .limit(10);

    let alerts = existingAlerts ?? [];
    if (alerts.length === 0) {
      alerts = await generateBaselineAlerts(snapshot, categories, {
        totalSavingsBalance,
        hasInvestments,
        savingsAccountHasUpi: snapshot.accounts.some(
          (a) => a.type === "savings" && a.has_upi
        ),
      });
    }

    return NextResponse.json({
      user: { name: snapshot.user.name },
      health,
      monthlyTrend: monthlyBuckets,
      categories,
      upcomingBills: snapshot.loans.map((l) => ({
        label: `${l.type.toUpperCase()} Loan EMI`,
        amount: l.emi,
      })),
      accounts: snapshot.accounts,
      fds: snapshot.fds,
      sips: snapshot.sips,
      goals: snapshot.goals,
      alerts,
    });
  } catch (err) {
    console.error("Dashboard API error:", err);
    return NextResponse.json(
      { error: "Failed to load dashboard data" },
      { status: 500 }
    );
  }
}

/**
 * Deterministic rule-based alerts for first dashboard load (no agent
 * round-trip needed). Phase 4's Engagement Agent will supersede / refresh
 * these via Gemini reasoning, but the dashboard must render meaningful
 * alerts even before any agent call — this keeps load-to-insight instant.
 */
async function generateBaselineAlerts(
  snapshot: Awaited<ReturnType<typeof getCustomerSnapshot>>,
  categories: ReturnType<typeof categoryBreakdown>,
  flags: { totalSavingsBalance: number; hasInvestments: boolean; savingsAccountHasUpi: boolean }
) {
  const toInsert: {
    user_id: string;
    type: string;
    title: string;
    message: string;
    severity: "info" | "warning" | "success" | "critical";
  }[] = [];

  const foodSpend = categories.find((c) => c.category === "food");
  if (foodSpend && foodSpend.trendPct > 15) {
    toInsert.push({
      user_id: snapshot.user.id,
      type: "spending_spike",
      title: "Food spending increased",
      message: `Your food spending is up ${foodSpend.trendPct.toFixed(0)}% vs last month.`,
      severity: "warning",
    });
  }

  if (flags.totalSavingsBalance > 100000 && !flags.hasInvestments) {
    toInsert.push({
      user_id: snapshot.user.id,
      type: "idle_cash",
      title: "Idle cash detected",
      message: `You have ${flags.totalSavingsBalance.toLocaleString("en-IN")} sitting idle in savings. An FD could earn you more.`,
      severity: "info",
    });
  }

  if (!flags.savingsAccountHasUpi) {
    toInsert.push({
      user_id: snapshot.user.id,
      type: "low_upi",
      title: "UPI not active on savings",
      message: "Activate UPI on your savings account for faster, fee-free transfers.",
      severity: "info",
    });
  }

  if (snapshot.loans.length > 0) {
    toInsert.push({
      user_id: snapshot.user.id,
      type: "emi_reminder",
      title: "Upcoming EMI",
      message: `Your ${snapshot.loans[0].type} loan EMI of ₹${snapshot.loans[0].emi.toLocaleString("en-IN")} is due this month.`,
      severity: "info",
    });
  }

  if (toInsert.length === 0) return [];

  const { data, error } = await supabaseServer
    .from("alerts")
    .insert(toInsert)
    .select("*");

  if (error) {
    console.error("Failed to insert baseline alerts:", error);
    return [];
  }
  return data ?? [];
}
