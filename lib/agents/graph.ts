import { StateGraph, Annotation, START, END } from "@langchain/langgraph";
import type {
  AgentGraphState,
  AgentName,
  AgentTrace,
  ChatTurn,
  CustomerSnapshot,
  SpendingInsight,
  ProductRecommendation,
  AdoptionGap,
  GoalPlan,
  UserContext,
} from "@/types/agent";
import type { Alert, EngagementFeedItem } from "@/types/db";
import { routerNode } from "./router";
import { spendingAnalysisAgent } from "./spendingAgent";
import { productRecommendationAgent } from "./productRecAgent";
import { goalPlanningAgent } from "./goalAgent";
import { digitalAdoptionAgent } from "./adoptionAgent";
import { engagementAgent } from "./engagementAgent";
import { responseSynthesizerNode } from "./responseSynthesizer";
// Specialized agents
import { budgetOptimizationAgent } from "./budgetOptimizationAgent";
import { homeLoanAgent } from "./homeLoanAgent";
import { investmentPlanningAgent } from "./investmentPlanningAgent";
import { retirementAdvisorAgent } from "./retirementAdvisorAgent";
import { riskAssessmentAgent } from "./riskAssessmentAgent";
import { affordabilityAgent } from "./affordabilityAgent";
import { spendingImpactAgent } from "./spendingImpactAgent";
import { debtAnalysisAgent } from "./debtAnalysisAgent";

/**
 * LangGraph state schema.
 *
 * `traces` and `agentData` use custom reducers:
 * - traces: appends so parallel agents don't overwrite each other
 * - agentData: object-merges so each agent writes its own key
 */
const GraphState = Annotation.Root({
  snapshot: Annotation<CustomerSnapshot>(),
  userQuery: Annotation<string | undefined>(),
  conversationHistory: Annotation<ChatTurn[] | undefined>(),
  intent: Annotation<AgentName[] | undefined>(),
  userContext: Annotation<UserContext | undefined>(),
  spendingInsights: Annotation<SpendingInsight[] | undefined>(),
  recommendations: Annotation<ProductRecommendation[] | undefined>(),
  adoptionGaps: Annotation<AdoptionGap[] | undefined>(),
  goalPlans: Annotation<GoalPlan[] | undefined>(),
  alerts: Annotation<Alert[] | undefined>(),
  feed: Annotation<EngagementFeedItem[] | undefined>(),
  finalResponse: Annotation<string | undefined>(),
  traces: Annotation<AgentTrace[]>({
    reducer: (prev: AgentTrace[] | undefined, next: AgentTrace[] | undefined) => [
      ...(prev ?? []),
      ...(next ?? []),
    ],
    default: () => [] as AgentTrace[],
  }),
  agentData: Annotation<Record<string, unknown>>({
    reducer: (prev: Record<string, unknown> | undefined, next: Record<string, unknown> | undefined) => ({
      ...(prev ?? {}),
      ...(next ?? {}),
    }),
    default: () => ({} as Record<string, unknown>),
  }),
});

/** All possible agent nodes the router can dispatch to (parallel execution). */
const ALL_ROUTABLE_AGENTS: AgentName[] = [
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

/**
 * Builds and compiles the Financial Twin agent graph.
 *
 * Architecture (dynamic routing):
 *
 *  ┌─────────────────────────────────────────────────────────────────────┐
 *  │                           ROUTER NODE                               │
 *  │  Gemini classifies intent → selects specialized agent pipeline      │
 *  └─────────────────┬───────────────────────────────────────────────────┘
 *                    │ conditional edges (only selected agents run)
 *         ┌──────────┼──────────┬──────────┬──────────┐  ...8 more
 *         ▼          ▼          ▼          ▼          ▼
 *   spending_    budget_    home_loan_  investment_  retirement_
 *   analysis     optim.     eligibility planning     advisor     ...
 *         └──────────┴──────────┴──────────┴──────────┘
 *                              ▼
 *                  response_synthesizer
 *                              ▼
 *                             END
 */
export function buildFinancialTwinGraph() {
  const graph = new StateGraph(GraphState)
    // Core agents
    .addNode("router", routerNode)
    .addNode("spending_analysis", spendingAnalysisAgent)
    .addNode("product_recommendation", productRecommendationAgent)
    .addNode("goal_planning", goalPlanningAgent)
    .addNode("digital_adoption", digitalAdoptionAgent)
    .addNode("response_synthesizer", responseSynthesizerNode)
    // Specialized agents
    .addNode("budget_optimization", budgetOptimizationAgent)
    .addNode("home_loan_eligibility", homeLoanAgent)
    .addNode("investment_planning", investmentPlanningAgent)
    .addNode("retirement_advisor", retirementAdvisorAgent)
    .addNode("risk_assessment", riskAssessmentAgent)
    .addNode("affordability_check", affordabilityAgent)
    .addNode("spending_impact", spendingImpactAgent)
    .addNode("debt_analysis", debtAnalysisAgent)
    // Routing
    .addEdge(START, "router")
    .addConditionalEdges("router", routeToAgents)
    // All agents → synthesizer
    .addEdge("spending_analysis", "response_synthesizer")
    .addEdge("product_recommendation", "response_synthesizer")
    .addEdge("goal_planning", "response_synthesizer")
    .addEdge("digital_adoption", "response_synthesizer")
    .addEdge("budget_optimization", "response_synthesizer")
    .addEdge("home_loan_eligibility", "response_synthesizer")
    .addEdge("investment_planning", "response_synthesizer")
    .addEdge("retirement_advisor", "response_synthesizer")
    .addEdge("risk_assessment", "response_synthesizer")
    .addEdge("affordability_check", "response_synthesizer")
    .addEdge("spending_impact", "response_synthesizer")
    .addEdge("debt_analysis", "response_synthesizer")
    .addEdge("response_synthesizer", END);

  return graph.compile();
}

function routeToAgents(state: AgentGraphState): AgentName[] {
  return state.intent ?? [
    "spending_analysis",
    "product_recommendation",
    "goal_planning",
  ];
}

export { engagementAgent };
