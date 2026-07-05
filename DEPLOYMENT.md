# Deployment guide

## 1. Supabase setup

1. Create a new project at supabase.com.
2. Open the SQL editor and run the full contents of `supabase/schema.sql`. This creates all tables, indexes, and Row Level Security policies scoped to the demo user (`00000000-0000-0000-0000-000000000001` by default).
3. From Project Settings, API, copy:
   - Project URL into `NEXT_PUBLIC_SUPABASE_URL`
   - anon public key into `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - service_role key into `SUPABASE_SERVICE_ROLE_KEY` (keep this secret, it bypasses RLS)

## 2. Gemini API key

1. Get an API key from Google AI Studio.
2. Set it as `GOOGLE_GEMINI_API_KEY`.
3. The app is pinned to `gemini-2.5-flash` in `lib/gemini/client.ts`. Google deprecates Gemini model aliases on a rolling basis, so if requests start returning 404s, check the current model list and update the `MODEL_NAME` constant in that one file. Every agent imports from it.

## 3. Seed the database

Locally, with `.env.local` filled in:

```bash
npm install
npm run seed
```

This populates one demo customer with 6 months of transactions, an active FD, two goals, and two deliberate adoption gaps (no UPI, no SIP) so the Digital Adoption Agent and dashboard alerts have something to surface on first load.

## 4. Deploy to Vercel

1. Push the repository to GitHub.
2. In Vercel, import the repository. It auto-detects Next.js, no build configuration needed.
3. Before the first deploy, add all four environment variables from `.env.example` in Project Settings, Environment Variables. Variables without the `NEXT_PUBLIC_` prefix stay server-side only; `SUPABASE_SERVICE_ROLE_KEY` and `GOOGLE_GEMINI_API_KEY` must never carry that prefix.
4. Deploy. Subsequent pushes to the connected branch redeploy automatically.

## 5. Post-deploy checklist

- Visit `/dashboard`. The Financial Health Score, charts, and alerts should populate within a couple seconds.
- Visit `/chat` and ask "How much did I spend this month?". This confirms the Gemini key and the full agent graph are wired correctly end to end.
- Visit `/adoption`. Should show the UPI and SIP gaps seeded above.
- If any page shows a failed-to-load error, check the Vercel function logs for the corresponding API route. The most common cause is a missing or mistyped environment variable.

## Notes on the demo-user setup

This build uses a single hardcoded demo customer rather than real authentication, intentionally, given the hackathon scope. Every API route reads `DEMO_USER_ID` from `lib/supabase/server.ts`. To extend this into a multi-user product, the next steps would be: add real auth (Supabase Auth fits naturally here), replace `DEMO_USER_ID` with the authenticated user's id in every route, and update the RLS policies in `schema.sql` from a single hardcoded UUID to `auth.uid()`.
