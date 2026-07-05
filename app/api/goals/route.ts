import { NextResponse } from "next/server";
import { getCustomerSnapshot } from "@/lib/supabase/queries";
import { supabaseServer, DEMO_USER_ID } from "@/lib/supabase/server";
import { addMockGoal, updateMockGoal } from "@/lib/supabase/mockGoalStore";
import { goalPlanningAgent } from "@/lib/agents/goalAgent";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const isSupabaseConfigured =
  supabaseUrl.length > 0 &&
  !supabaseUrl.includes("your-project") &&
  !supabaseUrl.includes("placeholder");

export async function GET() {
  try {
    const snapshot = await getCustomerSnapshot(DEMO_USER_ID);
    const { goalPlans } = await goalPlanningAgent({ snapshot });

    const goalsWithPlans = snapshot.goals.map((goal) => ({
      ...goal,
      plan: goalPlans?.find((p) => p.goalId === goal.id) ?? null,
    }));

    return NextResponse.json({ goals: goalsWithPlans });
  } catch (err) {
    console.error("Goals GET error:", err);
    return NextResponse.json({ error: "Failed to load goals" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name, target_amount, target_date } = body;

    if (!name || !target_amount || !target_date) {
      return NextResponse.json(
        { error: "name, target_amount, and target_date are required" },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured) {
      // Mock mode: add to in-memory store and compute plan
      const newGoal = addMockGoal(name, Number(target_amount), target_date);
      const snapshot = await getCustomerSnapshot(DEMO_USER_ID);
      const { goalPlans } = await goalPlanningAgent({ snapshot });
      const plan = goalPlans?.find((p) => p.goalId === newGoal.id) ?? null;

      if (plan) {
        updateMockGoal(newGoal.id, {
          monthly_required: plan.monthlyRequired,
          probability: plan.probability,
        });
      }

      return NextResponse.json({ goal: { ...newGoal, plan } }, { status: 201 });
    }

    const { data: newGoal, error: insertErr } = await supabaseServer
      .from("goals")
      .insert({
        user_id: DEMO_USER_ID,
        name,
        target_amount,
        target_date,
        current_progress: 0,
        monthly_required: 0,
        probability: 0,
        status: "active",
      })
      .select("*")
      .single();

    if (insertErr) throw insertErr;

    const snapshot = await getCustomerSnapshot(DEMO_USER_ID);
    const { goalPlans } = await goalPlanningAgent({ snapshot });
    const plan = goalPlans?.find((p) => p.goalId === newGoal.id) ?? null;

    if (plan) {
      await supabaseServer
        .from("goals")
        .update({
          monthly_required: plan.monthlyRequired,
          probability: plan.probability,
        })
        .eq("id", newGoal.id);
    }

    return NextResponse.json({ goal: { ...newGoal, plan } }, { status: 201 });
  } catch (err) {
    console.error("Goals POST error:", err);
    return NextResponse.json({ error: "Failed to create goal" }, { status: 500 });
  }
}
