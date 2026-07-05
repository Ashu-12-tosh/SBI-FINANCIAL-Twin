import { describe, it, expect } from "vitest";
import { goalPlanningAgent } from "../../lib/agents/goalAgent";
import type { CustomerSnapshot } from "../../types/agent";
import type { Goal, Transaction } from "../../types/db";

function makeSnapshot(goals: Goal[], transactions: Transaction[] = []): CustomerSnapshot {
  return {
    user: {
      id: "u1",
      name: "Test User",
      email: "t@example.com",
      phone: "+91-0",
      salary_account_no: "X",
      created_at: new Date().toISOString(),
    },
    accounts: [],
    transactions,
    fds: [],
    sips: [],
    loans: [],
    goals,
  };
}

function futureDate(monthsAhead: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + monthsAhead);
  return d.toISOString().split("T")[0];
}

describe("goalPlanningAgent", () => {
  it("computes monthly required as the remaining gap divided by months left", async () => {
    const goal: Goal = {
      id: "g1",
      user_id: "u1",
      name: "Buy a car",
      target_amount: 240000,
      target_date: futureDate(12),
      current_progress: 0,
      monthly_required: 0,
      probability: 0,
      status: "active",
    };
    const result = await goalPlanningAgent({ snapshot: makeSnapshot([goal]) });
    const plan = result.goalPlans?.[0];
    expect(plan).toBeDefined();
    expect(plan!.monthlyRequired).toBe(20000);
  });

  it("gives zero monthly required when the goal is already fully funded", async () => {
    const goal: Goal = {
      id: "g1",
      user_id: "u1",
      name: "Emergency fund",
      target_amount: 100000,
      target_date: futureDate(6),
      current_progress: 100000,
      monthly_required: 0,
      probability: 0,
      status: "active",
    };
    const result = await goalPlanningAgent({ snapshot: makeSnapshot([goal]) });
    expect(result.goalPlans?.[0].monthlyRequired).toBe(0);
  });

  it("lowers probability when actual savings rate is below what's required", async () => {
    const goal: Goal = {
      id: "g1",
      user_id: "u1",
      name: "Big goal",
      target_amount: 1000000,
      target_date: futureDate(6),
      current_progress: 0,
      monthly_required: 0,
      probability: 0,
      status: "active",
    };
    const result = await goalPlanningAgent({ snapshot: makeSnapshot([goal]) });
    expect(result.goalPlans?.[0].probability).toBeLessThan(50);
  });

  it("never returns a negative monthsRemaining even for a past target date", async () => {
    const goal: Goal = {
      id: "g1",
      user_id: "u1",
      name: "Overdue goal",
      target_amount: 50000,
      target_date: futureDate(-3),
      current_progress: 10000,
      monthly_required: 0,
      probability: 0,
      status: "active",
    };
    const result = await goalPlanningAgent({ snapshot: makeSnapshot([goal]) });
    expect(result.goalPlans?.[0].monthsRemaining).toBeGreaterThanOrEqual(1);
  });

  it("produces at most 4 milestones", async () => {
    const goal: Goal = {
      id: "g1",
      user_id: "u1",
      name: "Long goal",
      target_amount: 500000,
      target_date: futureDate(36),
      current_progress: 0,
      monthly_required: 0,
      probability: 0,
      status: "active",
    };
    const result = await goalPlanningAgent({ snapshot: makeSnapshot([goal]) });
    expect(result.goalPlans?.[0].milestones.length).toBeLessThanOrEqual(4);
  });
});
