import { NextResponse } from "next/server";
import { getCustomerSnapshot } from "@/lib/supabase/queries";
import { DEMO_USER_ID } from "@/lib/supabase/server";
import { runChatQuery } from "@/lib/agents/runGraph";
import type { ChatTurn } from "@/types/agent";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const message = typeof body?.message === "string" ? body.message.trim() : "";
    const history: ChatTurn[] = Array.isArray(body?.history) ? body.history : [];

    if (!message) {
      return NextResponse.json({ error: "message is required" }, { status: 400 });
    }

    const snapshot = await getCustomerSnapshot(DEMO_USER_ID);
    const result = await runChatQuery(snapshot, message, history);

    return NextResponse.json({
      reply: result.finalResponse ?? "I couldn't generate a response — please try again.",
      intent: result.intent,
      traces: result.traces ?? [],
      userContext: result.userContext,
    });
  } catch (err) {
    console.error("Chat API error:", err);
    return NextResponse.json(
      { error: "Failed to process chat message" },
      { status: 500 }
    );
  }
}
