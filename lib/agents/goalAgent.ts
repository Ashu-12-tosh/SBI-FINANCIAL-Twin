import type { AgentGraphState, AgentTrace, GoalPlan } from "@/types/agent";
import { bucketByMonth } from "@/lib/utils/financeMath";

export async function goalPlanningAgent(
  state: AgentGraphState
): Promise<Partial<AgentGraphState>> {
  const startedAt = Date.now();
  const { snapshot } = state;

  const monthlyBuckets = bucketByMonth(snapshot.transactions, 6);
  const avgMonthlySavings =
    monthlyBuckets.reduce((sum, b) => sum + (b.income - b.expenses), 0) /
    monthlyBuckets.length;
  const avgMonthlyIncome =
    monthlyBuckets.reduce((sum, b) => sum + b.income, 0) / monthlyBuckets.length;

  const plans: GoalPlan[] = snapshot.goals.map((goal) =>
    computeGoalPlan(goal, avgMonthlySavings)
  );

  const avgProbability = plans.length > 0
    ? Math.round(plans.reduce((s, p) => s + p.probability, 0) / plans.length)
    : 0;

  const trace: AgentTrace = {
    agent: "goal_planning",
    startedAt,
    durationMs: Date.now() - startedAt,
    status: "success",
    reasoning: `Computed plans for ${plans.length} goal${plans.length !== 1 ? "s" : ""} based on avg savings of ₹${Math.round(avgMonthlySavings).toLocaleString()}/month.`,
    outputSummary: `${plans.length} goals • avg ${avgProbability}% probability • savings ₹${Math.round(avgMonthlySavings / 1000)}k/mo`,
    geminiUsed: false,
  };

  return { goalPlans: plans, traces: [trace] };
}

function computeGoalPlan(
  goal: AgentGraphState["snapshot"]["goals"][number],
  avgMonthlySavings: number
): GoalPlan {
  const now = new Date();
  const target = new Date(goal.target_date);
  const monthsRemaining = Math.max(
    1,
    (target.getFullYear() - now.getFullYear()) * 12 +
      (target.getMonth() - now.getMonth())
  );

  const remainingAmount = Math.max(0, goal.target_amount - goal.current_progress);
  const monthlyRequired = Math.round(remainingAmount / monthsRemaining);

  let probability: number;
  if (avgMonthlySavings <= 0) {
    probability = monthlyRequired <= 0 ? 100 : 15;
  } else {
    const ratio = avgMonthlySavings / monthlyRequired;
    probability = Math.max(5, Math.min(98, Math.round(ratio * 70)));
  }

  const milestones = buildMilestones(
    goal.current_progress,
    goal.target_amount,
    monthsRemaining,
    monthlyRequired
  );

  return { goalId: goal.id, monthlyRequired, monthsRemaining, probability, milestones };
}

function buildMilestones(
  currentProgress: number,
  targetAmount: number,
  monthsRemaining: number,
  monthlyRequired: number
): GoalPlan["milestones"] {
  const checkpoints = Math.min(4, monthsRemaining);
  const step = Math.floor(monthsRemaining / checkpoints) || 1;
  const milestones: GoalPlan["milestones"] = [];

  for (let i = 1; i <= checkpoints; i++) {
    const monthsOut = step * i;
    const d = new Date();
    d.setMonth(d.getMonth() + monthsOut);
    const targetSaved = Math.min(
      targetAmount,
      Math.round(currentProgress + monthlyRequired * monthsOut)
    );
    milestones.push({ date: d.toISOString().split("T")[0], targetSaved });
  }

  return milestones;
}
