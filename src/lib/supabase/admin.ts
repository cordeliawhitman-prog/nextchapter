import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readPublicSupabaseEnv } from "@/lib/supabase/env";

/**
 * Server-only client using the secret key. It bypasses row-level security,
 * so use it only for trusted server work such as caching verified books.
 * Never import this from a Client Component ("server-only" enforces that).
 */
export function getAdminSupabase(): SupabaseClient {
  const { url } = readPublicSupabaseEnv();
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!secretKey || secretKey.endsWith("_xxx")) {
    throw new Error(
      "SUPABASE_SECRET_KEY is missing from .env.local (see .env.example).",
    );
  }
  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
