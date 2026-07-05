"use client";

import { useEffect } from "react";
import { useDashboardStore } from "@/store/dashboardStore";
import { HealthScoreCard } from "@/components/dashboard/HealthScoreCard";
import { SpendingTrendChart } from "@/components/dashboard/SpendingTrendChart";
import { SpendingCategoryChart } from "@/components/dashboard/SpendingCategoryChart";
import { AlertBanner } from "@/components/dashboard/AlertBanner";
import { AccountsOverview } from "@/components/dashboard/AccountsOverview";
import { UpcomingBills } from "@/components/dashboard/UpcomingBills";
import { GoalsSummary } from "@/components/dashboard/GoalsSummary";
import { DashboardSkeleton } from "@/components/dashboard/DashboardSkeleton";

export default function DashboardPage() {
  const { data, loading, error, fetchDashboard } = useDashboardStore();

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  if (loading && !data) return <DashboardSkeleton />;

  if (error) {
    return (
      <div className="p-8">
        <p className="text-danger text-sm">{error}</p>
        <p className="text-muted text-xs mt-2">
          Check your Supabase env vars are set and the schema + seed have run.
        </p>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-7xl">
      <div>
        <h1 className="text-2xl font-semibold">Good to see you, {data.user.name.split(" ")[0]}</h1>
        <p className="text-sm text-muted mt-1">Here's what your Twin found today.</p>
      </div>

      <AlertBanner alerts={data.alerts} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-1">
          <HealthScoreCard health={data.health} userName={data.user.name} />
        </div>
        <div className="lg:col-span-2">
          <SpendingTrendChart monthlyTrend={data.monthlyTrend} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SpendingCategoryChart categories={data.categories} />
        <AccountsOverview accounts={data.accounts} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <GoalsSummary goals={data.goals} />
        <UpcomingBills bills={data.upcomingBills} />
      </div>
    </div>
  );
}
