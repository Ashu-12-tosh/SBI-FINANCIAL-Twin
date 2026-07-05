import type {
  Account,
  Alert,
  EngagementFeedItem,
  FixedDeposit,
  Goal,
  Insight,
  Loan,
  SIP,
  Transaction,
  User,
} from "./db";

export type AgentName =
  | "spending_analysis"
  | "product_recommendation"
  | "goal_planning"
  | "digital_adoption"
  | "engagement"
  | "router"
  | "response_synthesizer"
  // ── Specialized agents (dynamically routed per intent) ──
  | "budget_optimization"      // saving_money pipeline
  | "home_loan_eligibility"    // house_purchase pipeline
  | "investment_planning"      // house_purchase, investment_advice, goal_planning
  | "retirement_advisor"       // retirement_planning pipeline
  | "risk_assessment"          // retirement_planning pipeline
  | "affordability_check"      // car_purchase, purchase_advice pipelines
  | "spending_impact"          // car_purchase, purchase_advice pipelines
  | "debt_analysis";           // credit_card_advice, loan_advice pipelines

export type IntentCategory =
  | "saving_money"
  | "house_purchase"
  | "car_purchase"
  | "retirement_planning"
  | "investment_advice"
  | "loan_advice"
  | "budget_planning"
  | "expense_analysis"
  | "credit_card_advice"
  | "insurance"
  | "emergency_fund"
  | "tax_saving"
  | "goal_planning"
  | "purchase_advice"      // "Should I buy an iPhone/laptop/etc?" — impulse purchase check
  | "multi_goal_planning"  // User mentions 2+ distinct financial goals in one query
  | "general_financial";

export interface UserContext {
  intentCategory: IntentCategory;
  timeHorizon?: string;   // e.g. "3 years"
  targetAmount?: number;  // e.g. 5000000
  specificItem?: string;  // e.g. "house", "car", "iPhone"
}

/** Execution record emitted by every agent node. Surfaces in the UI as the "Agent Trace" panel. */
export interface AgentTrace {
  agent: AgentName;
  startedAt: number;    // Unix ms timestamp
  durationMs: number;
  status: "success" | "fallback" | "skipped";
  reasoning: string;    // Why this agent was selected and what it found
  outputSummary: string; // Key metric always visible: "Eligibility ₹57L • EMI ₹51k • Down payment ₹14.25L"
  // Gemini metadata
  geminiUsed?: boolean;
  modelUsed?: string;
  tokenCount?: number;
  errorReason?: string;
  // Router-specific
  confidence?: number;  // 0–100, only emitted by the router
  selectionReason?: string; // Why these agents were picked
}

export interface CustomerSnapshot {
  user: User;
  accounts: Account[];
  transactions: Transaction[];
  fds: FixedDeposit[];
  sips: SIP[];
  loans: Loan[];
  goals: Goal[];
}

export interface SpendingInsight {
  category: string;
  amount: number;
  pctOfTotal: number;
  trendPct: number; // vs previous month, +ve = increase
  flag?: "overspend" | "normal" | "underspend";
}

export interface ProductRecommendation {
  product: "FD" | "SIP" | "Insurance" | "Loan";
  title: string;
  rationale: string;
  estimatedBenefit?: string;
  priority: "high" | "medium" | "low";
}

export interface AdoptionGap {
  feature: "UPI" | "SIP" | "FD" | "Insurance";
  status: "missing" | "underused";
  nudge: string;
}

export interface GoalPlan {
  goalId: string;
  monthlyRequired: number;
  monthsRemaining: number;
  probability: number; // 0-100
  reasoning?: string;
  milestones: { date: string; targetSaved: number }[];
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface AgentGraphState {
  snapshot: CustomerSnapshot;
  userQuery?: string;
  conversationHistory?: ChatTurn[];
  intent?: AgentName[];
  userContext?: UserContext;
  spendingInsights?: SpendingInsight[];
  recommendations?: ProductRecommendation[];
  adoptionGaps?: AdoptionGap[];
  goalPlans?: GoalPlan[];
  alerts?: Alert[];
  feed?: EngagementFeedItem[];
  finalResponse?: string;
  traces?: AgentTrace[];
  /** Flexible bag for specialized agent outputs. Each agent writes its own key.
   *  Reducer merges objects so parallel agents don't overwrite each other. */
  agentData?: Record<string, unknown>;
}
