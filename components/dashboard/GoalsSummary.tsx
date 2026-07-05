import Link from "next/link";
import { Target } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { formatCompactINR } from "@/lib/utils/format";
import type { Goal } from "@/types/db";

export function GoalsSummary({ goals }: { goals: Goal[] }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Financial goals</CardTitle>
        <Link href="/goals" className="text-xs text-primary hover:underline">
          View all
        </Link>
      </CardHeader>
      <CardContent className="space-y-4">
        {goals.length === 0 && (
          <p className="text-sm text-muted">No goals yet. Create one to get a plan.</p>
        )}
        {goals.map((goal) => {
          const pct = Math.min(100, (goal.current_progress / goal.target_amount) * 100);
          return (
            <div key={goal.id}>
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  <Target size={14} className="text-accent" />
                  <span className="text-sm font-medium">{goal.name}</span>
                </div>
                <span className="text-xs text-muted">
                  {formatCompactINR(goal.current_progress)} / {formatCompactINR(goal.target_amount)}
                </span>
              </div>
              <div className="h-2 rounded-full bg-surface2 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-primary to-accent transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
