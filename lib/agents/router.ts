import type { AgentGraphState, AgentName, AgentTrace, IntentCategory, UserContext } from "@/types/agent";
import { generateJSON } from "@/lib/gemini/client";

interface RouterClassification {
  agents: string[];
  intentCategory: IntentCategory;
  confidence: number; // 0–100
  selectionReason: string;
  timeHorizon?: string | null;
  targetAmount?: number | null;
  specificItem?: string | null;
}

const ALL_AGENTS: AgentName[] = [
  "spending_analysis",
  "product_recommendation",
  "goal_planning",
  "digital_adoption",
  "budget_optimization",
  "home_loan_eligibility",
  "investment_planning",
  "retirement_advisor",
  "risk_assessment",
  "affordability_check",
  "spending_impact",
  "debt_analysis",
];

export async function routerNode(
  state: AgentGraphState
): Promise<Partial<AgentGraphState>> {
  const startedAt = Date.now();

  if (!state.userQuery) {
    const trace: AgentTrace = {
      agent: "router",
      startedAt,
      durationMs: Date.now() - startedAt,
      status: "skipped",
      reasoning: "Full-analysis mode — all core agents invoked without query classification.",
      outputSummary: "No query — full analysis",
      geminiUsed: false,
    };
    return {
      intent: ["spending_analysis", "product_recommendation", "goal_planning", "digital_adoption"],
      traces: [trace],
    };
  }

  let intent: AgentName[] = ["spending_analysis", "product_recommendation", "goal_planning"];
  let userContext: UserContext = { intentCategory: "general_financial" };
  let confidence = 0;
  let selectionReason = "";
  let status: AgentTrace["status"] = "fallback";
  let geminiUsed = false;
  let modelUsed: string | undefined;
  let tokenCount: number | undefined;
  let errorReason: string | undefined;

  try {
    const { result: classified, meta } = await generateJSON<RouterClassification>(
      buildRouterPrompt(state.userQuery)
    );

    const valid = (classified.agents ?? [])
      .filter((a) => (ALL_AGENTS as string[]).includes(a)) as AgentName[];

    if (valid.length > 0 && classified.intentCategory) {
      intent = valid;
      confidence = Math.max(0, Math.min(100, classified.confidence ?? 80));
      selectionReason = classified.selectionReason ?? "";
      userContext = {
        intentCategory: classified.intentCategory,
        timeHorizon: classified.timeHorizon ?? undefined,
        targetAmount: classified.targetAmount ?? undefined,
        specificItem: classified.specificItem ?? undefined,
      };
      status = "success";
      geminiUsed = true;
      modelUsed = meta.modelUsed;
      tokenCount = meta.tokenCount;
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    errorReason = message.includes("quota") || message.includes("429")
      ? "Gemini quota exceeded — using rule-based routing"
      : `Gemini error: ${message.slice(0, 120)}`;
    console.error("Router: classification failed:", errorReason);
    userContext = ruleFallbackIntent(state.userQuery);
    intent = intentsToAgents(userContext.intentCategory);
    confidence = 75;
    selectionReason = `Rule-based: "${userContext.intentCategory}"`;
  }

  const intentLabel = userContext.intentCategory.replace(/_/g, " ");
  const trace: AgentTrace = {
    agent: "router",
    startedAt,
    durationMs: Date.now() - startedAt,
    status,
    reasoning: selectionReason || `Detected intent: ${intentLabel}. Routing to ${intent.length} specialized agent${intent.length !== 1 ? "s" : ""}.`,
    outputSummary: `Intent: ${intentLabel} • ${intent.length} agents selected`,
    confidence,
    selectionReason,
    geminiUsed,
    modelUsed,
    tokenCount,
    errorReason,
  };

  return { intent, userContext, traces: [trace] };
}

function buildRouterPrompt(query: string): string {
  return `You are an expert financial query classifier for an SBI banking AI assistant in India.
Analyze the customer's question, understand the intent deeply, and select the best specialized agent pipeline.

Customer question: "${query}"

━━━ INTENT CATEGORIES ━━━
- saving_money: how to save more, cut expenses, increase monthly savings
- house_purchase: buying house/flat/property/apartment
- car_purchase: buying car/bike/vehicle/scooter
- retirement_planning: retirement corpus, pension, retiring early, post-retirement
- investment_advice: FD, mutual fund, SIP, where/how to invest, returns comparison
- loan_advice: taking a loan, home/personal/car loan, EMI calculation, loan eligibility
- budget_planning: monthly budget, income allocation, 50/30/20 rule
- expense_analysis: overspending, category spending, expense breakdown, "where is my money going"
- credit_card_advice: credit card bills, credit score, debt repayment, revolving credit
- insurance: life/health/term insurance, coverage, premiums
- emergency_fund: emergency corpus, liquid savings, rainy day fund
- tax_saving: save tax, 80C, ELSS, NPS, HRA deductions
- goal_planning: "am I on track for my goals?", existing financial goals, goal progress
- purchase_advice: "should I buy [specific item]?" — discretionary purchase evaluation (phone, laptop, appliance, jewelry, vacation)
- multi_goal_planning: user mentions 2 or more distinct financial goals together (e.g., "buy a house AND retire early", "save more, buy a car, and plan for retirement")
- general_financial: general financial health, net worth, overall financial advice

━━━ AGENT PIPELINE OPTIONS ━━━
- spending_analysis: Analyzes transaction data, finds spending patterns and overspend
- budget_optimization: Finds budget cuts, savings opportunities, optimizes allocation
- home_loan_eligibility: Computes home loan eligibility, down payment, EMI analysis
- investment_planning: SIP recommendations, instrument allocation, return projections
- retirement_advisor: Retirement corpus calculation, monthly SIP needed, timeline
- risk_assessment: Risk profile (conservative/moderate/aggressive), instrument suitability
- affordability_check: Can customer afford a specific purchase? Budget ceiling, timeline
- spending_impact: Impact of a purchase on monthly cash flow and savings rate
- debt_analysis: Debt-to-income ratio, high-interest debt, repayment strategy
- goal_planning: Tracks existing goals, probability, monthly required
- product_recommendation: Recommends SBI banking products (SIP, FD, loans, insurance)
- digital_adoption: Digital banking feature usage analysis

━━━ ROUTING RULES ━━━
saving_money → [spending_analysis, budget_optimization, product_recommendation]
house_purchase → [home_loan_eligibility, investment_planning, product_recommendation]
car_purchase → [affordability_check, spending_impact, product_recommendation]
retirement_planning → [retirement_advisor, investment_planning, risk_assessment]
investment_advice → [investment_planning, product_recommendation]
loan_advice → [home_loan_eligibility, debt_analysis, product_recommendation]
budget_planning → [spending_analysis, budget_optimization]
expense_analysis → [spending_analysis, budget_optimization]
credit_card_advice → [debt_analysis, spending_analysis, product_recommendation]
insurance → [product_recommendation]
emergency_fund → [spending_analysis, goal_planning]
tax_saving → [product_recommendation, goal_planning]
goal_planning → [goal_planning, investment_planning]
purchase_advice → [affordability_check, spending_impact]
multi_goal_planning → [spending_analysis, budget_optimization, investment_planning, retirement_advisor, risk_assessment, goal_planning]
general_financial → [spending_analysis, goal_planning, product_recommendation]

Return ONLY valid JSON (no markdown, no explanation):
{
  "agents": ["home_loan_eligibility", "investment_planning", "product_recommendation"],
  "intentCategory": "house_purchase",
  "confidence": 96,
  "selectionReason": "Customer is asking about purchasing a house in 3 years. Selected home loan eligibility for affordability analysis, investment planning for SIP to build down payment, and product recommendation for SBI home loan.",
  "timeHorizon": "3 years",
  "targetAmount": null,
  "specificItem": "house"
}

Rules:
- confidence: 90-99 for clear single-intent questions; 70-89 for ambiguous; 60-70 for vague
- selectionReason: 1-2 sentences explaining why these specific agents were picked
- timeHorizon: extract if mentioned (e.g. "3 years", "5 years", "6 months"), else null
- targetAmount: extract numeric INR value if mentioned (e.g. 5000000 for "50 lakhs"), else null
- specificItem: the main subject (house, car, iPhone 15, bike, laptop), else null
- Always use the exact pipeline from the routing rules above`;
}

function ruleFallbackIntent(query: string): UserContext {
  const q = query.toLowerCase();

  const timeHorizonMatch = q.match(/(\d+)\s*(year|yr|month)/);
  const timeHorizon = timeHorizonMatch
    ? `${timeHorizonMatch[1]} ${timeHorizonMatch[2]}${parseInt(timeHorizonMatch[1]) > 1 ? "s" : ""}`
    : undefined;

  const croreMatch = q.match(/(\d+\.?\d*)\s*crore/);
  const lakhMatch = q.match(/(\d+\.?\d*)\s*lakh/);
  const targetAmount = croreMatch
    ? parseFloat(croreMatch[1]) * 10_000_000
    : lakhMatch
    ? parseFloat(lakhMatch[1]) * 100_000
    : undefined;

  // Multi-goal detection: 2+ distinct financial goal areas in one query
  const goalFlags = [
    q.includes("house") || q.includes("flat") || q.includes("property"),
    q.includes(" car") || q.startsWith("car") || q.includes("vehicle"),
    q.includes("retire") || q.includes("pension"),
    q.includes("emergency fund") || q.includes("emergency corpus"),
    q.includes("invest") || q.includes("sip") || q.includes("mutual fund"),
    q.includes("debt") || q.includes("loan"),
    q.includes("tax") || q.includes("80c"),
    q.includes("save") || q.includes("saving"),
  ];
  const goalCount = goalFlags.filter(Boolean).length;
  const hasConnector = q.includes(" and ") || q.includes(",") || q.includes("also") || q.includes("multiple") || q.includes("all my") || q.includes("roadmap") || q.includes("overall") || q.includes("plan my");
  if (goalCount >= 2 && hasConnector) {
    return { intentCategory: "multi_goal_planning" };
  }

  // Check specific patterns BEFORE generic single-word patterns
  if (q.includes("credit card") || q.includes("cc bill") || q.includes("card bill") || q.includes("credit score")) {
    return { intentCategory: "credit_card_advice" };
  }
  if ((q.includes(" car") || q.startsWith("car")) || q.includes("bike") || q.includes("vehicle") || q.includes("scooter")) {
    return { intentCategory: "car_purchase", timeHorizon, targetAmount, specificItem: "car" };
  }
  if (q.includes("house") || q.includes("flat") || q.includes("property") || q.includes("apartment")) {
    return { intentCategory: "house_purchase", timeHorizon, targetAmount, specificItem: "house" };
  }
  if (q.includes("iphone") || q.includes("laptop") || q.includes("macbook") || q.includes("should i buy")) {
    const item = q.includes("iphone") ? "iPhone" : q.includes("laptop") ? "laptop" : q.includes("macbook") ? "MacBook" : "item";
    return { intentCategory: "purchase_advice", specificItem: item, targetAmount };
  }
  if (q.includes("retire") || q.includes("pension") || q.includes("retirement")) {
    return { intentCategory: "retirement_planning", timeHorizon, targetAmount };
  }
  // Tax must come BEFORE save to avoid "save tax" matching saving_money
  if (q.includes("tax") || q.includes("80c") || q.includes("elss") || q.includes("nps") || q.includes("deduction") || q.includes("tax saving")) {
    return { intentCategory: "tax_saving" };
  }
  if (q.includes("budget") || q.includes("allocation") || q.includes("plan my month")) {
    return { intentCategory: "budget_planning" };
  }
  if (q.includes("save") || q.includes("saving") || q.includes("savings")) {
    return { intentCategory: "saving_money", timeHorizon };
  }
  if (q.includes("spend") || q.includes("overspend") || q.includes("expense")) {
    return { intentCategory: "expense_analysis" };
  }
  if (q.includes("invest") || q.includes("fd") || q.includes("sip") || q.includes("mutual fund") || q.includes("return")) {
    return { intentCategory: "investment_advice", timeHorizon, targetAmount };
  }
  if (q.includes("loan") || q.includes("emi") || q.includes("borrow") || q.includes("eligible")) {
    return { intentCategory: "loan_advice", timeHorizon, targetAmount };
  }
  if (q.includes("insurance") || q.includes("term plan") || q.includes("health cover")) {
    return { intentCategory: "insurance" };
  }
  if (q.includes("emergency") || q.includes("backup fund")) {
    return { intentCategory: "emergency_fund" };
  }
  if (q.includes("goal") || q.includes("on track") || q.includes("progress")) {
    return { intentCategory: "goal_planning", timeHorizon, targetAmount };
  }
  return { intentCategory: "general_financial", timeHorizon, targetAmount };
}

export function intentsToAgents(intent: IntentCategory): AgentName[] {
  switch (intent) {
    case "saving_money":
      return ["spending_analysis", "budget_optimization", "product_recommendation"];
    case "house_purchase":
      return ["home_loan_eligibility", "investment_planning", "product_recommendation"];
    case "car_purchase":
      return ["affordability_check", "spending_impact", "product_recommendation"];
    case "retirement_planning":
      return ["retirement_advisor", "investment_planning", "risk_assessment"];
    case "investment_advice":
      return ["investment_planning", "product_recommendation"];
    case "loan_advice":
      return ["home_loan_eligibility", "debt_analysis", "product_recommendation"];
    case "budget_planning":
    case "expense_analysis":
      return ["spending_analysis", "budget_optimization"];
    case "credit_card_advice":
      return ["debt_analysis", "spending_analysis", "product_recommendation"];
    case "insurance":
      return ["product_recommendation"];
    case "emergency_fund":
      return ["spending_analysis", "goal_planning"];
    case "tax_saving":
      return ["product_recommendation", "goal_planning"];
    case "goal_planning":
      return ["goal_planning", "investment_planning"];
    case "purchase_advice":
      return ["affordability_check", "spending_impact"];
    case "multi_goal_planning":
      return ["spending_analysis", "budget_optimization", "investment_planning", "retirement_advisor", "risk_assessment", "goal_planning"];
    default:
      return ["spending_analysis", "goal_planning", "product_recommendation"];
  }
}
