import type { Goal } from "@/types/db";
import { DEMO_SNAPSHOT } from "./mockSnapshot";

// In-memory store for goals created during demo session
// Persists as long as the Next.js dev server is running
const runtimeGoals: Goal[] = [];
let nextId = 100;

export function getMockGoals(): Goal[] {
  return [...DEMO_SNAPSHOT.goals, ...runtimeGoals];
}

export function addMockGoal(
  name: string,
  target_amount: number,
  target_date: string
): Goal {
  const goal: Goal = {
    id: `mock-goal-${nextId++}`,
    user_id: DEMO_SNAPSHOT.user.id,
    name,
    target_amount,
    target_date,
    current_progress: 0,
    monthly_required: 0,
    probability: 0,
    status: "active",
  };
  runtimeGoals.push(goal);
  return goal;
}

export function updateMockGoal(id: string, updates: Partial<Goal>) {
  const idx = runtimeGoals.findIndex((g) => g.id === id);
  if (idx !== -1) Object.assign(runtimeGoals[idx], updates);
}
