import { NextResponse } from "next/server";
import { getCustomerSnapshot } from "@/lib/supabase/queries";
import { supabaseServer, DEMO_USER_ID } from "@/lib/supabase/server";
import { runFullAnalysis } from "@/lib/agents/runGraph";
import { engagementAgent } from "@/lib/agents/engagementAgent";

export async function GET() {
  try {
    // Serve cached feed from today if it exists, to avoid re-running the
    // full agent pipeline (4 agents + Gemini) on every page view.
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const { data: cached } = await supabaseServer
      .from("engagement_feed")
      .select("*")
      .eq("user_id", DEMO_USER_ID)
      .gte("created_at", startOfDay.toISOString())
      .order("created_at", { ascending: false });

    if (cached && cached.length > 0) {
      return NextResponse.json({ feed: cached });
    }

    const snapshot = await getCustomerSnapshot(DEMO_USER_ID);
    const analysisResult = await runFullAnalysis(snapshot);
    const { feed } = await engagementAgent({ ...analysisResult, snapshot });

    if (!feed || feed.length === 0) {
      return NextResponse.json({ feed: [] });
    }

    const { data: inserted, error } = await supabaseServer
      .from("engagement_feed")
      .insert(
        feed.map((item) => ({
          user_id: DEMO_USER_ID,
          item_type: item.item_type,
          title: item.title,
          body: item.body,
          action_label: item.action_label,
        }))
      )
      .select("*");

    if (error) {
      console.error("Failed to persist feed:", error);
      return NextResponse.json({ feed });
    }

    return NextResponse.json({ feed: inserted });
  } catch (err) {
    console.error("Feed API error:", err);
    return NextResponse.json({ error: "Failed to load feed" }, { status: 500 });
  }
}
