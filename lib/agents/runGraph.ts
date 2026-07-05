import { buildFinancialTwinGraph } from "./graph";
import type { AgentGraphState, ChatTurn, CustomerSnapshot } from "@/types/agent";

const compiledGraph = buildFinancialTwinGraph();

/**
 * Runs the full graph for a chat message. The router classifies intent
 * from userQuery, fans out to the relevant agents, and the response
 * synthesizer composes the final natural-language reply.
 *
 * conversationHistory carries the last few turns so the synthesizer can
 * resolve follow-ups like "what about last month" without the customer
 * re-stating context — see responseSynthesizer.ts for how it's used.
 */
export async function runChatQuery(
  snapshot: CustomerSnapshot,
  userQuery: string,
  conversationHistory: ChatTurn[] = []
): Promise<AgentGraphState> {
  const result = await compiledGraph.invoke({
    snapshot,
    userQuery,
    conversationHistory,
  });
  return result as AgentGraphState;
}

/**
 * Runs every analysis agent (no chat query, no routing) — used by the
 * dashboard and feed routes that need the full structured picture rather
 * than an answer to a specific question. Intent is set explicitly so the
 * router's conditional edge fans out to all four nodes.
 */
export async function runFullAnalysis(
  snapshot: CustomerSnapshot
): Promise<AgentGraphState> {
  const result = await compiledGraph.invoke({
    snapshot,
    intent: [
      "spending_analysis",
      "product_recommendation",
      "goal_planning",
      "digital_adoption",
    ],
  });
  return result as AgentGraphState;
}
