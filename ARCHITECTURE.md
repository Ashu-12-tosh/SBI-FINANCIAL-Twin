# Architecture

## System overview

```
Next.js App Router (browser)
  Dashboard / Chat / Goals / Adoption / Feed pages
  Zustand stores: dashboardStore, chatStore, recommendationsStore
        |
        | fetch()
        v
Next.js API routes (server)
  /api/dashboard  /api/chat  /api/alerts
  /api/goals      /api/adoption  /api/feed  /api/recommendations
        |
        | invoke
        v
LangGraph agent system (lib/agents/)
  Router -> [Spending Analysis, Product Recommendation,
             Goal Planning, Digital Adoption] -> Response Synthesizer
  (Engagement Agent runs separately, composed manually in /api/feed)
        |
        | reads/writes
        v
Supabase (Postgres)
  users, accounts, transactions, fixed_deposits, sips, loans,
  goals, alerts, insights, engagement_feed
```

Gemini is called from two places: the Product Recommendation Agent (rationale generation) and the Response Synthesizer / Engagement Agent (natural-language composition). Every Gemini call has an 8-second timeout and a deterministic fallback, so a slow or failed API call degrades the experience rather than breaking it.

## Agent graph

```
START -> router -> [conditional fan-out] -> response_synthesizer -> END
```

The router classifies the user's chat query (via Gemini) into which of the four analysis agents are relevant, then LangGraph's conditional edges run all matched agents in parallel. For non-chat invocations (dashboard load, feed refresh), the caller sets `intent` to all four agents explicitly, skipping the classification step since there's no ambiguity to resolve.

| Agent | LLM | Input | Output |
|---|---|---|---|
| Spending Analysis | No | transactions | category breakdown, trend, overspend flags |
| Product Recommendation | Yes, Gemini | accounts, FDs, SIPs, spending insights | ranked product suggestions with rationale |
| Goal Planning | No | goals, transactions | monthly required, timeline, probability |
| Digital Adoption | No | accounts, FDs, SIPs, transactions | feature gaps with nudge copy |
| Engagement | Yes, Gemini | outputs of all four above | daily feed items |

Why some agents skip the LLM: category math, goal arithmetic, and adoption-gap detection each have one correct answer given the inputs, so adding an LLM there would introduce nondeterminism and latency without improving the result. Gemini is reserved for the two places that are genuinely judgment calls: explaining why a product fits this customer, and writing varied daily copy a customer won't tune out after a few days.

## Database schema

See `supabase/schema.sql` for the full DDL. Summary:

- `users`, `accounts` — customer identity and account balances/flags (e.g. `has_upi`)
- `transactions` — the core dataset every agent reads from; indexed on `(user_id, date)` and `(user_id, category)`
- `fixed_deposits`, `sips`, `loans` — held products, used to detect adoption gaps and avoid redundant recommendations
- `goals` — customer-created savings targets, updated by the Goal Planning Agent with `monthly_required` and `probability`
- `alerts` — proactive dashboard notifications
- `insights` — raw agent output, kept for audit and debugging
- `engagement_feed` — persisted daily feed items, cached per calendar day to avoid re-running the full agent pipeline on every page view

Row Level Security is enabled on every table, scoped to the seeded demo user, since this is a mock-auth hackathon build. The service-role key (used server-side only, in `lib/supabase/server.ts`) bypasses RLS for agent reads and writes, while the anon key (browser-side, `lib/supabase/client.ts`) is restricted to that one user's rows.

## Context management in chat

Each chat turn re-fetches a fresh customer snapshot, so numbers are never stale, and additionally receives the last 6 turns of conversation history. The Response Synthesizer uses that history only to resolve references such as "what about that" or "and last month", not as a source of financial facts. This keeps follow-up questions coherent without risking the model treating an old, possibly outdated number from a few turns back as current.
