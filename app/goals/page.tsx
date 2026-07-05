"use client";

import { useEffect, useState } from "react";
import { Target, Plus, X } from "lucide-react";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { formatCompactINR, formatINR } from "@/lib/utils/format";
import type { Goal } from "@/types/db";
import type { GoalPlan } from "@/types/agent";

type GoalWithPlan = Goal & { plan: GoalPlan | null };

function probabilityVariant(p: number): "success" | "warning" | "critical" {
  if (p >= 70) return "success";
  if (p >= 40) return "warning";
  return "critical";
}

export default function GoalsPage() {
  const [goals, setGoals] = useState<GoalWithPlan[] | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ name: "", target_amount: "", target_date: "" });

  async function loadGoals() {
    const res = await fetch("/api/goals");
    const data = await res.json();
    setGoals(data.goals ?? []);
  }

  useEffect(() => {
    loadGoals();
  }, []);

  async function handleCreate() {
    if (!form.name || !form.target_amount || !form.target_date) return;
    setSubmitting(true);
    try {
      await fetch("/api/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          target_amount: Number(form.target_amount),
          target_date: form.target_date,
        }),
      });
      setForm({ name: "", target_amount: "", target_date: "" });
      setShowForm(false);
      await loadGoals();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-5xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Financial goals</h1>
          <p className="text-sm text-muted mt-1">
            Your Twin calculates the monthly savings needed and how likely you are to hit each one.
          </p>
        </div>
        <Button onClick={() => setShowForm((s) => !s)} variant={showForm ? "secondary" : "primary"}>
          {showForm ? <X size={16} /> : <Plus size={16} />}
          {showForm ? "Cancel" : "New goal"}
        </Button>
      </div>

      {showForm && (
        <Card>
          <CardContent className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              placeholder="Goal name, e.g. Buy a car"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="bg-surface2 rounded-xl px-3 py-2.5 text-sm border border-border outline-none focus:border-primary/50"
            />
            <input
              placeholder="Target amount (₹)"
              type="number"
              value={form.target_amount}
              onChange={(e) => setForm((f) => ({ ...f, target_amount: e.target.value }))}
              className="bg-surface2 rounded-xl px-3 py-2.5 text-sm border border-border outline-none focus:border-primary/50"
            />
            <input
              type="date"
              value={form.target_date}
              onChange={(e) => setForm((f) => ({ ...f, target_date: e.target.value }))}
              className="bg-surface2 rounded-xl px-3 py-2.5 text-sm border border-border outline-none focus:border-primary/50"
            />
            <div className="sm:col-span-3 flex justify-end">
              <Button onClick={handleCreate} disabled={submitting}>
                {submitting ? "Creating plan..." : "Create goal"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {goals === null && (
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-40 bg-surface2 rounded-2xl animate-pulse" />
          ))}
        </div>
      )}

      {goals?.length === 0 && (
        <p className="text-sm text-muted">No goals yet. Create one above to get a plan.</p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {goals?.map((goal) => {
          const pct = Math.min(100, (goal.current_progress / goal.target_amount) * 100);
          return (
            <Card key={goal.id}>
              <CardContent className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Target size={16} className="text-accent" />
                    <h3 className="font-medium">{goal.name}</h3>
                  </div>
                  {goal.plan && (
                    <Badge variant={probabilityVariant(goal.plan.probability)}>
                      {goal.plan.probability}% likely
                    </Badge>
                  )}
                </div>

                <div className="h-2 rounded-full bg-surface2 overflow-hidden mb-2">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-primary to-accent"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="text-xs text-muted mb-4">
                  {formatCompactINR(goal.current_progress)} of {formatCompactINR(goal.target_amount)} saved
                </p>

                {goal.plan && (
                  <div className="grid grid-cols-2 gap-3 pt-3 border-t border-border text-sm">
                    <div>
                      <p className="text-xs text-muted">Monthly required</p>
                      <p className="font-semibold mt-0.5">{formatINR(goal.plan.monthlyRequired)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted">Time remaining</p>
                      <p className="font-semibold mt-0.5">{goal.plan.monthsRemaining} months</p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
