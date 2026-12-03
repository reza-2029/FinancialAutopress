import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Supabase renamed its API keys: `service_role` is now the "secret key"
 * (sb_secret_...) and `anon` is the "publishable key". They are drop-in
 * replacements, so we accept either name and prefer the current one.
 *
 * The URL is accepted under both names for the same reason: earlier branches
 * called it SUPABASE_URL, and an environment still using that name should keep
 * working rather than fail at runtime with "not configured".
 */
export function supabaseConfig(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const key =
    process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL (or " +
        "SUPABASE_URL) and " +
        "SUPABASE_SECRET_KEY in .env.local (see .env.example). The secret key " +
        "is in Settings -> API Keys, shown as `supabase_secret_key`.",
    );
  }

  return { url, key };
}

/**
 * Server-side client. The trigger layer writes from cron and API routes, so it
 * uses the secret key and bypasses RLS by design.
 *
 * NEVER import this from a client component — the secret key is closer to a
 * database password than an API key, and anything reaching the browser is
 * public.
 */
export function serviceClient(): SupabaseClient {
  const { url, key } = supabaseConfig();
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
