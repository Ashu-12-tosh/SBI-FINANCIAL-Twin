-- ============================================================
-- SBI Financial Twin — Database Schema
-- Run this in the Supabase SQL Editor (or via `supabase db push`)
-- ============================================================

create extension if not exists "uuid-ossp";

-- ------------------------------------------------------------
-- USERS
-- ------------------------------------------------------------
create table if not exists users (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  email text unique not null,
  phone text not null,
  salary_account_no text not null,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------
-- ACCOUNTS
-- ------------------------------------------------------------
create table if not exists accounts (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references users(id) on delete cascade,
  type text not null check (type in ('savings', 'salary', 'current')),
  balance numeric(14,2) not null default 0,
  has_upi boolean not null default false,
  opened_at timestamptz not null default now()
);
create index if not exists idx_accounts_user on accounts(user_id);

-- ------------------------------------------------------------
-- TRANSACTIONS
-- ------------------------------------------------------------
create table if not exists transactions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references users(id) on delete cascade,
  account_id uuid not null references accounts(id) on delete cascade,
  date date not null,
  amount numeric(12,2) not null,
  type text not null check (type in ('debit', 'credit')),
  category text not null check (category in (
    'food','groceries','rent','utilities','shopping','entertainment',
    'travel','health','transfer','salary','investment','emi','insurance','other'
  )),
  merchant text not null,
  description text not null default ''
);
create index if not exists idx_transactions_user_date on transactions(user_id, date desc);
create index if not exists idx_transactions_category on transactions(user_id, category);

-- ------------------------------------------------------------
-- FIXED DEPOSITS
-- ------------------------------------------------------------
create table if not exists fixed_deposits (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references users(id) on delete cascade,
  principal numeric(14,2) not null,
  rate numeric(5,2) not null,
  tenure_months int not null,
  maturity_date date not null,
  status text not null default 'active' check (status in ('active','matured','closed'))
);
create index if not exists idx_fd_user on fixed_deposits(user_id);

-- ------------------------------------------------------------
-- SIPs
-- ------------------------------------------------------------
create table if not exists sips (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references users(id) on delete cascade,
  fund_name text not null,
  monthly_amount numeric(12,2) not null,
  start_date date not null,
  status text not null default 'active' check (status in ('active','paused','stopped'))
);
create index if not exists idx_sip_user on sips(user_id);

-- ------------------------------------------------------------
-- LOANS
-- ------------------------------------------------------------
create table if not exists loans (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references users(id) on delete cascade,
  type text not null check (type in ('home','auto','personal','education')),
  principal numeric(14,2) not null,
  outstanding numeric(14,2) not null,
  emi numeric(12,2) not null,
  rate numeric(5,2) not null
);
create index if not exists idx_loans_user on loans(user_id);

-- ------------------------------------------------------------
-- GOALS
-- ------------------------------------------------------------
create table if not exists goals (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references users(id) on delete cascade,
  name text not null,
  target_amount numeric(14,2) not null,
  target_date date not null,
  current_progress numeric(14,2) not null default 0,
  monthly_required numeric(12,2) not null default 0,
  probability numeric(5,2) not null default 0,
  status text not null default 'active' check (status in ('active','achieved','at_risk'))
);
create index if not exists idx_goals_user on goals(user_id);

-- ------------------------------------------------------------
-- ALERTS (Proactive AI Alerts)
-- ------------------------------------------------------------
create table if not exists alerts (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references users(id) on delete cascade,
  type text not null,
  title text not null,
  message text not null,
  severity text not null default 'info' check (severity in ('info','warning','success','critical')),
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_alerts_user_unread on alerts(user_id, is_read);

-- ------------------------------------------------------------
-- INSIGHTS (raw agent outputs, for audit / debugging in demo)
-- ------------------------------------------------------------
create table if not exists insights (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references users(id) on delete cascade,
  agent_source text not null,
  content text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_insights_user on insights(user_id);

-- ------------------------------------------------------------
-- ENGAGEMENT FEED
-- ------------------------------------------------------------
create table if not exists engagement_feed (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references users(id) on delete cascade,
  item_type text not null check (item_type in ('tip','opportunity','investment','recommendation','reward')),
  title text not null,
  body text not null,
  action_label text,
  created_at timestamptz not null default now()
);
create index if not exists idx_feed_user on engagement_feed(user_id, created_at desc);

-- ============================================================
-- ROW LEVEL SECURITY
-- Mock-auth hackathon setup: anon key can only read/write rows
-- belonging to the seeded DEMO_USER_ID. Service role (server-side
-- agents) bypasses RLS entirely, which is why all agent code must
-- run through lib/supabase/server.ts and never reach the client.
-- ============================================================
alter table users enable row level security;
alter table accounts enable row level security;
alter table transactions enable row level security;
alter table fixed_deposits enable row level security;
alter table sips enable row level security;
alter table loans enable row level security;
alter table goals enable row level security;
alter table alerts enable row level security;
alter table insights enable row level security;
alter table engagement_feed enable row level security;

-- Replace with your seeded demo user id before running.
do $$
declare demo_id uuid := '00000000-0000-0000-0000-000000000001';
begin
  execute format('create policy demo_read_users on users for select using (id = %L)', demo_id);
  execute format('create policy demo_read_accounts on accounts for select using (user_id = %L)', demo_id);
  execute format('create policy demo_read_transactions on transactions for select using (user_id = %L)', demo_id);
  execute format('create policy demo_read_fds on fixed_deposits for select using (user_id = %L)', demo_id);
  execute format('create policy demo_read_sips on sips for select using (user_id = %L)', demo_id);
  execute format('create policy demo_read_loans on loans for select using (user_id = %L)', demo_id);
  execute format('create policy demo_rw_goals on goals for all using (user_id = %L) with check (user_id = %L)', demo_id, demo_id);
  execute format('create policy demo_rw_alerts on alerts for all using (user_id = %L) with check (user_id = %L)', demo_id, demo_id);
  execute format('create policy demo_read_insights on insights for select using (user_id = %L)', demo_id);
  execute format('create policy demo_read_feed on engagement_feed for select using (user_id = %L)', demo_id);
end $$;
