import type { CustomerSnapshot } from "@/types/agent";

const DEMO_USER_ID = "00000000-0000-0000-0000-000000000001";

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().split("T")[0];
}

function monthsFromNow(n: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + n);
  return d.toISOString().split("T")[0];
}

export const DEMO_SNAPSHOT: CustomerSnapshot = {
  user: {
    id: DEMO_USER_ID,
    name: "Priya Sharma",
    email: "priya.sharma@email.com",
    phone: "+91-98765-43210",
    salary_account_no: "SBINXXXXXX1234",
    created_at: "2022-01-15T00:00:00Z",
  },
  accounts: [
    {
      id: "acc-salary",
      user_id: DEMO_USER_ID,
      type: "salary",
      balance: 38500,
      has_upi: true,
      opened_at: "2022-01-15T00:00:00Z",
    },
    {
      id: "acc-savings",
      user_id: DEMO_USER_ID,
      type: "savings",
      balance: 125000,
      has_upi: false,
      opened_at: "2022-03-01T00:00:00Z",
    },
    {
      id: "acc-current",
      user_id: DEMO_USER_ID,
      type: "current",
      balance: 12000,
      has_upi: false,
      opened_at: "2023-06-01T00:00:00Z",
    },
  ],
  transactions: [
    // Salary credits (last 3 months)
    { id: "t1", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(2), amount: 95000, type: "credit", category: "salary", merchant: "Employer Corp", description: "Monthly salary" },
    { id: "t2", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(32), amount: 95000, type: "credit", category: "salary", merchant: "Employer Corp", description: "Monthly salary" },
    { id: "t3", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(62), amount: 95000, type: "credit", category: "salary", merchant: "Employer Corp", description: "Monthly salary" },
    // Rent
    { id: "t4", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(3), amount: 22000, type: "debit", category: "rent", merchant: "Landlord", description: "Monthly rent" },
    { id: "t5", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(33), amount: 22000, type: "debit", category: "rent", merchant: "Landlord", description: "Monthly rent" },
    { id: "t6", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(63), amount: 22000, type: "debit", category: "rent", merchant: "Landlord", description: "Monthly rent" },
    // Food
    { id: "t7", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(5), amount: 3200, type: "debit", category: "food", merchant: "Swiggy", description: "Food delivery" },
    { id: "t8", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(8), amount: 2800, type: "debit", category: "food", merchant: "Zomato", description: "Food delivery" },
    { id: "t9", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(12), amount: 1900, type: "debit", category: "food", merchant: "Swiggy", description: "Food delivery" },
    { id: "t10", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(38), amount: 3500, type: "debit", category: "food", merchant: "Zomato", description: "Food delivery" },
    { id: "t11", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(42), amount: 2200, type: "debit", category: "food", merchant: "Swiggy", description: "Food delivery" },
    { id: "t12", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(68), amount: 2900, type: "debit", category: "food", merchant: "Zomato", description: "Food delivery" },
    // Groceries
    { id: "t13", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(6), amount: 4800, type: "debit", category: "groceries", merchant: "BigBasket", description: "Monthly groceries" },
    { id: "t14", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(36), amount: 5100, type: "debit", category: "groceries", merchant: "BigBasket", description: "Monthly groceries" },
    { id: "t15", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(66), amount: 4700, type: "debit", category: "groceries", merchant: "BigBasket", description: "Monthly groceries" },
    // Shopping (overspend)
    { id: "t16", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(4), amount: 8500, type: "debit", category: "shopping", merchant: "Amazon", description: "Online shopping" },
    { id: "t17", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(10), amount: 3200, type: "debit", category: "shopping", merchant: "Myntra", description: "Clothing" },
    { id: "t18", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(35), amount: 6800, type: "debit", category: "shopping", merchant: "Amazon", description: "Online shopping" },
    { id: "t19", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(65), amount: 4200, type: "debit", category: "shopping", merchant: "Flipkart", description: "Electronics" },
    // Entertainment (overspend)
    { id: "t20", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(7), amount: 2100, type: "debit", category: "entertainment", merchant: "BookMyShow", description: "Movies" },
    { id: "t21", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(15), amount: 1800, type: "debit", category: "entertainment", merchant: "Netflix/Spotify", description: "Subscriptions" },
    { id: "t22", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(37), amount: 2400, type: "debit", category: "entertainment", merchant: "BookMyShow", description: "Concert tickets" },
    { id: "t23", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(67), amount: 1600, type: "debit", category: "entertainment", merchant: "OTT platforms", description: "Streaming" },
    // Utilities
    { id: "t24", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(9), amount: 2200, type: "debit", category: "utilities", merchant: "TATA Power", description: "Electricity bill" },
    { id: "t25", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(39), amount: 2100, type: "debit", category: "utilities", merchant: "TATA Power", description: "Electricity bill" },
    { id: "t26", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(69), amount: 1950, type: "debit", category: "utilities", merchant: "TATA Power", description: "Electricity bill" },
    // Travel
    { id: "t27", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(11), amount: 3600, type: "debit", category: "travel", merchant: "Ola/Uber", description: "Transport" },
    { id: "t28", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(41), amount: 3800, type: "debit", category: "travel", merchant: "Ola/Uber", description: "Transport" },
    // EMI for personal loan
    { id: "t29", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(5), amount: 8500, type: "debit", category: "emi", merchant: "SBI Bank", description: "Personal loan EMI" },
    { id: "t30", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(35), amount: 8500, type: "debit", category: "emi", merchant: "SBI Bank", description: "Personal loan EMI" },
    { id: "t31", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(65), amount: 8500, type: "debit", category: "emi", merchant: "SBI Bank", description: "Personal loan EMI" },
    // Health
    { id: "t32", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(20), amount: 1500, type: "debit", category: "health", merchant: "Apollo Pharmacy", description: "Medicine" },
    { id: "t33", user_id: DEMO_USER_ID, account_id: "acc-salary", date: daysAgo(50), amount: 2800, type: "debit", category: "health", merchant: "Fortis Hospital", description: "Doctor visit" },
  ],
  fds: [
    // No active FD — opportunity for the agent to suggest one
  ],
  sips: [
    // No active SIP — opportunity for the agent to suggest one
  ],
  loans: [
    {
      id: "loan-personal",
      user_id: DEMO_USER_ID,
      type: "personal",
      principal: 300000,
      outstanding: 220000,
      emi: 8500,
      rate: 14.0,
    },
  ],
  goals: [
    {
      id: "goal-house",
      user_id: DEMO_USER_ID,
      name: "Buy a House",
      target_amount: 1500000,
      target_date: monthsFromNow(36),
      current_progress: 125000,
      monthly_required: 37500,
      probability: 45,
      status: "at_risk",
    },
    {
      id: "goal-emergency",
      user_id: DEMO_USER_ID,
      name: "Emergency Fund",
      target_amount: 300000,
      target_date: monthsFromNow(12),
      current_progress: 125000,
      monthly_required: 14583,
      probability: 62,
      status: "active",
    },
  ],
};
