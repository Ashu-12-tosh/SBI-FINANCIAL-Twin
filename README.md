# SBI Financial Twin

An AI-powered banking assistant that acts as a customer's financial twin — continuously analyzing spending, accounts, and goals to proactively recommend products, flag opportunities, and answer financial questions in plain language.

Built for the theme: **Agentic AI for Customer Acquisition, Digital Adoption, and Digital Engagement.**

## What it does

Most banking apps are reactive — the customer has to go looking for insight. Financial Twin flips that: a multi-agent system continuously reasons over the customer's real transaction history and proactively surfaces what they'd otherwise have to ask for.

- **Dashboard** — a Financial Health Score (animated gauge), income/expense trends, category spending breakdown, and proactive alerts, all computed from the customer's actual transaction history.
- **Ask Twin (chat)** — a conversational interface backed by a LangGraph multi-agent system. Ask "How much did I spend on food?" or "Should I open an FD?" and get an answer grounded in the customer's real numbers, with multi-turn context (follow-ups like "what about last month" work).
- **Goals** — create a savings goal and the Goal Planning Agent computes the monthly amount required, time remaining, and a probability score based on the customer's actual savings rate.
- **Opportunities** — the Digital Adoption Agent flags unused features (UPI, SIP, FD, insurance) with a one-tap activation nudge.
- **Feed** — a daily engagement feed combining spending tips, product recommendations, and adoption nudges into bite-sized cards.

## Architecture

Five specialist agents, orchestrated with LangGraph, sit behind a Next.js app:

- **Spending Analysis Agent** — category breakdown and month-over-month trend detection (deterministic).
- **Product Recommendation Agent** — FD/SIP/insurance/loan suggestions with Gemini-generated rationale, falling back to rule-based copy if the API is unavailable.
- **Goal Planning Agent** — required savings, timeline, and achievement probability (deterministic).
- **Digital Adoption Agent** — detects unused banking features (deterministic).
- **Engagement Agent** — synthesizes the above into the daily feed using Gemini, with a templated fallback.

A router node classifies chat intent and fans out to only the relevant agents; a response synthesizer composes the final natural-language reply. See `ARCHITECTURE.md` for the full graph diagram and data flow.

## Tech stack

Next.js 15 (App Router), TypeScript, Tailwind CSS, Supabase (Postgres), Google Gemini API, LangGraph, Recharts, Zustand, Vitest.

## Getting started

```bash
npm install
cp .env.example .env.local
```

Fill in your Supabase and Gemini keys in `.env.local`. Run the schema (`supabase/schema.sql`) in your Supabase project's SQL editor, then seed demo data:

```bash
npm run seed
```

Start the dev server:

```bash
npm run dev
```

Visit `http://localhost:3000` — it redirects to the dashboard.

## Testing

```bash
npm test            # unit tests (finance math, goal planning, adoption rules)
npm run test:graph  # runtime smoke test of the full LangGraph agent system
```

`test:graph` runs the actual compiled graph against mock data, including the router's conditional fan-out and every agent's Gemini-failure fallback path, without needing real API keys. Useful for verifying the agent wiring after any change to `lib/agents/`.

## Project structure

```
app/              Next.js routes (pages + API)
components/       UI components, grouped by feature
lib/agents/       LangGraph nodes and graph definition
lib/gemini/       Gemini API client wrapper
lib/supabase/     Database client and queries
lib/utils/        Pure finance math and formatting helpers
store/            Zustand stores
supabase/         Schema SQL and seed script
__tests__/        Vitest unit tests
scripts/          Dev-only smoke test for the agent graph
```

## Further reading

- `ARCHITECTURE.md` — system architecture, agent contracts, database schema
- `DEPLOYMENT.md` — deploying to Vercel and Supabase
- `DEMO_SCRIPT.md` — suggested hackathon walkthrough
