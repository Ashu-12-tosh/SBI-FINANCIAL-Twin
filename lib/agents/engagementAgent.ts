import type { AgentGraphState } from "@/types/agent";
import type { EngagementFeedItem } from "@/types/db";
import { generateJSON } from "@/lib/gemini/client";

/**
 * Engagement Agent
 *
 * Responsibility: synthesize outputs from the Spending, Product
 * Recommendation, Goal Planning, and Digital Adoption agents into the
 * daily engagement feed — tips, opportunities, and rewards the customer
 * sees on repeat visits. This is the one agent that genuinely needs an
 * LLM: turning four agents' structured output into varied, non-repetitive
 * natural language the customer won't tune out after day three. Falls
 * back to templated copy if Gemini fails, so the feed is never empty.
 */
export async function engagementAgent(
  state: AgentGraphState
): Promise<Partial<AgentGraphState>> {
  const { snapshot, spendingInsights, recommendations, adoptionGaps, goalPlans } = state;

  const overspendCategory = spendingInsights?.find((s) => s.flag === "overspend");
  const topRecommendation = recommendations?.[0];
  const topGap = adoptionGaps?.[0];
  const atRiskGoal = goalPlans?.find((p) => p.probability < 50);

  const facts = {
    customerFirstName: snapshot.user.name.split(" ")[0],
    overspendCategory: overspendCategory
      ? { category: overspendCategory.category, trendPct: overspendCategory.trendPct }
      : null,
    topRecommendation: topRecommendation
      ? { product: topRecommendation.product, title: topRecommendation.title }
      : null,
    topAdoptionGap: topGap ? { feature: topGap.feature, nudge: topGap.nudge } : null,
    atRiskGoal: atRiskGoal
      ? { goalId: atRiskGoal.goalId, probability: atRiskGoal.probability }
      : null,
  };

  let feedItems: Omit<EngagementFeedItem, "id" | "user_id" | "created_at">[];
  try {
    const { result } = await generateJSON(buildFeedPrompt(facts));
    feedItems = result as Omit<EngagementFeedItem, "id" | "user_id" | "created_at">[];
  } catch (err) {
    console.error("EngagementAgent: Gemini call failed, using fallback feed", err);
    feedItems = fallbackFeed(facts);
  }

  const feed = feedItems.slice(0, 5).map((item, i) => ({
    id: `generated-${i}`,
    user_id: snapshot.user.id,
    created_at: new Date().toISOString(),
    ...item,
  }));

  return { feed };
}

function buildFeedPrompt(facts: Record<string, unknown>): string {
  return `You are writing a daily engagement feed for "${facts.customerFirstName}", a bank customer using an AI financial twin app.

Context (JSON):
${JSON.stringify(facts, null, 2)}

Write 3-5 short feed items (tips, opportunities, recommendations, rewards) based on this context.
Each item should be specific to the facts given, warm but not salesy, and under 2 sentences for the body.
Skip any item_type whose corresponding fact is null.

Respond with ONLY a JSON array, no markdown, in this exact shape:
[
  {
    "item_type": "tip" | "opportunity" | "investment" | "recommendation" | "reward",
    "title": "short title",
    "body": "1-2 sentence body",
    "action_label": "short CTA like 'Open FD' or null"
  }
]`;
}

function fallbackFeed(
  facts: Record<string, unknown>
): Omit<EngagementFeedItem, "id" | "user_id" | "created_at">[] {
  const items: Omit<EngagementFeedItem, "id" | "user_id" | "created_at">[] = [];

  const overspend = facts.overspendCategory as { category: string; trendPct: number } | null;
  if (overspend) {
    items.push({
      item_type: "tip",
      title: `Your ${overspend.category} spend is climbing`,
      body: `Up ${overspend.trendPct.toFixed(0)}% this month. A quick category budget could help rein it in.`,
      action_label: "Review spending",
    });
  }

  const rec = facts.topRecommendation as { product: string; title: string } | null;
  if (rec) {
    items.push({
      item_type: "recommendation",
      title: rec.title,
      body: `Based on your current accounts, this could be a good fit right now.`,
      action_label: `Explore ${rec.product}`,
    });
  }

  const gap = facts.topAdoptionGap as { feature: string; nudge: string } | null;
  if (gap) {
    items.push({
      item_type: "opportunity",
      title: `Try ${gap.feature}`,
      body: gap.nudge,
      action_label: `Activate ${gap.feature}`,
    });
  }

  const goal = facts.atRiskGoal as { probability: number } | null;
  if (goal) {
    items.push({
      item_type: "tip",
      title: "One of your goals needs attention",
      body: `Current pace puts you at ${goal.probability}% likelihood of hitting it on time.`,
      action_label: "View goal",
    });
  }

  items.push({
    item_type: "reward",
    title: "Weekly check-in streak",
    body: "You've checked your Financial Twin consistently this week — keep it up.",
    action_label: null,
  });

  return items;
}
