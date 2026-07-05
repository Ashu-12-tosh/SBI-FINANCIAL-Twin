import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

/**
 * Client-side Supabase instance. Uses the anon key — safe for the browser.
 * Row Level Security (RLS) policies (see supabase/schema.sql) restrict
 * reads/writes to the demo user in this mock-auth setup.
 */
export const supabaseBrowser = createClient(supabaseUrl, supabaseAnonKey);
