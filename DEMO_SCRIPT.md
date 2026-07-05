# Demo script

Target length: 4-5 minutes. Each beat maps to a feature the judges asked for in the theme brief: acquisition, digital adoption, engagement.

## Opening (30s)

"Banking apps today are reactive — you have to go check your balance, go look for products, go figure out where your money went. SBI Financial Twin flips that: it's a financial twin that watches your accounts and comes to you with what matters, before you ask."

## Beat 1: Dashboard, the proactive layer (60s)

Open `/dashboard`.

Point at the Financial Health Score gauge as it animates in. This isn't a generic credit-score-style number — it's computed from this customer's actual savings rate, debt-to-income ratio, emergency buffer, and investment activity, recalculated live.

Point at the alert banner. These weren't manually written — the Spending Analysis Agent noticed food spend is up 22% this month and idle savings sitting at low interest, and surfaced both without anyone asking.

Briefly gesture at the income and expense chart and category breakdown — six months of real transaction history, not placeholder numbers.

## Beat 2: Ask Twin, the agentic core (90s)

Navigate to `/chat`.

Click a starter prompt, for example "Should I open an FD?" While it loads, explain: this goes through a LangGraph multi-agent system. A router classifies the question, fans it out to whichever specialist agents are relevant, and a synthesizer composes one answer. For this question, that's the Product Recommendation Agent reading this customer's actual idle balance.

Read the answer aloud — it should cite real numbers.

Ask a follow-up that depends on context, for example "What about a SIP instead?" This demonstrates multi-turn memory, not a stateless Q&A bot.

Point at the recommendation rail above the input — these cards are the same agent's output, surfaced proactively, not just in chat.

## Beat 3: Digital adoption (45s)

Navigate to `/adoption`.

This is the customer-acquisition and digital-adoption angle the theme asks for directly. This customer has a savings account with UPI never activated, and no SIP. The Digital Adoption Agent caught both and wrote the nudge copy. In a real deployment this is the surface that drives feature adoption metrics banks actually get measured on.

## Beat 4: Goals (45s)

Navigate to `/goals`, optionally create a new goal live.

Type a goal, for example "Buy a car, 8 lakhs, 2 years," and explain: the Goal Planning Agent doesn't just divide the math, it checks that against the customer's actual average savings rate over the last 6 months and gives an honest probability, not a falsely encouraging one.

## Beat 5: Engagement feed (30s)

Navigate to `/feed`.

This is the retention layer — a daily feed that pulls from every other agent's output, written in natural language by Gemini so it doesn't read like a templated push notification, with a deterministic fallback if the API call fails, so the feed is never empty even on a flaky connection.

## Closing (30s)

Five specialist agents, one LangGraph orchestration layer, real Supabase data, real Gemini reasoning. Every agent that doesn't need an LLM doesn't use one — spending math and goal math are deterministic, and Gemini is reserved for the two places that are genuinely judgment calls. That's the system a bank could actually trust.

## Anticipated judge questions

**What happens if the Gemini API is down during the demo?**
Every Gemini-dependent agent has a rule-based fallback (`lib/agents/productRecAgent.ts`'s `fallbackRecommendations` function is a good one to show if asked) — the demo degrades gracefully rather than breaking. This was verified with `npm run test:graph`, which runs the actual compiled graph and confirms every fallback path fires correctly.

**Why isn't everything an LLM call?**
Category math and goal arithmetic have one correct answer — an LLM there adds latency and a small chance of a hallucinated number, for zero benefit. Gemini is used only for rationale and copy generation, where there genuinely isn't a single correct answer.

**How would this scale past one demo user?**
The schema and RLS policies are already multi-tenant-shaped — every table is keyed by `user_id`. The only hackathon-specific shortcut is the mock-auth `DEMO_USER_ID` constant. Swapping in Supabase Auth and `auth.uid()` is a contained change — see `DEPLOYMENT.md`.
