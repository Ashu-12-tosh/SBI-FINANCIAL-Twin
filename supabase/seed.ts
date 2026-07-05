/**
 * Seeds Supabase with one realistic demo customer: salary account,
 * savings account, 6 months of transactions across all categories,
 * an FD, no SIP (intentional — triggers the Digital Adoption Agent),
 * UPI disabled on savings (also intentional), and two goals.
 *
 * Run: npm run seed
 * Requires .env.local with SUPABASE_SERVICE_ROLE_KEY set.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const DEMO_USER_ID =
  process.env.DEMO_USER_ID ?? "00000000-0000-0000-0000-000000000001";

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local"
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey);

function isoDate(d: Date) {
  return d.toISOString().split("T")[0];
}

function monthsAgo(n: number, day = 1) {
  const d = new Date();
  d.setMonth(d.getMonth() - n);
  d.setDate(day);
  return d;
}

async function seed() {
  console.log("Seeding SBI Financial Twin demo data...");

  // 1. USER
  const { error: userErr } = await supabase.from("users").upsert({
    id: DEMO_USER_ID,
    name: "Aditya Sharma",
    email: "aditya.sharma@example.com",
    phone: "+91-98765-43210",
    salary_account_no: "SBIN0001234567",
  });
  if (userErr) throw userErr;

  // 2. ACCOUNTS
  const salaryAccountId = "10000000-0000-0000-0000-000000000001";
  const savingsAccountId = "10000000-0000-0000-0000-000000000002";

  const { error: accErr } = await supabase.from("accounts").upsert([
    {
      id: salaryAccountId,
      user_id: DEMO_USER_ID,
      type: "salary",
      balance: 84500,
      has_upi: true,
      opened_at: isoDate(monthsAgo(36)),
    },
    {
      id: savingsAccountId,
      user_id: DEMO_USER_ID,
      type: "savings",
      balance: 152300,
      has_upi: false, // intentional gap -> Digital Adoption Agent nudge
      opened_at: isoDate(monthsAgo(36)),
    },
  ]);
  if (accErr) throw accErr;

  // 3. TRANSACTIONS — 6 months of realistic activity
  type TxnInsert = {
    user_id: string;
    account_id: string;
    date: string;
    amount: number;
    type: "debit" | "credit";
    category: string;
    merchant: string;
    description: string;
  };

  const categories: {
    category: string;
    merchants: string[];
    min: number;
    max: number;
    perMonth: number;
  }[] = [
    { category: "food", merchants: ["Zomato", "Swiggy", "Burger King", "Cafe Coffee Day"], min: 150, max: 900, perMonth: 14 },
    { category: "groceries", merchants: ["BigBasket", "DMart", "Reliance Fresh"], min: 800, max: 3500, perMonth: 4 },
    { category: "rent", merchants: ["Landlord - Sharma Apartments"], min: 18000, max: 18000, perMonth: 1 },
    { category: "utilities", merchants: ["BSES", "Airtel", "Jio Fiber"], min: 500, max: 2200, perMonth: 3 },
    { category: "shopping", merchants: ["Amazon", "Myntra", "Flipkart"], min: 500, max: 6000, perMonth: 3 },
    { category: "entertainment", merchants: ["Netflix", "BookMyShow", "Spotify"], min: 200, max: 1500, perMonth: 3 },
    { category: "travel", merchants: ["Uber", "Ola", "IndiGo"], min: 150, max: 4500, perMonth: 5 },
    { category: "health", merchants: ["Apollo Pharmacy", "Practo"], min: 200, max: 2500, perMonth: 2 },
    { category: "emi", merchants: ["SBI Auto Loan EMI"], min: 8200, max: 8200, perMonth: 1 },
    { category: "insurance", merchants: ["LIC Premium"], min: 4500, max: 4500, perMonth: 1 },
  ];

  const txns: TxnInsert[] = [];

  for (let m = 0; m < 6; m++) {
    // Salary credit, 1st of month
    txns.push({
      user_id: DEMO_USER_ID,
      account_id: salaryAccountId,
      date: isoDate(monthsAgo(m, 1)),
      amount: 95000,
      type: "credit",
      category: "salary",
      merchant: "Employer Pvt Ltd",
      description: "Monthly salary credit",
    });

    // Spending categories, with a deliberate food-spend spike in month 0 (current month)
    for (const cat of categories) {
      let count = cat.perMonth;
      let multiplier = 1;
      if (cat.category === "food" && m === 0) multiplier = 1.22; // +22% spike, matches alert example
      for (let i = 0; i < count; i++) {
        const day = Math.min(28, 1 + Math.floor(Math.random() * 27));
        const base = cat.min + Math.random() * (cat.max - cat.min);
        const amount = Math.round(base * multiplier * 100) / 100;
        const merchant =
          cat.merchants[Math.floor(Math.random() * cat.merchants.length)];
        txns.push({
          user_id: DEMO_USER_ID,
          account_id: Math.random() > 0.3 ? savingsAccountId : salaryAccountId,
          date: isoDate(monthsAgo(m, day)),
          amount,
          type: "debit",
          category: cat.category,
          merchant,
          description: `${cat.category} expense at ${merchant}`,
        });
      }
    }
  }

  const { error: txnErr } = await supabase.from("transactions").insert(txns);
  if (txnErr) throw txnErr;
  console.log(`Inserted ${txns.length} transactions.`);

  // 4. FIXED DEPOSIT — one active FD
  const { error: fdErr } = await supabase.from("fixed_deposits").upsert([
    {
      id: "20000000-0000-0000-0000-000000000001",
      user_id: DEMO_USER_ID,
      principal: 100000,
      rate: 6.75,
      tenure_months: 12,
      maturity_date: isoDate(monthsAgo(-6)),
      status: "active",
    },
  ]);
  if (fdErr) throw fdErr;

  // 5. SIPs — intentionally NONE, to trigger Digital Adoption Agent "Start SIP" nudge

  // 6. LOANS
  const { error: loanErr } = await supabase.from("loans").upsert([
    {
      id: "30000000-0000-0000-0000-000000000001",
      user_id: DEMO_USER_ID,
      type: "auto",
      principal: 450000,
      outstanding: 280000,
      emi: 8200,
      rate: 9.2,
    },
  ]);
  if (loanErr) throw loanErr;

  // 7. GOALS — two sample goals
  const { error: goalErr } = await supabase.from("goals").upsert([
    {
      id: "40000000-0000-0000-0000-000000000001",
      user_id: DEMO_USER_ID,
      name: "Buy a Car",
      target_amount: 800000,
      target_date: isoDate(monthsAgo(-36)),
      current_progress: 120000,
      monthly_required: 18900,
      probability: 72,
      status: "active",
    },
    {
      id: "40000000-0000-0000-0000-000000000002",
      user_id: DEMO_USER_ID,
      name: "Emergency Fund",
      target_amount: 300000,
      target_date: isoDate(monthsAgo(-12)),
      current_progress: 152300,
      monthly_required: 12300,
      probability: 88,
      status: "active",
    },
  ]);
  if (goalErr) throw goalErr;

  console.log("Seed complete. Demo user:", DEMO_USER_ID);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
