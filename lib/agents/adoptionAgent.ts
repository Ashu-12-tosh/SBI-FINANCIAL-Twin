import type { AgentGraphState, AdoptionGap } from "@/types/agent";

/**
 * Digital Adoption Agent
 *
 * Responsibility: detect banking features the customer hasn't activated
 * (UPI, SIP, FD, Insurance) and produce a nudge for each gap. This is
 * pure rule-evaluation over account/product flags — no LLM needed, and
 * deliberately so: adoption gaps are binary facts (has_upi is true or
 * false), and a hackathon demo benefits from this agent being instant
 * and 100% reproducible rather than a network call away from failing.
 */
export async function digitalAdoptionAgent(
  state: AgentGraphState
): Promise<Partial<AgentGraphState>> {
  const { snapshot } = state;
  const gaps: AdoptionGap[] = [];

  const savingsAccounts = snapshot.accounts.filter((a) => a.type !== "current");
  const anyUpiActive = savingsAccounts.some((a) => a.has_upi);
  if (!anyUpiActive && savingsAccounts.length > 0) {
    gaps.push({
      feature: "UPI",
      status: "missing",
      nudge: "Activate UPI on your savings account for instant, fee-free transfers.",
    });
  }

  const hasActiveSIP = snapshot.sips.some((s) => s.status === "active");
  if (!hasActiveSIP) {
    gaps.push({
      feature: "SIP",
      status: "missing",
      nudge: "You don't have an active SIP. Starting one builds wealth automatically every month.",
    });
  }

  const hasActiveFD = snapshot.fds.some((fd) => fd.status === "active");
  const idleSavings = savingsAccounts.reduce((sum, a) => sum + a.balance, 0);
  if (!hasActiveFD && idleSavings > 50000) {
    gaps.push({
      feature: "FD",
      status: "missing",
      nudge: `You have ${idleSavings.toLocaleString("en-IN")} in savings earning low interest — a Fixed Deposit could do better.`,
    });
  }

  const hasInsurance = snapshot.transactions.some((t) => t.category === "insurance");
  if (!hasInsurance) {
    gaps.push({
      feature: "Insurance",
      status: "missing",
      nudge: "No active insurance plan detected. Consider term insurance for financial protection.",
    });
  }

  return { adoptionGaps: gaps };
}
