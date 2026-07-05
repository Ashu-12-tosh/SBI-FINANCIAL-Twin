"use client";

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { formatCompactINR } from "@/lib/utils/format";
import type { MonthlyBucket } from "@/lib/utils/financeMath";

interface SpendingTrendChartProps {
  monthlyTrend: MonthlyBucket[];
}

function monthName(monthsAgo: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() - monthsAgo);
  return d.toLocaleDateString("en-IN", { month: "short" });
}

export function SpendingTrendChart({ monthlyTrend }: SpendingTrendChartProps) {
  const chartData = monthlyTrend.map((b) => ({
    month: monthName(b.monthsAgo),
    income: Math.round(b.income),
    expenses: Math.round(b.expenses),
  }));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Income vs Expenses — last 6 months</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="incomeGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#5B8DEF" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#5B8DEF" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="expenseGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#7C5CFC" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="#7C5CFC" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#1A1F2B" vertical={false} />
              <XAxis
                dataKey="month"
                stroke="#8B93A7"
                fontSize={12}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                stroke="#8B93A7"
                fontSize={12}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => formatCompactINR(v)}
                width={56}
              />
              <Tooltip
                contentStyle={{
                  background: "#1A1F2B",
                  border: "1px solid #252B38",
                  borderRadius: 12,
                  fontSize: 13,
                }}
                formatter={(value: number, name: string) => [
                  formatCompactINR(value),
                  name === "income" ? "Income" : "Expenses",
                ]}
                labelStyle={{ color: "#E6E9F0" }}
              />
              <Area
                type="monotone"
                dataKey="income"
                stroke="#5B8DEF"
                strokeWidth={2}
                fill="url(#incomeGradient)"
              />
              <Area
                type="monotone"
                dataKey="expenses"
                stroke="#7C5CFC"
                strokeWidth={2}
                fill="url(#expenseGradient)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="flex items-center gap-4 mt-3 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-primary" /> Income
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-accent" /> Expenses
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
