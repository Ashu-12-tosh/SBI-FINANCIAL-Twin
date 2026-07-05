export type AccountType = "savings" | "salary" | "current";
export type TxnType = "debit" | "credit";
export type TxnCategory =
  | "food"
  | "groceries"
  | "rent"
  | "utilities"
  | "shopping"
  | "entertainment"
  | "travel"
  | "health"
  | "transfer"
  | "salary"
  | "investment"
  | "emi"
  | "insurance"
  | "other";

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  salary_account_no: string;
  created_at: string;
}

export interface Account {
  id: string;
  user_id: string;
  type: AccountType;
  balance: number;
  has_upi: boolean;
  opened_at: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  account_id: string;
  date: string;
  amount: number;
  type: TxnType;
  category: TxnCategory;
  merchant: string;
  description: string;
}

export interface FixedDeposit {
  id: string;
  user_id: string;
  principal: number;
  rate: number;
  tenure_months: number;
  maturity_date: string;
  status: "active" | "matured" | "closed";
}

export interface SIP {
  id: string;
  user_id: string;
  fund_name: string;
  monthly_amount: number;
  start_date: string;
  status: "active" | "paused" | "stopped";
}

export interface Loan {
  id: string;
  user_id: string;
  type: "home" | "auto" | "personal" | "education";
  principal: number;
  outstanding: number;
  emi: number;
  rate: number;
}

export interface Goal {
  id: string;
  user_id: string;
  name: string;
  target_amount: number;
  target_date: string;
  current_progress: number;
  monthly_required: number;
  probability: number;
  status: "active" | "achieved" | "at_risk";
}

export interface Alert {
  id: string;
  user_id: string;
  type: string;
  title: string;
  message: string;
  severity: "info" | "warning" | "success" | "critical";
  is_read: boolean;
  created_at: string;
}

export interface Insight {
  id: string;
  user_id: string;
  agent_source: string;
  content: string;
  created_at: string;
}

export interface EngagementFeedItem {
  id: string;
  user_id: string;
  item_type: "tip" | "opportunity" | "investment" | "recommendation" | "reward";
  title: string;
  body: string;
  action_label: string | null;
  created_at: string;
}
