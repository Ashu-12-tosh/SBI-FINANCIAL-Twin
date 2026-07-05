import { NextResponse } from "next/server";
import { supabaseServer, DEMO_USER_ID } from "@/lib/supabase/server";

export async function GET() {
  try {
    const { data, error } = await supabaseServer
      .from("alerts")
      .select("*")
      .eq("user_id", DEMO_USER_ID)
      .order("created_at", { ascending: false })
      .limit(20);

    if (error) throw error;
    return NextResponse.json({ alerts: data ?? [] });
  } catch (err) {
    console.error("Alerts GET error:", err);
    return NextResponse.json({ error: "Failed to load alerts" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { alertId, is_read } = body;

    if (!alertId) {
      return NextResponse.json({ error: "alertId is required" }, { status: 400 });
    }

    const { data, error } = await supabaseServer
      .from("alerts")
      .update({ is_read: is_read ?? true })
      .eq("id", alertId)
      .eq("user_id", DEMO_USER_ID)
      .select("*")
      .single();

    if (error) throw error;
    return NextResponse.json({ alert: data });
  } catch (err) {
    console.error("Alerts POST error:", err);
    return NextResponse.json({ error: "Failed to update alert" }, { status: 500 });
  }
}
