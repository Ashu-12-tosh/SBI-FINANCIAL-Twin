import { create } from "zustand";
import type { Account, Alert, FixedDeposit, Goal, SIP } from "@/types/db";
import type { CategoryBreakdown, FinancialHealthResult, MonthlyBucket } from "@/lib/utils/financeMath";

interface DashboardData {
  user: { name: string };
  health: FinancialHealthResult;
  monthlyTrend: MonthlyBucket[];
  categories: CategoryBreakdown[];
  upcomingBills: { label: string; amount: number }[];
  accounts: Account[];
  fds: FixedDeposit[];
  sips: SIP[];
  goals: Goal[];
  alerts: Alert[];
}

interface DashboardStore {
  data: DashboardData | null;
  loading: boolean;
  error: string | null;
  fetchDashboard: () => Promise<void>;
  dismissAlert: (alertId: string) => void;
}

export const useDashboardStore = create<DashboardStore>((set, get) => ({
  data: null,
  loading: false,
  error: null,

  fetchDashboard: async () => {
    set({ loading: true, error: null });
    try {
      const res = await fetch("/api/dashboard");
      if (!res.ok) throw new Error("Failed to load dashboard");
      const data = await res.json();
      set({ data, loading: false });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : "Unknown error",
        loading: false,
      });
    }
  },

  dismissAlert: (alertId: string) => {
    const current = get().data;
    if (!current) return;
    set({
      data: {
        ...current,
        alerts: current.alerts.filter((a) => a.id !== alertId),
      },
    });
  },
}));
