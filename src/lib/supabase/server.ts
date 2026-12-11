import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { readPublicSupabaseEnv } from "@/lib/supabase/env";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers,
 * acting as the signed-in (anonymous) visitor from their cookies.
 * Create a new one per request; never share it.
 */
export async function getServerSupabase(): Promise<SupabaseClient> {
  const { url, publishableKey } = readPublicSupabaseEnv();
  const cookieStore = await cookies();

  return createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Server Components can't set cookies. src/proxy.ts refreshes
          // the session on every request, so this is safe to ignore.
        }
      },
    },
  });
}

/**
 * Cookie-free client for public data (questions, books). It always acts as
 * the "anon" role, so it can only read what RLS makes public.
 */
export function getPublicSupabase(): SupabaseClient {
  const { url, publishableKey } = readPublicSupabaseEnv();
  return createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
