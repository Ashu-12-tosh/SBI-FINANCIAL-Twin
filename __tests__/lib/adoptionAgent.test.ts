import { describe, it, expect } from "vitest";
import { digitalAdoptionAgent } from "../../lib/agents/adoptionAgent";
import type { CustomerSnapshot } from "../../types/agent";
import type { Account } from "../../types/db";

function baseSnapshot(overrides: Partial<CustomerSnapshot> = {}): CustomerSnapshot {
  return {
    user: {
      id: "u1",
      name: "Test User",
      email: "t@example.com",
      phone: "+91-0",
      salary_account_no: "X",
      created_at: new Date().toISOString(),
    },
    accounts: [],
    transactions: [],
    fds: [],
    sips: [],
    loans: [],
    goals: [],
    ...overrides,
  };
}

function account(overrides: Partial<Account> = {}): Account {
  return {
    id: "a1",
    user_id: "u1",
    type: "savings",
    balance: 0,
    has_upi: false,
    opened_at: new Date().toISOString(),
    ...overrides,
  };
}

describe("digitalAdoptionAgent", () => {
  it("flags UPI as missing when no savings/salary account has it enabled", async () => {
    const snapshot = baseSnapshot({ accounts: [account({ has_upi: false })] });
    const result = await digitalAdoptionAgent({ snapshot });
    expect(result.adoptionGaps?.some((g) => g.feature === "UPI")).toBe(true);
  });

  it("does not flag UPI when at least one account has it enabled", async () => {
    const snapshot = baseSnapshot({ accounts: [account({ has_upi: true })] });
    const result = await digitalAdoptionAgent({ snapshot });
    expect(result.adoptionGaps?.some((g) => g.feature === "UPI")).toBe(false);
  });

  it("flags FD as missing only when idle savings exceed the threshold", async () => {
    const lowBalance = baseSnapshot({ accounts: [account({ balance: 10000, has_upi: true })] });
    const lowResult = await digitalAdoptionAgent({ snapshot: lowBalance });
    expect(lowResult.adoptionGaps?.some((g) => g.feature === "FD")).toBe(false);

    const highBalance = baseSnapshot({ accounts: [account({ balance: 200000, has_upi: true })] });
    const highResult = await digitalAdoptionAgent({ snapshot: highBalance });
    expect(highResult.adoptionGaps?.some((g) => g.feature === "FD")).toBe(true);
  });

  it("does not flag FD when an active FD already exists regardless of balance", async () => {
    const snapshot = baseSnapshot({
      accounts: [account({ balance: 500000, has_upi: true })],
      fds: [
        {
          id: "fd1",
          user_id: "u1",
          principal: 100000,
          rate: 6.5,
          tenure_months: 12,
          maturity_date: new Date().toISOString(),
          status: "active",
        },
      ],
    });
    const result = await digitalAdoptionAgent({ snapshot });
    expect(result.adoptionGaps?.some((g) => g.feature === "FD")).toBe(false);
  });

  it("returns no gaps when every feature is already adopted", async () => {
    const snapshot = baseSnapshot({
      accounts: [account({ has_upi: true, balance: 10000 })],
      sips: [
        {
          id: "s1",
          user_id: "u1",
          fund_name: "Test Fund",
          monthly_amount: 5000,
          start_date: new Date().toISOString(),
          status: "active",
        },
      ],
      transactions: [
        {
          id: "t1",
          user_id: "u1",
          account_id: "a1",
          date: new Date().toISOString().split("T")[0],
          amount: 4500,
          type: "debit",
          category: "insurance",
          merchant: "LIC",
          description: "",
        },
      ],
    });
    const result = await digitalAdoptionAgent({ snapshot });
    expect(result.adoptionGaps).toEqual([]);
  });
});
