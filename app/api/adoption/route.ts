import { NextResponse } from "next/server";
import { getCustomerSnapshot } from "@/lib/supabase/queries";
import { DEMO_USER_ID } from "@/lib/supabase/server";
import { digitalAdoptionAgent } from "@/lib/agents/adoptionAgent";

export async function GET() {
  try {
    const snapshot = await getCustomerSnapshot(DEMO_USER_ID);
    const { adoptionGaps } = await digitalAdoptionAgent({ snapshot });
    return NextResponse.json({ gaps: adoptionGaps ?? [] });
  } catch (err) {
    console.error("Adoption API error:", err);
    return NextResponse.json(
      { error: "Failed to load adoption insights" },
      { status: 500 }
    );
  }
}
