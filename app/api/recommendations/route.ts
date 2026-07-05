import { NextResponse } from "next/server";
import { getCustomerSnapshot } from "@/lib/supabase/queries";
import { DEMO_USER_ID } from "@/lib/supabase/server";
import { spendingAnalysisAgent } from "@/lib/agents/spendingAgent";
import { productRecommendationAgent } from "@/lib/agents/productRecAgent";

export async function GET() {
  try {
    const snapshot = await getCustomerSnapshot(DEMO_USER_ID);
    // Product Recommendation Agent uses spending insights as input (e.g. to
    // avoid recommending an FD to someone already overspending), so run
    // Spending Analysis first rather than calling productRecommendationAgent
    // directly with an empty insights array.
    const { spendingInsights } = await spendingAnalysisAgent({ snapshot });
    const { recommendations } = await productRecommendationAgent({
      snapshot,
      spendingInsights,
    });

    return NextResponse.json({ recommendations: recommendations ?? [] });
  } catch (err) {
    console.error("Recommendations API error:", err);
    return NextResponse.json(
      { error: "Failed to load recommendations" },
      { status: 500 }
    );
  }
}
