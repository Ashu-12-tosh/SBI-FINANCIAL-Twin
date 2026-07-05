/**
 * Smoke test: builds the agent graph and runs it against an in-memory
 * mock snapshot, with Gemini calls mocked out, to verify the StateGraph
 * wiring (router -> conditional fan-out -> response synthesizer) works
 * at runtime, not just at the type level. Not part of the app bundle —
 * run manually with `npx tsx scripts/test-graph.ts`.
 */
import { buildFinancialTwinGraph } from "../lib/agents/graph";
import type { CustomerSnapshot } from "../types/agent";

const mockSnapshot: CustomerSnapshot = {
  user: {
    id: "test-user",
    name: "Test User",
    email: "test@example.com",
    phone: "+91-0000000000",
    salary_account_no: "TEST0001",
    created_at: new Date().toISOString(),
  },
  accounts: [
    {
      id: "acc-1",
      user_id: "test-user",
      type: "savings",
      balance: 150000,
      has_upi: false,
      opened_at: new Date().toISOString(),
    },
  ],
  transactions: [
    {
      id: "t1",
      user_id: "test-user",
      account_id: "acc-1",
      date: new Date().toISOString().split("T")[0],
      amount: 95000,
      type: "credit",
      category: "salary",
      merchant: "Employer",
      description: "Salary",
    },
    {
      id: "t2",
      user_id: "test-user",
      account_id: "acc-1",
      date: new Date().toISOString().split("T")[0],
      amount: 5000,
      type: "debit",
      category: "food",
      merchant: "Zomato",
      description: "Food",
    },
  ],
  fds: [],
  sips: [],
  loans: [],
  goals: [
    {
      id: "g1",
      user_id: "test-user",
      name: "Buy a Car",
      target_amount: 800000,
      target_date: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365 * 2).toISOString(),
      current_progress: 100000,
      monthly_required: 0,
      probability: 0,
      status: "active",
    },
  ],
};

async function main() {
  console.log("Building graph...");
  const graph = buildFinancialTwinGraph();
  console.log("Graph compiled successfully.");

  console.log("\n--- Running full analysis (no userQuery) ---");
  const fullResult = await graph.invoke({
    snapshot: mockSnapshot,
    intent: [
      "spending_analysis",
      "product_recommendation",
      "goal_planning",
      "digital_adoption",
    ],
  });

  console.log("spendingInsights:", JSON.stringify(fullResult.spendingInsights, null, 2));
  console.log("goalPlans:", JSON.stringify(fullResult.goalPlans, null, 2));
  console.log("adoptionGaps:", JSON.stringify(fullResult.adoptionGaps, null, 2));
  console.log("recommendations (fallback expected, no API key):", JSON.stringify(fullResult.recommendations, null, 2));

  console.log("\n--- Running chat query (router + synthesizer path) ---");
  const chatResult = await graph.invoke({
    snapshot: mockSnapshot,
    userQuery: "How much did I spend on food this month?",
  });
  console.log("intent (router output, fallback-to-all expected):", chatResult.intent);
  console.log("finalResponse:", chatResult.finalResponse);

  console.log("\nSmoke test passed: graph executed end-to-end without throwing.");
}

main().catch((err) => {
  console.error("Smoke test FAILED:", err);
  process.exit(1);
});
