import { supabaseServer } from "./server";
import { DEMO_SNAPSHOT } from "./mockSnapshot";
import { getMockGoals } from "./mockGoalStore";
import type { CustomerSnapshot } from "@/types/agent";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const isSupabaseConfigured =
  supabaseUrl.length > 0 &&
  !supabaseUrl.includes("your-project") &&
  !supabaseUrl.includes("placeholder");

/**
 * Fetches everything needed to reason about a customer in one batch.
 * Falls back to demo mock data when Supabase credentials are not configured.
 */
export async function getCustomerSnapshot(
  userId: string
): Promise<CustomerSnapshot> {
  if (!isSupabaseConfigured) {
    console.info("[queries] Supabase not configured — using demo snapshot");
    return { ...DEMO_SNAPSHOT, goals: getMockGoals() };
  }

  const [
    { data: user, error: userErr },
    { data: accounts, error: accErr },
    { data: transactions, error: txnErr },
    { data: fds, error: fdErr },
    { data: sips, error: sipErr },
    { data: loans, error: loanErr },
    { data: goals, error: goalErr },
  ] = await Promise.all([
    supabaseServer.from("users").select("*").eq("id", userId).single(),
    supabaseServer.from("accounts").select("*").eq("user_id", userId),
    supabaseServer
      .from("transactions")
      .select("*")
      .eq("user_id", userId)
      .order("date", { ascending: false })
      .limit(200),
    supabaseServer.from("fixed_deposits").select("*").eq("user_id", userId),
    supabaseServer.from("sips").select("*").eq("user_id", userId),
    supabaseServer.from("loans").select("*").eq("user_id", userId),
    supabaseServer.from("goals").select("*").eq("user_id", userId),
  ]);

  const firstError =
    userErr || accErr || txnErr || fdErr || sipErr || loanErr || goalErr;
  if (firstError) {
    console.warn("[queries] Supabase error, falling back to demo snapshot:", firstError.message);
    return DEMO_SNAPSHOT;
  }

  return {
    user: user!,
    accounts: accounts ?? [],
    transactions: transactions ?? [],
    fds: fds ?? [],
    sips: sips ?? [],
    loans: loans ?? [],
    goals: goals ?? [],
  };
}
