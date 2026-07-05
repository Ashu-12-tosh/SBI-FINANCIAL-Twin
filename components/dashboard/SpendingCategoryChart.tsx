"use client";

import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { TrendingUp, TrendingDown } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { formatCompactINR, formatPct } from "@/lib/utils/format";
import type { CategoryBreakdown } from "@/lib/utils/financeMath";

const CATEGORY_COLORS: Record<string, string> = {
  food: "#5B8DEF",
  groceries: "#7C5CFC",
  rent: "#22C55E",
  utilities: "#F5A623",
  shopping: "#EF4444",
  entertainment: "#EC4899",
  travel: "#06B6D4",
  health: "#84CC16",
  insurance: "#A855F7",
  other: "#8B93A7",
};

const CATEGORY_LABELS: Record<string, string> = {
  food: "Food & Dining",
  groceries: "Groceries",
  rent: "Rent",
  utilities: "Utilities",
  shopping: "Shopping",
  entertainment: "Entertainment",
  travel: "Travel",
  health: "Health",
  insurance: "Insurance",
  other: "Other",
};

interface SpendingCategoryChartProps {
  categories: CategoryBreakdown[];
}

export function SpendingCategoryChart({ categories }: SpendingCategoryChartProps) {
  const top = categories.slice(0, 6);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Where your money went this month</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-4">
          <div className="h-40 w-40 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={top}
                  dataKey="amount"
                  nameKey="category"
                  innerRadius={48}
                  outerRadius={70}
                  paddingAngle={3}
                  strokeWidth={0}
                >
                  {top.map((entry) => (
                    <Cell
                      key={entry.category}
                      fill={CATEGORY_COLORS[entry.category] ?? "#8B93A7"}
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: "#1A1F2B",
                    border: "1px solid #252B38",
                    borderRadius: 12,
                    fontSize: 13,
                  }}
                  formatter={(value: number, _name, item) => [
                    formatCompactINR(value),
                    CATEGORY_LABELS[item.payload.category] ?? item.payload.category,
                  ]}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex-1 space-y-2.5 min-w-0">
            {top.map((cat) => (
              <div key={cat.category} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ background: CATEGORY_COLORS[cat.category] ?? "#8B93A7" }}
                  />
                  <span className="text-sm truncate">
                    {CATEGORY_LABELS[cat.category] ?? cat.category}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-sm font-medium tabular-nums">
                    {formatCompactINR(cat.amount)}
                  </span>
                  <span
                    className={`flex items-center text-xs ${
                      cat.trendPct > 0 ? "text-danger" : "text-success"
                    }`}
                  >
                    {cat.trendPct > 0 ? (
                      <TrendingUp size={12} />
                    ) : (
                      <TrendingDown size={12} />
                    )}
                    {formatPct(Math.abs(cat.trendPct))}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
